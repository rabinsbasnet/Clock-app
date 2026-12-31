const express = require('express');
const session = require('cookie-session');
const bcrypt = require('bcryptjs');
const { createClient } = require('@libsql/client');

const db = createClient({
  url: process.env.TURSO_DATABASE_URL || 'file:clock.db',
  authToken: process.env.TURSO_AUTH_TOKEN
});

// Small helpers so routes stay short.
const all = async (sql, args = []) => (await db.execute({ sql, args })).rows.map(r => ({ ...r }));
const one = async (sql, args = []) => (await all(sql, args))[0];
const run = async (sql, args = []) => db.execute({ sql, args });
const wrap = fn => (req, res, next) => fn(req, res, next).catch(e => { console.error(e); res.status(500).json({ error: 'Server error' }); });

async function setup() {
  await db.batch([
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'employee',
      hourly_rate REAL NOT NULL DEFAULT 0,
      loading_pct REAL NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      clock_in TEXT NOT NULL,
      clock_out TEXT,
      rule_id INTEGER
    )`,
    `CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      shift_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS breaks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_id INTEGER NOT NULL,
      start_at TEXT NOT NULL,
      end_at TEXT,
      paid INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS rate_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      multiplier REAL NOT NULL DEFAULT 1,
      kind TEXT NOT NULL DEFAULT 'custom'
    )`,
    `CREATE TABLE IF NOT EXISTS holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      holiday_date TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL
    )`
  ], 'write');

  // Starter multipliers. Only public holidays pay extra by default. Edit them on the Rates tab.
  for (const [name, mult, kind] of [['Weekday', 1, 'weekday'], ['Saturday', 1, 'saturday'], ['Sunday', 1, 'sunday'], ['Public holiday', 2.25, 'holiday']]) {
    await run('INSERT OR IGNORE INTO rate_rules (name, multiplier, kind) VALUES (?, ?, ?)', [name, mult, kind]);
  }

  // First run: create the admin account. Change this password after you log in.
  if (!(await one('SELECT 1 AS x FROM users WHERE role = ?', ['admin']))) {
    await run('INSERT INTO users (name, password_hash, role) VALUES (?, ?, ?)',
      ['Rabin', bcrypt.hashSync('change-me-now', 10), 'admin']);
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use(session({
  name: 'clock',
  keys: [process.env.SESSION_SECRET || 'dev-secret-change-me'],
  maxAge: 12 * 60 * 60 * 1000,
  httpOnly: true,
  sameSite: 'lax'
}));
app.use(express.static('public'));
  
const needLogin = (req, res, next) =>
  req.session.uid ? next() : res.status(401).json({ error: 'Login required' });
const needAdmin = (req, res, next) =>
  req.session.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only' });

require('./extra-server')({ app, all, one, run, wrap, needLogin, needAdmin });
require('./break-edit-server')({ app, all, one, run, wrap, needLogin, needAdmin });
require('./big-update-server')({ app, all, one, run, wrap, needLogin, needAdmin });

// ---- Auth ----
app.post('/api/login', wrap(async (req, res) => {
  const { name, password } = req.body;
  const u = await one('SELECT * FROM users WHERE name = ?', [name || '']);
  if (!u || !bcrypt.compareSync(password || '', u.password_hash))
    return res.status(401).json({ error: 'Wrong name or password' });
  if (req.body.as && req.body.as !== u.role) return res.status(403).json({ error: 'Please use the ' + (u.role === 'admin' ? 'Admin' : 'Employee') + ' tab' });
  req.session.uid = Number(u.id);
  req.session.role = u.role;
  res.json({ id: Number(u.id), name: u.name, role: u.role });
}));
app.post('/api/logout', (req, res) => { req.session = null; res.json({ ok: true }); });
app.get('/api/me', needLogin, wrap(async (req, res) => {
  res.json(await one('SELECT id, name, role FROM users WHERE id = ?', [req.session.uid]));
}));
app.post('/api/change-password', needLogin, wrap(async (req, res) => {
  const { current, next } = req.body;
  const u = await one('SELECT * FROM users WHERE id = ?', [req.session.uid]);
  if (!bcrypt.compareSync(current || '', u.password_hash))
    return res.status(400).json({ error: 'Current password is wrong' });
  if (!next || next.length < 6)
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  await run('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(next, 10), u.id]);
  res.json({ ok: true });
}));

// ---- Pay helpers ----
const localDate = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
const localDow = iso => new Date(new Date(iso).toLocaleString('en-US', { timeZone: 'Australia/Sydney' })).getDay();
const round2 = n => Math.round(n * 100) / 100;

function pickRule(rules, holidaySet, clockIn, ruleId) {
  if (ruleId) { const forced = rules.find(r => Number(r.id) === Number(ruleId)); if (forced) return forced; }
  if (holidaySet.has(localDate(clockIn)))
    return rules.find(r => r.kind === 'holiday') || { name: 'Weekday', multiplier: 1 };
  const dow = localDow(clockIn);
  const kind = dow === 6 ? 'saturday' : dow === 0 ? 'sunday' : 'weekday';
  return rules.find(r => r.kind === kind) || { name: 'Weekday', multiplier: 1 };
}

function sumBreaks(breaks, closeAt) {
  let paid = 0, unpaid = 0;
  for (const b of breaks) {
    const end = b.end_at || closeAt;
    if (!end) continue;
    const h = Math.max(0, (new Date(end) - new Date(b.start_at)) / 36e5);
    if (Number(b.paid)) paid += h; else unpaid += h;
  }
  return { paid, unpaid };
}

// ---- Employee: clock and breaks ----
app.get('/api/clock/status', needLogin, wrap(async (req, res) => {
  const uid = req.session.uid;
  const open = await one('SELECT * FROM records WHERE user_id = ? AND clock_out IS NULL', [uid]);
  const openBreak = open ? await one('SELECT * FROM breaks WHERE record_id = ? AND end_at IS NULL', [open.id]) : null;
  const records = await all('SELECT * FROM records WHERE user_id = ? ORDER BY id DESC LIMIT 20', [uid]);
  const recent = [];
  for (const r of records) {
    const total = r.clock_out ? (new Date(r.clock_out) - new Date(r.clock_in)) / 36e5 : 0;
    const b = sumBreaks(await all('SELECT * FROM breaks WHERE record_id = ?', [r.id]), r.clock_out);
    recent.push({ ...r, hours: round2(total - b.unpaid), break_hours: round2(b.paid + b.unpaid) });
  }
  const shifts = await all('SELECT * FROM shifts WHERE user_id = ? ORDER BY shift_date DESC LIMIT 20', [uid]);
  res.json({ open: open || null, openBreak: openBreak || null, recent, shifts });
}));
app.post('/api/clock/in', needLogin, wrap(async (req, res) => {
  const open = await one('SELECT 1 AS x FROM records WHERE user_id = ? AND clock_out IS NULL', [req.session.uid]);
  if (open) return res.status(400).json({ error: 'Already clocked in' });
  await run('INSERT INTO records (user_id, clock_in) VALUES (?, ?)', [req.session.uid, new Date().toISOString()]);
  res.json({ ok: true });
}));
app.post('/api/clock/out', needLogin, wrap(async (req, res) => {
  const open = await one('SELECT * FROM records WHERE user_id = ? AND clock_out IS NULL', [req.session.uid]);
  if (!open) return res.status(400).json({ error: 'Not clocked in' });
  const now = new Date().toISOString();
  await run('UPDATE breaks SET end_at = ? WHERE record_id = ? AND end_at IS NULL', [now, open.id]);
  await run('UPDATE records SET clock_out = ? WHERE id = ?', [now, open.id]);
  res.json({ ok: true });
}));
app.post('/api/break/start', needLogin, wrap(async (req, res) => {
  const open = await one('SELECT * FROM records WHERE user_id = ? AND clock_out IS NULL', [req.session.uid]);
  if (!open) return res.status(400).json({ error: 'Clock in first' });
  if (await one('SELECT 1 AS x FROM breaks WHERE record_id = ? AND end_at IS NULL', [open.id]))
    return res.status(400).json({ error: 'Already on a break' });
  await run('INSERT INTO breaks (record_id, start_at, paid) VALUES (?, ?, ?)', [open.id, new Date().toISOString(), req.body.paid ? 1 : 0]);
  res.json({ ok: true });
}));
app.post('/api/break/end', needLogin, wrap(async (req, res) => {
  const open = await one('SELECT * FROM records WHERE user_id = ? AND clock_out IS NULL', [req.session.uid]);
  if (!open) return res.status(400).json({ error: 'Not clocked in' });
  const r = await run('UPDATE breaks SET end_at = ? WHERE record_id = ? AND end_at IS NULL', [new Date().toISOString(), open.id]);
  if (!r.rowsAffected) return res.status(400).json({ error: 'Not on a break' });
  res.json({ ok: true });
}));

// ---- Admin: employees ----
app.get('/api/admin/users', needLogin, needAdmin, wrap(async (req, res) => {
  res.json(await all('SELECT id, name, role, hourly_rate, loading_pct FROM users ORDER BY name'));
}));
app.post('/api/admin/users', needLogin, needAdmin, wrap(async (req, res) => {
  const { name, password, hourly_rate, loading_pct } = req.body;
  if (!name || !password) return res.status(400).json({ error: 'Name and password needed' });
  try {
    await run('INSERT INTO users (name, password_hash, hourly_rate, loading_pct) VALUES (?, ?, ?, ?)',
      [name, bcrypt.hashSync(password, 10), Number(hourly_rate) || 0, Number(loading_pct) || 0]);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: 'That name already exists' }); }
}));
app.put('/api/admin/users/:id/rate', needLogin, needAdmin, wrap(async (req, res) => {
  await run('UPDATE users SET hourly_rate = ?, loading_pct = ? WHERE id = ?',
    [Number(req.body.hourly_rate) || 0, Number(req.body.loading_pct) || 0, req.params.id]);
  res.json({ ok: true });
}));

// ---- Admin: shifts ----
app.post('/api/admin/shifts', needLogin, needAdmin, wrap(async (req, res) => {
  const { user_id, shift_date, start_time, end_time } = req.body;
  await run('INSERT INTO shifts (user_id, shift_date, start_time, end_time) VALUES (?, ?, ?, ?)',
    [user_id, shift_date, start_time, end_time]);
  res.json({ ok: true });
}));
app.get('/api/admin/shifts', needLogin, needAdmin, wrap(async (req, res) => {
  res.json(await all('SELECT s.*, u.name FROM shifts s JOIN users u ON u.id = s.user_id ORDER BY shift_date DESC'));
}));

// ---- Admin: rate rules and holidays ----
app.get('/api/admin/rules', needLogin, needAdmin, wrap(async (req, res) => {
  res.json(await all('SELECT * FROM rate_rules ORDER BY id'));
}));
app.post('/api/admin/rules', needLogin, needAdmin, wrap(async (req, res) => {
  const { name, multiplier } = req.body;
  if (!name) return res.status(400).json({ error: 'Name needed' });
  try {
    await run('INSERT INTO rate_rules (name, multiplier, kind) VALUES (?, ?, ?)', [name, Number(multiplier) || 1, 'custom']);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: 'That rate name already exists' }); }
}));
app.put('/api/admin/rules/:id', needLogin, needAdmin, wrap(async (req, res) => {
  await run('UPDATE rate_rules SET multiplier = ? WHERE id = ?', [Number(req.body.multiplier) || 1, req.params.id]);
  res.json({ ok: true });
}));
app.delete('/api/admin/rules/:id', needLogin, needAdmin, wrap(async (req, res) => {
  await run("DELETE FROM rate_rules WHERE id = ? AND kind = 'custom'", [req.params.id]);
  res.json({ ok: true });
}));
app.get('/api/admin/holidays', needLogin, needAdmin, wrap(async (req, res) => {
  res.json(await all('SELECT * FROM holidays ORDER BY holiday_date DESC'));
}));
app.post('/api/admin/holidays', needLogin, needAdmin, wrap(async (req, res) => {
  const { holiday_date, name } = req.body;
  if (!holiday_date) return res.status(400).json({ error: 'Date needed' });
  try {
    await run('INSERT INTO holidays (holiday_date, name) VALUES (?, ?)', [holiday_date, name || 'Public holiday']);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: 'That date is already a holiday' }); }
}));
app.delete('/api/admin/holidays/:id', needLogin, needAdmin, wrap(async (req, res) => {
  await run('DELETE FROM holidays WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

// ---- Admin: fix a record ----
app.put('/api/admin/records/:id', needLogin, needAdmin, wrap(async (req, res) => {
  const { clock_in, clock_out, rule_id } = req.body;
  const r = await one('SELECT * FROM records WHERE id = ?', [req.params.id]);
  if (!r) return res.status(404).json({ error: 'Record not found' });
  await run('UPDATE records SET clock_in = ?, clock_out = ?, rule_id = ? WHERE id = ?', [
    clock_in ? new Date(clock_in).toISOString() : r.clock_in,
    clock_out ? new Date(clock_out).toISOString() : r.clock_out,
    rule_id ? Number(rule_id) : null,
    r.id
  ]);
  res.json({ ok: true });
}));

// ---- Admin: timesheet, pay cycles and CSV ----
async function timesheetRows() {
  const rows = await all(`
    SELECT r.id, r.rule_id, u.name, u.hourly_rate, u.loading_pct, r.clock_in, r.clock_out
    FROM records r JOIN users u ON u.id = r.user_id
    ORDER BY r.clock_in DESC`);
  const rules = await all('SELECT * FROM rate_rules');
  const holidaySet = new Set((await all('SELECT holiday_date FROM holidays')).map(h => h.holiday_date));
  const allBreaks = await all('SELECT * FROM breaks');
  return rows.map(r => {
    const rule = pickRule(rules, holidaySet, r.clock_in, r.rule_id);
    const total = r.clock_out ? (new Date(r.clock_out) - new Date(r.clock_in)) / 36e5 : 0;
    const b = sumBreaks(allBreaks.filter(x => Number(x.record_id) === Number(r.id)), r.clock_out);
    const paidHours = Math.max(0, total - b.unpaid);
    const hourly = r.hourly_rate * rule.multiplier * (1 + r.loading_pct / 100);
    return {
      ...r,
      rate_type: rule.name,
      multiplier: rule.multiplier,
      unpaid_break_hours: round2(b.unpaid),
      paid_break_hours: round2(b.paid),
      hours: round2(paidHours),
      effective_rate: round2(hourly),
      pay: round2(paidHours * hourly)
    };
  });
}

const CSV_HEAD = 'Employee,Date,Clock In,Clock Out,Unpaid Break Hrs,Paid Break Hrs,Paid Hours,Base Rate,Casual Loading %,Rate Type,Multiplier,Effective Rate,Pay';
const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
const csvLine = r => [
  q(r.name), q(localDate(r.clock_in)), q(r.clock_in), q(r.clock_out || ''),
  r.unpaid_break_hours, r.paid_break_hours, r.hours, r.hourly_rate, r.loading_pct,
  q(r.rate_type), r.multiplier, r.effective_rate, r.pay
].join(',');

app.get('/api/admin/timesheet', needLogin, needAdmin, wrap(async (req, res) => res.json(await timesheetRows())));
app.get('/api/admin/export.csv', needLogin, needAdmin, wrap(async (req, res) => {
  const lines = [CSV_HEAD, ...(await timesheetRows()).map(csvLine)];
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="timesheet.csv"');
  res.send(lines.join('\n'));
}));

function weekBounds(anyDate) {
  const d = new Date(anyDate + 'T00:00:00');
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  const start = new Date(d); start.setDate(d.getDate() - dow);
  const end = new Date(start); end.setDate(start.getDate() + 6);
  const f = x => x.toLocaleDateString('en-CA');
  return { start: f(start), end: f(end) };
}

async function cycleRows(anyDate) {
  const { start, end } = weekBounds(anyDate);
  const rows = (await timesheetRows()).filter(r => {
    const day = localDate(r.clock_in);
    return day >= start && day <= end;
  });
  const byPerson = {};
  for (const r of rows) {
    const p = byPerson[r.name] || (byPerson[r.name] = { name: r.name, shifts: 0, hours: 0, pay: 0 });
    p.shifts += 1;
    p.hours = round2(p.hours + r.hours);
    p.pay = round2(p.pay + r.pay);
  }
  const people = Object.values(byPerson).sort((a, b) => a.name.localeCompare(b.name));
  const total = {
    hours: round2(people.reduce((s, p) => s + p.hours, 0)),
    pay: round2(people.reduce((s, p) => s + p.pay, 0))
  };
  return { start, end, people, total, rows };
}

app.get('/api/admin/cycle', needLogin, needAdmin, wrap(async (req, res) => {
  const c = await cycleRows(req.query.date || localDate(new Date().toISOString()));
  res.json({ start: c.start, end: c.end, people: c.people, total: c.total });
}));
app.get('/api/admin/cycle.csv', needLogin, needAdmin, wrap(async (req, res) => {
  const c = await cycleRows(req.query.date || localDate(new Date().toISOString()));
  const lines = ['Pay Cycle Start,Pay Cycle End,' + CSV_HEAD, ...c.rows.map(r => c.start + ',' + c.end + ',' + csvLine(r))];
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="pay-cycle-${c.start}.csv"`);
  res.send(lines.join('\n'));
}));

const PORT = process.env.PORT || 3000;
setup()
  .then(() => app.listen(PORT, () => console.log('Clock app running on port ' + PORT)))
  .catch(e => { console.error('Database setup failed', e); process.exit(1); });
