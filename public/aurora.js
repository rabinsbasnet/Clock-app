(() => {
  const clockBtn = document.getElementById('clockBtn');

  // Set the mood: it drives the aurora colour
  function mood() {
    const working = clockBtn && clockBtn.classList.contains('out');
    const brk = document.getElementById('breakBtn');
    const onBreak = working && brk && brk.textContent.trim() === 'End break';
    document.body.dataset.mood = onBreak ? 'break' : working ? 'working' : 'out';
  }
  setInterval(mood, 700);
  mood();

  // Hold to clock in or out. A short tap only shows a hint.
  if (clockBtn) {
    const HOLD_MS = 900;
    let timer = null, start = 0, armed = false, raf = 0;

    const hint = document.createElement('p');
    hint.className = 'holdHint';
    hint.textContent = 'Press and hold the button';
    clockBtn.after(hint);

    const setRing = pct => clockBtn.style.setProperty('--hold', pct);
    const label = () => clockBtn.classList.contains('out') ? 'Hold to clock out' : 'Hold to clock in';
    const refresh = () => { hint.textContent = label(); };
    setInterval(refresh, 800);
    refresh();

    const tick = () => {
      const pct = Math.min(100, (performance.now() - start) / HOLD_MS * 100);
      setRing(pct);
      if (pct < 100 && armed) raf = requestAnimationFrame(tick);
    };
    const begin = e => {
      if (e.button && e.button !== 0) return;
      armed = true; start = performance.now();
      raf = requestAnimationFrame(tick);
      timer = setTimeout(() => {
        armed = false; setRing(0);
        if (navigator.vibrate) navigator.vibrate(40);
        clockBtn.dataset.confirmed = '1';
        clockBtn.click();
      }, HOLD_MS);
    };
    const cancel = () => { armed = false; clearTimeout(timer); cancelAnimationFrame(raf); setRing(0); };

    clockBtn.addEventListener('pointerdown', begin);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => clockBtn.addEventListener(t, cancel));
    clockBtn.addEventListener('contextmenu', e => e.preventDefault());

    // Block plain taps. Only a completed hold is allowed through.
    clockBtn.addEventListener('click', e => {
      if (clockBtn.dataset.confirmed === '1') { clockBtn.dataset.confirmed = ''; return; }
      e.stopImmediatePropagation(); e.preventDefault();
      hint.textContent = 'Keep holding until the ring fills';
      setTimeout(refresh, 1800);
    }, true);

    // Keyboard users can still press Enter or Space
    clockBtn.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { clockBtn.dataset.confirmed = '1'; }
    });
  }

  // Floating dock: jumps between sections on phones
  const dock = document.createElement('nav');
  dock.className = 'dock';
  document.body.append(dock);

  function buildDock() {
    dock.innerHTML = '';
    const admin = document.getElementById('admin');
    const emp = document.getElementById('employee');
    const show = (admin && !admin.classList.contains('hidden')) || (emp && !emp.classList.contains('hidden'));
    dock.classList.toggle('show', !!show);
    if (!show) return;

    const items = (admin && !admin.classList.contains('hidden'))
      ? [['Today', 'today'], ['Staff', 'people'], ['Shifts', 'shifts'], ['Approve', 'approvals'], ['Sheet', 'sheet']]
      : [['Home', null, () => window.scrollTo({ top: 0, behavior: 'smooth' })],
         ['Shifts', 'myShifts'], ['Hours', 'mySheet'], ['Requests', 'myRequests']];

    items.forEach(([text, target, custom]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = text;
      b.onclick = () => {
        dock.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        if (custom) return custom();
        if (admin && !admin.classList.contains('hidden')) {
          const tab = document.querySelector('#adminTabs [data-tab="' + target + '"]');
          if (tab) tab.click();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          const node = document.getElementById(target);
          if (node) (node.closest('.card') || node).scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
      dock.append(b);
    });
    dock.firstChild && dock.firstChild.classList.add('on');
  }
  setInterval(() => {
    const sig = (document.getElementById('admin') || {}).className + '|' + (document.getElementById('employee') || {}).className;
    if (dock.dataset.sig !== sig) { dock.dataset.sig = sig; buildDock(); }
  }, 600);
})();
