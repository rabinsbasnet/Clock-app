(() => {
  const employee = document.getElementById('employee');
  if (!employee) return;

  // Build the three tiles and place them under the clock card
  const tiles = document.createElement('div');
  tiles.className = 'tiles';
  tiles.innerHTML =
    '<div class="tile"><small>This week</small><strong id="tileWeek">0 hrs</strong></div>' +
    '<div class="tile"><small>Next shift</small><strong id="tileNext">None yet</strong></div>' +
    '<div class="tile"><small>Today</small><strong id="tileToday">0 hrs</strong></div>';
  employee.querySelector('.card').after(tiles);

  const sydney = { timeZone: 'Australia/Sydney' };
  const dayKey = iso => new Date(iso).toLocaleDateString('en-CA', sydney);
  const todayKey = () => new Date().toLocaleDateString('en-CA', sydney);
  const fmt = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'; };

  // Monday of the current week, as a yyyy-mm-dd string
  function mondayKey() {
    const d = new Date(todayKey() + 'T12:00:00');
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.toLocaleDateString('en-CA');
  }

  function hoursOf(r) {
    const end = r.clock_out ? new Date(r.clock_out) : new Date();
    let unpaid = 0;
    (r.breaks || []).forEach(b => {
      const e = b.end_at ? new Date(b.end_at) : new Date();
      if (!Number(b.paid)) unpaid += (e - new Date(b.start_at)) / 36e5;
    });
    return Math.max(0, (end - new Date(r.clock_in)) / 36e5 - unpaid);
  }

  async function refresh() {
    try {
      const rows = await api('/api/my/timesheet');
      const monday = mondayKey(), today = todayKey();
      let week = 0, day = 0;
      rows.forEach(r => {
        const k = dayKey(r.clock_in);
        if (k >= monday) week += hoursOf(r);
        if (k === today) day += hoursOf(r);
      });
      document.getElementById('tileWeek').textContent = fmt(week);
      document.getElementById('tileToday').textContent = fmt(day);

      const status = await api('/api/clock/status');
      const upcoming = status.shifts
        .filter(s => s.shift_date >= today)
        .sort((a, b) => (a.shift_date + a.start_time).localeCompare(b.shift_date + b.start_time))[0];
      const next = document.getElementById('tileNext');
      if (!upcoming) { next.textContent = 'None yet'; return; }
      const d = new Date(upcoming.shift_date + 'T12:00:00')
        .toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
      next.textContent = d + ', ' + upcoming.start_time;
    } catch (e) { /* tiles are a bonus, ignore errors */ }
  }

  // Refresh when the clock or break button changes, and every minute
  const watch = new MutationObserver(refresh);
  ['clockBtn', 'breakBtn'].forEach(id => {
    const el = document.getElementById(id);
    if (el) watch.observe(el, { attributes: true, childList: true, characterData: true, subtree: true });
  });
  refresh();
  setInterval(refresh, 60000);
})();
