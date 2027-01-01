module.exports = ({ app, all, one, run, wrap, needLogin, needAdmin }) => {
  // Removed employees can't keep using an old login
  const checked = new Map();
  app.use(wrap2(async (req, res, next) => {
    if (req.session && req.session.uid && !(checked.get(req.session.uid) > Date.now())) {
      const u = await one('SELECT password_hash FROM users WHERE id = ?', [req.session.uid]);
      if (!u || u.password_hash === 'removed') req.session = null;
      else checked.set(req.session.uid, Date.now() + 60000);
    }
    if (!req.session) req.session = {};
    next();
  }));
  function wrap2(fn) { return (req, res, next) => fn(req, res, next).catch(next); }
  const admin = [needLogin, needAdmin];

  // Faster clock status: four queries side by side instead of about two dozen in a row
  app.get('/api/clock/status', needLogin, wrap(async (req, res) => {
    const uid = req.session.uid;
    const [open, records, breaks, shifts] = await Promise.all([
      one('SELECT * FROM records WHERE user_id = ? AND clock_out IS NULL', [uid]),
      all('SELECT * FROM records WHERE user_id = ? ORDER BY id DESC LIMIT 20', [uid]),
      all('SELECT * FROM breaks WHERE record_id IN (SELECT id FROM records WHERE user_id = ? ORDER BY id DESC LIMIT 20) OR record_id IN (SELECT id FROM records WHERE user_id = ? AND clock_out IS NULL)', [uid, uid]),
      all('SELECT * FROM shifts WHERE user_id = ? ORDER BY shift_date DESC LIMIT 20', [uid])
    ]);
    const round = n => Math.round(n * 100) / 100;
    const recent = records.map(r => {
      let paid = 0, unpaid = 0;
      breaks.filter(b => Number(b.record_id) === Number(r.id)).forEach(b => {
        const end = b.end_at || r.clock_out;
        if (!end) return;
        const h = Math.max(0, (new Date(end) - new Date(b.start_at)) / 36e5);
        if (Number(b.paid)) paid += h; else unpaid += h;
      });
      const total = r.clock_out ? (new Date(r.clock_out) - new Date(r.clock_in)) / 36e5 : 0;
      return { ...r, hours: round(total - unpaid), break_hours: round(paid + unpaid) };
    });
    const openBreak = open && breaks.find(b => Number(b.record_id) === Number(open.id) && !b.end_at);
    res.json({ open: open || null, openBreak: openBreak || null, recent, shifts });
  }));

  app.get('/api/my/timesheet', needLogin, wrap(async (req, res) => {
    const [records, breaks] = await Promise.all([
      all('SELECT * FROM records WHERE user_id = ? ORDER BY clock_in DESC LIMIT 300', [req.session.uid]),
      all('SELECT b.* FROM breaks b JOIN records r ON r.id = b.record_id WHERE r.user_id = ?', [req.session.uid])
    ]);
    res.json(records.map(r => ({ ...r, breaks: breaks.filter(b => Number(b.record_id) === Number(r.id)) })));
  }));

  // Admin logs a shift for someone who forgot to clock in
  app.post('/api/admin/records', ...admin, wrap(async (req, res) => {
    const bad = error => res.status(400).json({ error });
    const a = new Date(req.body.clock_in), b = new Date(req.body.clock_out), mins = Number(req.body.break_minutes) || 0;
    const u = await one("SELECT id FROM users WHERE id = ? AND role = 'employee' AND password_hash != 'removed'", [req.body.user_id]);
    if (!u) return bad('Pick an employee');
    if (isNaN(a) || isNaN(b) || b <= a) return bad('Finish must be after start');
    if (b - a > 24 * 36e5) return bad('A shift cannot be longer than 24 hours');
    if (b > Date.now()) return bad('Finish time is in the future');
    if (mins < 0 || mins * 60000 >= b - a) return bad('The break is longer than the shift');
    if (await one('SELECT 1 AS x FROM records WHERE user_id = ? AND clock_in < ? AND (clock_out IS NULL OR clock_out > ?)', [u.id, b.toISOString(), a.toISOString()]))
      return bad('They already have hours in that time. Edit those instead.');
    const monday = new Date(a.toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }) + 'T12:00:00');
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    if (await one('SELECT 1 AS x FROM approvals WHERE user_id = ? AND week_start = ?', [u.id, monday.toLocaleDateString('en-CA')]))
      return bad('That week is approved. Unlock it on the Approvals tab first.');
    const added = await run('INSERT INTO records (user_id, clock_in, clock_out) VALUES (?, ?, ?)', [u.id, a.toISOString(), b.toISOString()]);
    if (mins) {
      const start = a.getTime() + (b - a - mins * 60000) / 2;
      await run('INSERT INTO breaks (record_id, start_at, end_at, paid) VALUES (?, ?, ?, 0)',
        [Number(added.lastInsertRowid), new Date(start).toISOString(), new Date(start + mins * 60000).toISOString()]);
    }
    res.json({ ok: true });
  }));

  // What an employee needs to estimate their own pay
  app.get('/api/my/pay-info', needLogin, wrap(async (req, res) => {
    const [user, rules, holidays] = await Promise.all([
      one('SELECT loading_pct FROM users WHERE id = ?', [req.session.uid]),
      all('SELECT id, name, multiplier, kind FROM rate_rules'),
      all('SELECT holiday_date, name FROM holidays ORDER BY holiday_date')
    ]);
    res.json({ loading: Number(user.loading_pct) || 0, rules, holidays });
  }));

  // Remove an employee but keep their past hours for payroll
  app.delete('/api/admin/users/:id', ...admin, wrap(async (req, res) => {
    const u = await one('SELECT * FROM users WHERE id = ?', [req.params.id]);
    if (!u || u.role === 'admin') return res.status(400).json({ error: 'Cannot remove this account' });
    const now = new Date().toISOString();
    await run('UPDATE breaks SET end_at = ? WHERE end_at IS NULL AND record_id IN (SELECT id FROM records WHERE user_id = ?)', [now, u.id]);
    await run('UPDATE records SET clock_out = ? WHERE user_id = ? AND clock_out IS NULL', [now, u.id]);
    await run('DELETE FROM shifts WHERE user_id = ? AND shift_date >= ?', [u.id, now.slice(0, 10)]);
    await run('UPDATE users SET name = ?, password_hash = ? WHERE id = ?', [`${u.name} (removed #${u.id})`, 'removed', u.id]);
    checked.delete(Number(u.id));
    res.json({ ok: true });
  }));

  app.post('/api/admin/users/:id/password', ...admin, wrap(async (req, res) => {
    const pw = String(req.body.password || '');
    if (pw.length < 6) return res.status(400).json({ error: 'Use at least 6 characters' });
    await run("UPDATE users SET password_hash = ? WHERE id = ? AND role != 'admin'", [require('bcryptjs').hashSync(pw, 10), req.params.id]);
    res.json({ ok: true });
  }));

  app.delete('/api/admin/shifts/:id', ...admin, wrap(async (req, res) => {
    await run('DELETE FROM shifts WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  }));

  app.delete('/api/admin/records/:id', ...admin, wrap(async (req, res) => {
    await run('DELETE FROM breaks WHERE record_id = ?', [req.params.id]);
    await run('DELETE FROM records WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  }));

  // Admin adds a missed break, placed in the middle of the shift
  app.post('/api/admin/records/:id/break', ...admin, wrap(async (req, res) => {
    const r = await one('SELECT * FROM records WHERE id = ?', [req.params.id]);
    if (!r || !r.clock_out) return res.status(400).json({ error: 'The shift must be clocked out first' });
    const ms = Number(req.body.minutes) * 60000;
    const length = new Date(r.clock_out) - new Date(r.clock_in);
    const used = (await all('SELECT * FROM breaks WHERE record_id = ?', [r.id]))
      .reduce((s, b) => s + (new Date(b.end_at) - new Date(b.start_at)), 0);
    if (!(ms > 0) || used + ms > length) return res.status(400).json({ error: 'Breaks cannot be longer than the shift' });
    const start = new Date(r.clock_in).getTime() + (length - ms) / 2;
    await run('INSERT INTO breaks (record_id, start_at, end_at, paid) VALUES (?, ?, ?, ?)',
      [r.id, new Date(start).toISOString(), new Date(start + ms).toISOString(), req.body.paid ? 1 : 0]);
    res.json({ ok: true });
  }));
};
