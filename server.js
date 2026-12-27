const express = require('express');
const session = require('cookie-session');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');

const db = new Database('clock.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'employee',
    hourly_rate REAL NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    clock_in TEXT NOT NULL,
    clock_out TEXT
  );
  CREATE TABLE IF NOT EXISTS shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    shift_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL
  );
`);

// First run: create the admin account. Change this password after you log in.
if (!db.prepare('SELECT 1 FROM users WHERE role = ?').get('admin')) {
  db.prepare('INSERT INTO users (name, password_hash, role) VALUES (?, ?, ?)')
    .run('Rabin', bcrypt.hashSync('change-me-now', 10), 'admin');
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

// ---- Auth ----
app.post('/api/login', (req, res) => {
  const { name, password } = req.body;
  const u = db.prepare('SELECT * FROM users WHERE name = ?').get(name || '');
  if (!u || !bcrypt.compareSync(password || '', u.password_hash))
    return res.status(401).json({ error: 'Wrong name or password' });
  req.session.uid = u.id;
  req.session.role = u.role;
  res.json({ id: u.id, name: u.name, role: u.role });
});
app.post('/api/logout', (req, res) => { req.session = null; res.json({ ok: true }); });
app.get('/api/me', needLogin, (req, res) => {
  const u = db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(req.session.uid);
  res.json(u);
});
app.post('/api/change-password', needLogin, (req, res) => {
  const { current, next } = req.body;
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.uid);
  if (!bcrypt.compareSync(current || '', u.password_hash))
    return res.status(400).json({ error: 'Current password is wrong' });
  if (!next || next.length < 6)
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(bcrypt.hashSync(next, 10), u.id);
  res.json({ ok: true });
});

// ---- Employee: clock in and out ----
app.get('/api/clock/status', needLogin, (req, res) => {
  const open = db.prepare('SELECT * FROM records WHERE user_id = ? AND clock_out IS NULL').get(req.session.uid);
  const recent = db.prepare('SELECT * FROM records WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(req.session.uid);
  const shifts = db.prepare('SELECT * FROM shifts WHERE user_id = ? ORDER BY shift_date DESC LIMIT 20').all(req.session.uid);
  res.json({ open, recent, shifts });
});
app.post('/api/clock/in', needLogin, (req, res) => {
  const open = db.prepare('SELECT 1 FROM records WHERE user_id = ? AND clock_out IS NULL').get(req.session.uid);
  if (open) return res.status(400).json({ error: 'Already clocked in' });
  db.prepare('INSERT INTO records (user_id, clock_in) VALUES (?, ?)').run(req.session.uid, new Date().toISOString());
  res.json({ ok: true });
});
app.post('/api/clock/out', needLogin, (req, res) => {
  const r = db.prepare('UPDATE records SET clock_out = ? WHERE user_id = ? AND clock_out IS NULL')
    .run(new Date().toISOString(), req.session.uid);
  if (!r.changes) return res.status(400).json({ error: 'Not clocked in' });
  res.json({ ok: true });
});

// ---- Admin only ----
app.get('/api/admin/users', needLogin, needAdmin, (req, res) => {
  res.json(db.prepare('SELECT id, name, role, hourly_rate FROM users ORDER BY name').all());
});
app.post('/api/admin/users', needLogin, needAdmin, (req, res) => {
  const { name, password, hourly_rate } = req.body;
  if (!name || !password) return res.status(400).json({ error: 'Name and password needed' });
  try {
    db.prepare('INSERT INTO users (name, password_hash, hourly_rate) VALUES (?, ?, ?)')
      .run(name, bcrypt.hashSync(password, 10), Number(hourly_rate) || 0);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: 'That name already exists' }); }
});
app.put('/api/admin/users/:id/rate', needLogin, needAdmin, (req, res) => {
  db.prepare('UPDATE users SET hourly_rate = ? WHERE id = ?').run(Number(req.body.hourly_rate) || 0, req.params.id);
  res.json({ ok: true });
});
app.post('/api/admin/shifts', needLogin, needAdmin, (req, res) => {
  const { user_id, shift_date, start_time, end_time } = req.body;
  db.prepare('INSERT INTO shifts (user_id, shift_date, start_time, end_time) VALUES (?, ?, ?, ?)')
    .run(user_id, shift_date, start_time, end_time);
  res.json({ ok: true });
});
app.get('/api/admin/shifts', needLogin, needAdmin, (req, res) => {
  res.json(db.prepare(`SELECT s.*, u.name FROM shifts s JOIN users u ON u.id = s.user_id ORDER BY shift_date DESC`).all());
});

function timesheetRows() {
  const rows = db.prepare(`
    SELECT r.id, u.name, u.hourly_rate, r.clock_in, r.clock_out
    FROM records r JOIN users u ON u.id = r.user_id
    ORDER BY r.clock_in DESC`).all();
  return rows.map(r => {
    const hours = r.clock_out ? (new Date(r.clock_out) - new Date(r.clock_in)) / 36e5 : 0;
    return { ...r, hours: Math.round(hours * 100) / 100, pay: Math.round(hours * r.hourly_rate * 100) / 100 };
  });
}
app.get('/api/admin/timesheet', needLogin, needAdmin, (req, res) => res.json(timesheetRows()));
app.get('/api/admin/export.csv', needLogin, needAdmin, (req, res) => {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = ['Employee,Date,Clock In,Clock Out,Hours,Hourly Rate,Pay'];
  for (const r of timesheetRows()) {
    lines.push([q(r.name), q(r.clock_in.slice(0, 10)), q(r.clock_in), q(r.clock_out || ''), r.hours, r.hourly_rate, r.pay].join(','));
  }
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="timesheet.csv"');
  res.send(lines.join('\n'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Clock app running on port ' + PORT));
