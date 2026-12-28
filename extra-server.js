module.exports = ({ app, all, one, run, wrap, needLogin, needAdmin }) => {
  // Removed employees can't keep using an old login
  app.use(wrap2(async (req, res, next) => {
    if (req.session && req.session.uid) {
      const u = await one('SELECT password_hash FROM users WHERE id = ?', [req.session.uid]);
      if (!u || u.password_hash === 'removed') req.session = null;
    }
    if (!req.session) req.session = {};
    next();
  }));
  function wrap2(fn) { return (req, res, next) => fn(req, res, next).catch(next); }
  const admin = [needLogin, needAdmin];

  app.get('/api/my/timesheet', needLogin, wrap(async (req, res) => {
    const records = await all('SELECT * FROM records WHERE user_id = ? ORDER BY clock_in DESC LIMIT 300', [req.session.uid]);
    const breaks = await all('SELECT b.* FROM breaks b JOIN records r ON r.id = b.record_id WHERE r.user_id = ?', [req.session.uid]);
    res.json(records.map(r => ({ ...r, breaks: breaks.filter(b => Number(b.record_id) === Number(r.id)) })));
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
