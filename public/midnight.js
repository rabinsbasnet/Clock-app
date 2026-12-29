(() => {
  const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const login = document.getElementById('login');

  // Force the dark theme. The midnight look is dark only.
  document.documentElement.setAttribute('data-theme', 'dark');
  const themeBtn = document.getElementById('themeBtn');
  if (themeBtn) themeBtn.style.display = 'none';

  // ---- Split login ----
  if (login) {
    const name = document.getElementById('name');
    const pass = document.getElementById('password');
    const btn = document.getElementById('loginBtn');
    const err = document.getElementById('loginErr');
    const row = login.querySelector('.row');

    const brand = el('div', { className: 'brandPane' });
    brand.innerHTML = '<div class="logo"></div><h1>Clock In</h1><p>Work. Track. Thrive.</p><p style="margin-top:28px">A smarter way to manage your work hours.</p>';

    const form = el('div', { className: 'formPane' });
    const title = el('h2', { textContent: 'Welcome back' });
    const sub = el('p', { className: 'hint', textContent: 'Sign in to continue' });
    const sw = el('div', { className: 'switch' });
    const emp = el('button', { type: 'button', textContent: 'Employee', className: 'on' });
    const adm = el('button', { type: 'button', textContent: 'Admin' });
    sw.append(emp, adm);
    const pick = who => {
      emp.classList.toggle('on', who === 'emp'); adm.classList.toggle('on', who === 'adm');
      title.textContent = who === 'adm' ? 'Admin login' : 'Welcome back';
      sub.textContent = who === 'adm' ? 'Access your dashboard' : 'Sign in to continue';
      name.placeholder = who === 'adm' ? 'Admin name' : 'Your name';
    };
    emp.onclick = () => pick('emp'); adm.onclick = () => pick('adm');
    pick('emp');

    const secure = el('p', { className: 'secure', textContent: 'Secure and encrypted' });
    const oldHeading = login.querySelector('h2'); const oldHint = login.querySelector('p.hint');
    if (oldHeading) oldHeading.remove();
    if (oldHint) oldHint.remove();

    // Move the real fields into the new form so login keeps working exactly as before
    form.append(title, sub, sw, row, btn, err, secure);
    login.innerHTML = '';
    login.append(brand, form);
  }

  // ---- Side menu on wide screens ----
  const side = el('nav', { className: 'sidenav' });
  document.body.append(side);

  function build() {
    const admin = document.getElementById('admin');
    const emp = document.getElementById('employee');
    const inAdmin = admin && !admin.classList.contains('hidden');
    const inEmp = emp && !emp.classList.contains('hidden');
    document.body.classList.toggle('has-side', !!(inAdmin || inEmp));
    side.innerHTML = '<div class="brand"><i></i>Clock In</div>';
    if (!inAdmin && !inEmp) return;

    const items = inAdmin
      ? [['Today', 'today'], ['Employees', 'people'], ['Shifts', 'shifts'], ['Rates', 'rates'], ['Holidays', 'holidays'], ['Pay cycles', 'cycles'], ['Approvals', 'approvals'], ['Requests', 'requests'], ['Timesheet', 'sheet']]
      : [['Dashboard', null], ['My shifts', 'myShifts'], ['Timesheet', 'mySheet'], ['Requests', 'myRequests']];

    items.forEach(([text, target], i) => {
      const b = el('button', { type: 'button', className: 'item' + (i === 0 ? ' on' : ''), textContent: text });
      b.onclick = () => {
        side.querySelectorAll('.item').forEach(x => x.classList.toggle('on', x === b));
        if (inAdmin) {
          const tab = document.querySelector('#adminTabs [data-tab="' + target + '"]');
          if (tab) tab.click();
        } else if (!target) window.scrollTo({ top: 0, behavior: 'smooth' });
        else { const n = document.getElementById(target); if (n) (n.closest('.card') || n).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      };
      side.append(b);
    });
    side.append(el('div', { className: 'spacer' }));
    const out = el('button', { type: 'button', className: 'item', textContent: 'Log out', onclick: () => { const l = document.getElementById('logout'); if (l) l.click(); } });
    side.append(out);
  }

  setInterval(() => {
    const a = document.getElementById('admin'), e = document.getElementById('employee');
    const sig = (a ? a.className : '') + '|' + (e ? e.className : '');
    if (side.dataset.sig !== sig) { side.dataset.sig = sig; build(); }
  }, 500);
  build();

  // ---- Hero state line: Off the Clock / On the Clock / On a Break ----
  const clock = document.getElementById('clockBtn');
  const hero = document.querySelector('#employee .card');
  if (hero && clock) {
    const line = el('p', { className: 'hint' });
    line.style.cssText = 'font-size:1.9rem;font-weight:800;letter-spacing:-.04em;color:#f7f8ff;margin:4px 0';
    const timer = document.getElementById('timer');
    if (timer) timer.before(line);
    setInterval(() => {
      const working = clock.classList.contains('out');
      const brk = document.getElementById('breakBtn');
      const onBreak = working && brk && brk.textContent.trim() === 'End break';
      line.textContent = onBreak ? 'On a Break' : working ? 'On the Clock' : 'Off the Clock';
    }, 700);
  }
})();