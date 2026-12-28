module.exports = ({ app, all, one, run, wrap, needLogin, needAdmin }) => {
  const admin = [needLogin, needAdmin];
  const sydney = { timeZone: 'Australia/Sydney' };
  const dayOf = iso => new Date(iso).toLocaleDateString('en-CA', sydney);
  const round2 = n => Math.round(n * 100) / 100;

  // ---- Tables ----
  const ready = (async () => {
    await run(`CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      week_start TEXT NOT NULL,
      approved_at TEXT NOT NULL,
      UNIQUE (user_id, week_start)
    )`);
    await run(`CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT,
      shift_id INTEGER,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    )`);
  })();
  app.use((req, res, next) => ready.then(() => next(), next));

  // ---- Helpers ----
  const mondayOf = dateStr => {
    const d = new Date(dateStr + 'T12:00:00');
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.toLocaleDateString('en-CA');
  };
  const addDays = (dateStr, n) => {
    const d = new Date(dateStr + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.toLocaleDateString('en-CA');
  };
  const todayKey = () => dayOf(new Date().toISOString());

  function paidHours(r, breaks) {
    const end = r.clock_out ? new Date(r.clock_out) : new Date();
    let unpaid = 0;
    breaks.forEach(b => {
      const e = b.end_at ? new Date(b.end_at) : new Date();
      if (!Number(b.paid)) unpaid += (e - new Date(b.start_at)) / 36e5;
    });
    return Math.max(0, (end - new Date(r.clock_in)) / 36e5 - unpaid);
  }

  // A week is locked once the admin has approved that person's week
  async function isLocked(userId, clockIn) {
    const week = mondayOf(dayOf(clockIn));
    return !!(await one('SELECT 1 AS x FROM approvals WHERE user_id = ? AND week_start = ?', [userId, week]));
  }

  // Block edits and deletes to approved weeks
  const guardRecord = wrap(async (req, res, next) => {
    const r = await one('SELECT * FROM records WHERE id = ?', [req.params.id]);
    if (r && await isLocked(r.user_id, r.clock_in))
      return res.status(400).json({ error: 'This week is approved and locked. Unlock it on the Approvals tab first.' });
    next();
  });
  app.put('/api/admin/records/:id', guardRecord);
  app.delete('/api/admin/records/:id', guardRecord);
  app.post('/api/admin/records/:id/break', guardRecord);

  // ---- Today board: who is working right now ----
  app.get('/api/admin/today', ...admin, wrap(async (req, res) => {
    const open = await all(`SELECT r.id, r.clock_in, u.name FROM records r JOIN users u ON u.id = r.user_id
      WHERE r.clock_out IS NULL AND u.password_hash != 'removed' ORDER BY r.clock_in`);
    const openBreaks = await all('SELECT * FROM breaks WHERE end_at IS NULL');
    const working = open.map(r => {
      const b = openBreaks.find(x => Number(x.record_id) === Number(r.id));
      return { name: r.name, since: r.clock_in, onBreak: !!b, breakPaid: b ? Number(b.paid) : 0 };
    });
    const staff = await all("SELECT COUNT(*) AS n FROM users WHERE role = 'employee' AND password_hash != 'removed'");
    res.json({ working, staffCount: Number(staff[0].n) });
  }));

  // ---- Week summary for the dashboard: hours, pay, overtime, approvals ----
  app.get('/api/admin/week', ...admin, wrap(async (req, res) => {
    const monday = mondayOf(req.query.date || todayKey());
    const sunday = addDays(monday, 6);
    const users = await all("SELECT * FROM users WHERE role = 'employee' AND password_hash != 'removed'");
    const records = await all('SELECT * FROM records ORDER BY clock_in');
    const breaks = await all('SELECT * FROM breaks');
    const rules = await all('SELECT * FROM rate_rules');
    const holidays = new Set((await all('SELECT holiday_date FROM holidays')).map(h => h.holiday_date));
    const approvals = await all('SELECT * FROM approvals WHERE week_start = ?', [monday]);

    const pickMult = (r) => {
      if (r.rule_id) { const f = rules.find(x => Number(x.id) === Number(r.rule_id)); if (f) return Number(f.multiplier); }
      const day = dayOf(r.clock_in);
      const dow = new Date(day + 'T12:00:00').getDay();
      const kind = holidays.has(day) ? 'holiday' : dow === 6 ? 'saturday' : dow === 0 ? 'sunday' : 'weekday';
      const rule = rules.find(x => x.kind === kind);
      return rule ? Number(rule.multiplier) : 1;
    };

    let totalHours = 0, totalPay = 0;
    const people = users.map(u => {
      let hours = 0, pay = 0;
      records.filter(r => Number(r.user_id) === Number(u.id) && dayOf(r.clock_in) >= monday && dayOf(r.clock_in) <= sunday)
        .forEach(r => {
          const h = paidHours(r, breaks.filter(b => Number(b.record_id) === Number(r.id)));
          hours += h;
          pay += h * Number(u.hourly_rate) * pickMult(r) * (1 + Number(u.loading_pct) / 100);
        });
      totalHours += hours; totalPay += pay;
      return {
        id: Number(u.id), name: u.name, hours: round2(hours), pay: round2(pay),
        approved: approvals.some(a => Number(a.user_id) === Number(u.id)),
        overtime: hours >= 38
      };
    });
    res.json({ monday, sunday, people, totalHours: round2(totalHours), totalPay: round2(totalPay) });
  }));

  app.post('/api/admin/approve', ...admin, wrap(async (req, res) => {
    const { user_id, week_start, all: everyone } = req.body;
    const monday = mondayOf(week_start);
    const ids = everyone
      ? (await all("SELECT id FROM users WHERE role = 'employee' AND password_hash != 'removed'")).map(u => Number(u.id))
      : [Number(user_id)];
    for (const id of ids)
      await run('INSERT OR IGNORE INTO approvals (user_id, week_start, approved_at) VALUES (?, ?, ?)', [id, monday, new Date().toISOString()]);
    res.json({ ok: true });
  }));
  app.post('/api/admin/unapprove', ...admin, wrap(async (req, res) => {
    await run('DELETE FROM approvals WHERE user_id = ? AND week_start = ?', [req.body.user_id, mondayOf(req.body.week_start)]);
    res.json({ ok: true });
  }));

  // ---- Requests: shift swaps and leave ----
  app.get('/api/my/requests', needLogin, wrap(async (req, res) => {
    res.json(await all('SELECT * FROM requests WHERE user_id = ? ORDER BY id DESC LIMIT 30', [req.session.uid]));
  }));
  app.post('/api/my/requests', needLogin, wrap(async (req, res) => {
    const { kind, start_date, end_date, shift_id, note } = req.body;
    if (!['leave', 'swap'].includes(kind)) return res.status(400).json({ error: 'Pick leave or swap' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(start_date || ''))) return res.status(400).json({ error: 'Pick a date' });
    if (kind === 'leave' && end_date && end_date < start_date) return res.status(400).json({ error: 'The end date is before the start date' });
    if (kind === 'swap' && !shift_id) return res.status(400).json({ error: 'Pick the shift you want to swap' });
    await run('INSERT INTO requests (user_id, kind, start_date, end_date, shift_id, note, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [req.session.uid, kind, start_date, end_date || start_date, kind === 'swap' ? Number(shift_id) : null,
        String(note || '').slice(0, 300), 'pending', new Date().toISOString()]);
    res.json({ ok: true });
  }));
  app.delete('/api/my/requests/:id', needLogin, wrap(async (req, res) => {
    await run("DELETE FROM requests WHERE id = ? AND user_id = ? AND status = 'pending'", [req.params.id, req.session.uid]);
    res.json({ ok: true });
  }));

  app.get('/api/admin/requests', ...admin, wrap(async (req, res) => {
    res.json(await all(`SELECT q.*, u.name FROM requests q JOIN users u ON u.id = q.user_id
      ORDER BY (q.status = 'pending') DESC, q.id DESC LIMIT 60`));
  }));
  app.post('/api/admin/requests/:id/decide', ...admin, wrap(async (req, res) => {
    const q = await one('SELECT * FROM requests WHERE id = ?', [req.params.id]);
    if (!q) return res.status(404).json({ error: 'Request not found' });
    const status = req.body.approve ? 'approved' : 'declined';
    await run('UPDATE requests SET status = ? WHERE id = ?', [status, q.id]);
    // An approved swap frees the shift so the admin can reassign it
    if (status === 'approved' && q.kind === 'swap' && q.shift_id)
      await run('DELETE FROM shifts WHERE id = ? AND user_id = ?', [q.shift_id, q.user_id]);
    res.json({ ok: true });
  }));

  // Staff see only their own approved status for the week
  app.get('/api/my/week', needLogin, wrap(async (req, res) => {
    const monday = mondayOf(todayKey());
    const a = await one('SELECT 1 AS x FROM approvals WHERE user_id = ? AND week_start = ?', [req.session.uid, monday]);
    res.json({ monday, approved: !!a });
  }));
};
