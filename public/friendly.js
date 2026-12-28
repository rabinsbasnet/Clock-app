(() => {
  const box = document.querySelector('#employee .card');
  if (!box) return;

  // Greeting block at the top of the card
  const hello = document.createElement('div');
  hello.className = 'hello';
  hello.innerHTML = '<h3 id="helloTitle"></h3><p id="helloDate"></p>';
  box.prepend(hello);

  // Status line with a dot, placed above the clock
  const state = document.createElement('div');
  state.className = 'state';
  state.innerHTML = '<span class="dot"></span><span id="stateText">Ready when you are</span>';
  document.getElementById('timer').before(state);

  // Thank-you line under the clock button
  const thanks = document.createElement('p');
  thanks.className = 'thanks';
  document.getElementById('clockBtn').after(thanks);

  const sydney = { timeZone: 'Australia/Sydney' };
  const hourNow = () => Number(new Date().toLocaleString('en-AU', { ...sydney, hour: 'numeric', hour12: false })) % 24;
  const greet = () => {
    const h = hourNow();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  };
  const clock = iso => new Date(iso).toLocaleTimeString('en-AU', { ...sydney, hour: 'numeric', minute: '2-digit' });

  let name = '';
  let wasWorking = null;
  let startedAt = null;

  function paint() {
    const btn = document.getElementById('clockBtn');
    const brk = document.getElementById('breakBtn');
    const working = btn.classList.contains('out');
    const onBreak = working && brk && brk.textContent.trim() === 'End break';

    document.getElementById('helloTitle').textContent = greet() + (name ? ', ' + name : '');
    document.getElementById('helloDate').textContent =
      new Date().toLocaleDateString('en-AU', { ...sydney, weekday: 'long', day: 'numeric', month: 'long' });

    state.className = 'state' + (onBreak ? ' onbreak' : working ? ' working' : '');
    const paid = document.getElementById('breakPaid');
    const text = document.getElementById('stateText');
    if (onBreak) text.textContent = 'On a ' + (paid && paid.checked ? 'paid' : 'unpaid') + ' break';
    else if (working) text.textContent = startedAt ? 'On the clock since ' + clock(startedAt) : 'On the clock';
    else text.textContent = 'Ready when you are';

    // Just clocked out: show a thank-you with today's hours
    if (wasWorking === true && !working) showThanks();
    if (working) thanks.textContent = '';
    wasWorking = working;
  }

  async function showThanks() {
    try {
      const rows = await api('/api/my/timesheet');
      const today = new Date().toLocaleDateString('en-CA', sydney);
      let hours = 0;
      rows.forEach(r => {
        if (!r.clock_out) return;
        if (new Date(r.clock_in).toLocaleDateString('en-CA', sydney) !== today) return;
        let unpaid = 0;
        r.breaks.forEach(b => {
          if (b.end_at && !Number(b.paid)) unpaid += (new Date(b.end_at) - new Date(b.start_at)) / 36e5;
        });
        hours += Math.max(0, (new Date(r.clock_out) - new Date(r.clock_in)) / 36e5 - unpaid);
      });
      const mins = Math.round(hours * 60);
      if (mins > 0) thanks.textContent = 'Nice work. ' + Math.floor(mins / 60) + ' hours ' + (mins % 60) + ' minutes today.';
    } catch (e) { /* the thank-you is a bonus, ignore errors */ }
  }

  // Learn the employee's name and clock-in time
  async function learn() {
    try {
      const me = await api('/api/me');
      name = (me.name || '').split(' ')[0];
      const s = await api('/api/clock/status');
      startedAt = s.open ? s.open.clock_in : null;
      paint();
    } catch (e) { /* not logged in yet */ }
  }

  // Repaint whenever the clock button or break button changes
  const watch = new MutationObserver(() => { learn(); });
  ['clockBtn', 'breakBtn'].forEach(id => {
    const el = document.getElementById(id);
    if (el) watch.observe(el, { attributes: true, childList: true, characterData: true, subtree: true });
  });

  learn();
  setInterval(paint, 60000);
})();
