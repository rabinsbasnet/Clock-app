(() => {
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const sydney = { timeZone: 'Australia/Sydney' };
const note = m => alert(m);
const safe = fn => async (...a) => { try { await fn(...a); } catch (e) { note(e.message); } };
const money = n => '$' + Number(n || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hm = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'; };
const nice = d => new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
const clockTime = iso => new Date(iso).toLocaleTimeString('en-AU', { ...sydney, hour: 'numeric', minute: '2-digit' });
const since = iso => hm((Date.now() - new Date(iso)) / 36e5);
const todayKey = () => new Date().toLocaleDateString('en-CA', sydney);
const initial = n => (n || '?').trim().charAt(0).toUpperCase();

// ================= ADMIN =================
const adminBox = document.getElementById('admin');
if (adminBox) {
  // New tabs: Today and Approvals, placed at the front and before Timesheet
  const tabs = document.getElementById('adminTabs');
  const mk = (key, label) => {
    const b = el('button', { textContent: label });
    b.dataset.tab = key;
    return b;
  };
  tabs.prepend(mk('today', 'Today'));
  tabs.insertBefore(mk('approvals', 'Approvals'), tabs.querySelector('[data-tab=sheet]'));
  tabs.insertBefore(mk('requests', 'Requests'), tabs.querySelector('[data-tab=sheet]'));

  ['today', 'approvals', 'requests'].forEach(k => {
    const card = el('div', { id: 'tab-' + k, className: 'card hidden' });
    adminBox.append(card);
  });

  // Take over tab clicks so the new tabs show and hide properly
  const ALL = ['today', 'people', 'shifts', 'rates', 'holidays', 'cycles', 'approvals', 'requests', 'sheet'];
  const loaders = {
    today: loadToday, approvals: loadApprovals, requests: loadRequests,
    people: () => loadPeople(), shifts: () => loadShifts(), rates: () => loadRules(),
    holidays: () => loadHolidays(), cycles: () => loadCycle(), sheet: () => loadSheet()
  };
  const newTabs = el('div');
  tabs.replaceWith(tabs.cloneNode(true));
  const tabBar = document.getElementById('adminTabs');
  tabBar.addEventListener('click', e => {
    const tab = e.target.dataset && e.target.dataset.tab;
    if (!tab) return;
    tabBar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.target));
    ALL.forEach(t => { const c = document.getElementById('tab-' + t); if (c) c.classList.toggle('hidden', t !== tab); });
    safe(loaders[tab])();
  });

  // Open on Today
  document.getElementById('tab-people').classList.add('hidden');
  tabBar.querySelectorAll('button').forEach(b => b.classList.remove('on'));
  tabBar.querySelector('[data-tab=today]').classList.add('on');
  document.getElementById('tab-today').classList.remove('hidden');

  // ---- Today board ----
  async function loadToday() {
    const box = document.getElementById('tab-today');
    const [t, w, reqs] = await Promise.all([api('/api/admin/today'), api('/api/admin/week'), api('/api/admin/requests')]);
    const pending = reqs.filter(r => r.status === 'pending').length;
    const toApprove = w.people.filter(p => !p.approved && p.hours > 0).length;
    const over = w.people.filter(p => p.overtime);
    box.innerHTML = '';
    const grid = el('div', { className: 'bento' });

    const live = el('div', { className: 'b b-wide' });
    live.innerHTML = '<small>Working now</small><h3>' + t.working.length + ' of ' + t.staffCount + ' staff</h3>';
    if (!t.working.length) live.append(el('p', { className: 'hint', textContent: 'Nobody is clocked in right now.' }));
    t.working.forEach(p => {
      const row = el('div', { className: 'who' });
      row.innerHTML = '<span class="avatar">' + initial(p.name) + '</span><span class="wname"></span>' +
        '<span class="wstate ' + (p.onBreak ? 'brk' : 'on') + '">' + (p.onBreak ? (p.breakPaid ? 'Paid break' : 'Unpaid break') : 'Working') + '</span>' +
        '<span class="wtime">' + since(p.since) + '</span>';
      row.querySelector('.wname').textContent = p.name;
      live.append(row);
    });
    grid.append(live);

    const week = el('div', { className: 'b b-sky' });
    week.innerHTML = '<small>This week</small><h3>' + hm(w.totalHours) + '</h3><p>' + money(w.totalPay) + ' estimated pay</p>';
    grid.append(week);

    const appr = el('div', { className: 'b b-mint' });
    appr.innerHTML = '<small>Timesheets to approve</small><h3>' + toApprove + '</h3>';
    const go = el('button', { className: 'small', textContent: 'Open approvals', onclick: () => tabBar.querySelector('[data-tab=approvals]').click() });
    appr.append(go);
    grid.append(appr);

    const ot = el('div', { className: 'b ' + (over.length ? 'b-amber' : 'b-butter') });
    ot.innerHTML = '<small>Overtime watch</small><h3>' + (over.length ? over.length + ' over 38 hrs' : 'All clear') + '</h3>' +
      '<p>' + (over.length ? over.map(p => p.name + ' ' + hm(p.hours)).join(', ') : 'Nobody is near 38 hours this week.') + '</p>';
    grid.append(ot);

    const rq = el('div', { className: 'b b-lav' });
    rq.innerHTML = '<small>Requests</small><h3>' + pending + ' waiting</h3>';
    rq.append(el('button', { className: 'small', textContent: 'Review', onclick: () => tabBar.querySelector('[data-tab=requests]').click() }));
    grid.append(rq);

    box.append(grid);
  }

  // ---- Approvals ----
  let weekDate = todayKey();
  async function loadApprovals() {
    const box = document.getElementById('tab-approvals');
    const w = await api('/api/admin/week?date=' + weekDate);
    box.innerHTML = '<div class="row"><h3 style="flex:1;margin:0">Approve timesheets</h3></div>' +
      '<p class="hint">Approving a week locks it. Nobody can edit or delete those hours until you unlock the week. Approve after you have checked the hours, then export for payroll.</p>';
    const bar = el('div', { className: 'row' });
    const shift = n => { const d = new Date(w.monday + 'T12:00:00'); d.setDate(d.getDate() + n); weekDate = d.toLocaleDateString('en-CA'); safe(loadApprovals)(); };
    bar.append(el('button', { className: 'small', textContent: 'Previous week', onclick: () => shift(-7) }),
      el('strong', { textContent: nice(w.monday) + ' to ' + nice(w.sunday) }),
      el('button', { className: 'small', textContent: 'Next week', onclick: () => shift(7) }),
      el('button', { textContent: 'Approve everyone', onclick: safe(async () => {
        if (!confirm('Approve and lock this week for all staff?')) return;
        await api('/api/admin/approve', 'POST', { all: true, week_start: w.monday });
        await loadApprovals();
      }) }));
    box.append(bar);
    const t = el('table');
    t.innerHTML = '<tr><th>Employee</th><th>Hours</th><th>Pay</th><th>Status</th><th></th></tr>';
    if (!w.people.length) t.innerHTML += '<tr><td colspan="5">No staff yet.</td></tr>';
    w.people.forEach(p => {
      const row = t.insertRow();
      row.innerHTML = '<td></td><td>' + hm(p.hours) + (p.overtime ? ' <span class="pill warn">Overtime</span>' : '') + '</td><td>' + money(p.pay) + '</td>' +
        '<td><span class="pill ' + (p.approved ? 'good' : '') + '">' + (p.approved ? 'Approved' : 'Waiting') + '</span></td><td></td>';
      row.cells[0].textContent = p.name;
      row.cells[4].append(el('button', {
        className: 'small' + (p.approved ? ' danger' : ''), textContent: p.approved ? 'Unlock' : 'Approve',
        onclick: safe(async () => {
          await api('/api/admin/' + (p.approved ? 'unapprove' : 'approve'), 'POST', { user_id: p.id, week_start: w.monday });
          await loadApprovals();
        })
      }));
    });
    box.append(t);
    box.append(el('p', { className: 'hint', textContent: 'Overtime shows at 38 hours or more. That is a general guide, so check your own award for the real limit.' }));
  }

  // ---- Requests ----
  async function loadRequests() {
    const box = document.getElementById('tab-requests');
    const list = await api('/api/admin/requests');
    box.innerHTML = '<h3>Leave and shift swap requests</h3><p class="hint">Approving a swap removes the shift from that person. Add it for someone else on the Shifts tab.</p>';
    const t = el('table');
    t.innerHTML = '<tr><th>Employee</th><th>Type</th><th>When</th><th>Note</th><th>Status</th><th></th></tr>';
    if (!list.length) t.innerHTML += '<tr><td colspan="6">No requests yet.</td></tr>';
    list.forEach(q => {
      const row = t.insertRow();
      const when = q.kind === 'leave' && q.end_date !== q.start_date ? nice(q.start_date) + ' to ' + nice(q.end_date) : nice(q.start_date);
      row.innerHTML = '<td></td><td>' + (q.kind === 'leave' ? 'Leave' : 'Shift swap') + '</td><td>' + when + '</td><td></td>' +
        '<td><span class="pill ' + (q.status === 'approved' ? 'good' : q.status === 'declined' ? 'warn' : '') + '">' +
        q.status.charAt(0).toUpperCase() + q.status.slice(1) + '</span></td><td></td>';
      row.cells[0].textContent = q.name;
      row.cells[3].textContent = q.note || '';
      if (q.status === 'pending') {
        const decide = ok => safe(async () => { await api('/api/admin/requests/' + q.id + '/decide', 'POST', { approve: ok }); await loadRequests(); });
        row.cells[5].append(el('button', { className: 'small', textContent: 'Approve', onclick: decide(true) }), ' ',
          el('button', { className: 'small danger', textContent: 'Decline', onclick: decide(false) }));
      }
    });
    box.append(t);
  }

  safe(loadToday)();
  setInterval(() => { if (!document.getElementById('tab-today').classList.contains('hidden')) safe(loadToday)(); }, 30000);
}

// ================= EMPLOYEE =================
const emp = document.getElementById('employee');
if (emp) {
  // Weekly bar chart tile and break ring tile, inserted under the stat tiles
  const extra = el('div', { className: 'bento emp-bento' });
  extra.innerHTML =
    '<div class="b b-butter" id="chartTile"><small>Your week</small><div class="bars" id="bars"></div></div>' +
    '<div class="b b-lav" id="ringTile" style="display:none"><small>Break</small><div class="ring" id="ring"><span id="ringText">0:00</span></div></div>' +
    '<div class="b b-rose" id="swapTile"><small>Need a change?</small><div class="quick"><button class="small" id="swapBtn">Swap a shift</button><button class="small" id="leaveBtn">Request leave</button></div></div>' +
    '<div class="b b-mint" id="lockTile" style="display:none"><small>This week</small><h3>Approved</h3><p>Your hours are locked in.</p></div>';
  const tiles = emp.querySelector('.tiles');
  (tiles || emp.querySelector('.card')).after(extra);

  // Requests card
  const reqCard = el('div', { className: 'card', id: 'myRequests' });
  reqCard.innerHTML = '<h3>My requests</h3><div id="reqForm" class="hidden"></div><table id="reqTable"></table>';
  emp.append(reqCard);

  const form = document.getElementById('reqForm');
  function openForm(kind) {
    form.classList.remove('hidden');
    form.innerHTML = '';
    const row = el('div', { className: 'row' });
    const start = el('input', { type: 'date', value: todayKey() });
    const end = el('input', { type: 'date', value: todayKey() });
    const noteBox = el('input', { placeholder: 'Add a note (optional)' });
    let pick;
    if (kind === 'swap') {
      pick = el('select');
      api('/api/clock/status').then(s => {
        const up = s.shifts.filter(x => x.shift_date >= todayKey()).sort((a, b) => a.shift_date.localeCompare(b.shift_date));
        pick.innerHTML = up.length ? up.map(x => '<option value="' + x.id + '" data-date="' + x.shift_date + '">' + nice(x.shift_date) + ', ' + x.start_time + ' to ' + x.end_time + '</option>').join('') : '<option value="">No upcoming shifts</option>';
      });
      row.append(pick);
    } else row.append(el('label', { textContent: 'From ' }), start, el('label', { textContent: ' To ' }), end);
    row.append(noteBox, el('button', { textContent: 'Send request', onclick: safe(async () => {
      const body = kind === 'swap'
        ? { kind, shift_id: pick.value, start_date: (pick.selectedOptions[0] || {}).dataset ? pick.selectedOptions[0].dataset.date : '', note: noteBox.value }
        : { kind, start_date: start.value, end_date: end.value, note: noteBox.value };
      await api('/api/my/requests', 'POST', body);
      form.classList.add('hidden');
      note('Request sent. Your manager will review it.');
      await loadReqs();
    }) }), el('button', { className: 'small ghost2', textContent: 'Cancel', onclick: () => form.classList.add('hidden') }));
    form.append(row);
  }
  document.getElementById('swapBtn').onclick = () => openForm('swap');
  document.getElementById('leaveBtn').onclick = () => openForm('leave');

  async function loadReqs() {
    const list = await api('/api/my/requests');
    const t = document.getElementById('reqTable');
    t.innerHTML = '<tr><th>Type</th><th>When</th><th>Status</th><th></th></tr>';
    if (!list.length) t.innerHTML += '<tr><td colspan="4">No requests yet.</td></tr>';
    list.forEach(q => {
      const row = t.insertRow();
      const when = q.kind === 'leave' && q.end_date !== q.start_date ? nice(q.start_date) + ' to ' + nice(q.end_date) : nice(q.start_date);
      row.innerHTML = '<td>' + (q.kind === 'leave' ? 'Leave' : 'Shift swap') + '</td><td>' + when + '</td>' +
        '<td><span class="pill ' + (q.status === 'approved' ? 'good' : q.status === 'declined' ? 'warn' : '') + '">' + q.status.charAt(0).toUpperCase() + q.status.slice(1) + '</span></td><td></td>';
      if (q.status === 'pending') row.cells[3].append(el('button', { className: 'small danger', textContent: 'Cancel', onclick: safe(async () => { await api('/api/my/requests/' + q.id, 'DELETE'); await loadReqs(); }) }));
    });
  }

  // Weekly bar chart: hours per day, Monday to Sunday
  async function loadBars() {
    const rows = await api('/api/my/timesheet');
    const d = new Date(todayKey() + 'T12:00:00');
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const days = [...Array(7)].map((_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return x.toLocaleDateString('en-CA'); });
    const hours = days.map(k => rows.filter(r => new Date(r.clock_in).toLocaleDateString('en-CA', sydney) === k).reduce((s, r) => {
      const end = r.clock_out ? new Date(r.clock_out) : new Date();
      let un = 0;
      (r.breaks || []).forEach(b => { if (!Number(b.paid)) un += ((b.end_at ? new Date(b.end_at) : new Date()) - new Date(b.start_at)) / 36e5; });
      return s + Math.max(0, (end - new Date(r.clock_in)) / 36e5 - un);
    }, 0));
    const max = Math.max(4, ...hours);
    const bars = document.getElementById('bars');
    bars.innerHTML = '';
    hours.forEach((h, i) => {
      const col = el('div', { className: 'bar' + (days[i] === todayKey() ? ' today' : '') });
      col.innerHTML = '<i style="height:' + Math.max(4, Math.round(h / max * 100)) + '%"></i><span>' + 'MTWTFSS'[i] + '</span>';
      col.title = hm(h);
      bars.append(col);
    });
    const w = await api('/api/my/week');
    document.getElementById('lockTile').style.display = w.approved ? '' : 'none';
  }

  // Break ring: reads the countdown the earlier script already prints
  function updateRing() {
    const tile = document.getElementById('ringTile');
    const status = [...document.querySelectorAll('#employee .status')].map(n => n.textContent).find(t => /Break (time left|is over)/.test(t));
    if (!status) { tile.style.display = 'none'; return; }
    tile.style.display = '';
    const m = status.match(/(\d+):(\d+)/);
    const over = /over/.test(status);
    const secs = m ? Number(m[1]) * 60 + Number(m[2]) : 0;
    const planned = Number(document.getElementById('breakLen') ? document.getElementById('breakLen').value : 30) * 60;
    const pct = over ? 100 : Math.max(0, Math.min(100, 100 - secs / planned * 100));
    const ring = document.getElementById('ring');
    ring.style.setProperty('--pct', pct);
    ring.classList.toggle('over', over);
    document.getElementById('ringText').textContent = (over ? '+' : '') + (m ? m[1] + ':' + m[2] : '0:00');
  }
  setInterval(updateRing, 1000);

  // Little celebration when the clock-in works
  const clockBtn = document.getElementById('clockBtn');
  if (clockBtn) clockBtn.addEventListener('click', () => {
    if (clockBtn.classList.contains('out')) return;
    const burst = el('div', { className: 'confetti' });
    for (let i = 0; i < 18; i++) {
      const p = el('i');
      p.style.setProperty('--x', (Math.random() * 200 - 100) + 'px');
      p.style.setProperty('--y', (Math.random() * -160 - 20) + 'px');
      p.style.background = ['#ff9d7a', '#ff7fa8', '#cdb8ff', '#a9d4ff', '#5fd9b2', '#ffd84d'][i % 6];
      burst.append(p);
    }
    clockBtn.parentElement.append(burst);
    setTimeout(() => burst.remove(), 1200);
  });

  const kick = () => { safe(loadBars)(); safe(loadReqs)(); };
  const watch = new MutationObserver(() => safe(loadBars)());
  if (clockBtn) watch.observe(clockBtn, { attributes: true, childList: true, characterData: true, subtree: true });
  kick();
  setInterval(() => safe(loadBars)(), 60000);
}
})();
