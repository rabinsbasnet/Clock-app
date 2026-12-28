module.exports = ({ app, all, one, run, wrap, needLogin, needAdmin }) => {
  const admin = [needLogin, needAdmin];

  // List the breaks on one shift
  app.get('/api/admin/records/:id/breaks', ...admin, wrap(async (req, res) => {
    const list = await all('SELECT * FROM breaks WHERE record_id = ? ORDER BY start_at', [req.params.id]);
    res.json(list.map(b => ({
      id: Number(b.id),
      paid: Number(b.paid) ? 1 : 0,
      open: !b.end_at,
      minutes: b.end_at ? Math.round((new Date(b.end_at) - new Date(b.start_at)) / 60000) : 0
    })));
  }));

  // Change a break's length or paid status. The start stays put, only the end moves.
  app.put('/api/admin/breaks/:id', ...admin, wrap(async (req, res) => {
    const b = await one('SELECT * FROM breaks WHERE id = ?', [req.params.id]);
    if (!b) return res.status(404).json({ error: 'Break not found' });
    const r = await one('SELECT * FROM records WHERE id = ?', [b.record_id]);
    const minutes = Number(req.body.minutes);
    if (!(minutes > 0)) return res.status(400).json({ error: 'Break length must be more than 0 minutes' });
    const start = new Date(b.start_at).getTime();
    const end = start + minutes * 60000;
    if (r.clock_out && end > new Date(r.clock_out).getTime())
      return res.status(400).json({ error: 'That break would run past the end of the shift' });
    await run('UPDATE breaks SET end_at = ?, paid = ? WHERE id = ?',
      [new Date(end).toISOString(), req.body.paid ? 1 : 0, b.id]);
    res.json({ ok: true });
  }));

  // Remove a break added by mistake
  app.delete('/api/admin/breaks/:id', ...admin, wrap(async (req, res) => {
    await run('DELETE FROM breaks WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  }));
};
