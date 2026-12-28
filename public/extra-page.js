(() => {
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const btn = (text, onclick, cls = 'small') => el('button', { textContent: text, onclick, className: cls, type: 'button' });
const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const sydDate = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
const time = iso => iso ? new Date(iso).toLocaleTimeString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' }) : '';
const table = (head, rows) => '<tr>' + head.map(h => `<th>${h}</th>`).join('') + '</tr>' + (rows || `<tr><td colspan="${head.length}">Nothing here yet.</td></tr>`);
const safe = fn => async (...a) => { try { await fn(...a); } catch (e) { alert(e.message); } };

// Show / hide password
document.querySelectorAll('input[type=password]').forEach(input => {
  const b = btn('Show', () => {
    input.type = input.type === 'password' ? 'text' : 'password';
    b.textContent = input.type === 'password' ? 'Show' : 'Hide';
  });
  input.after(b);
});

// Break countdown
const length = el('select', { id: 'breakLen' });
length.innerHTML = [10, 15, 30, 45, 60].map(m => `<option value="${m}" ${m === 30 ? 'selected' : ''}>${m} min</option>`).join('');
$('breakBtn').before(length);
const left = el('div', { className: 'status' });
$('breakRow').after(left);
let current = null, alerted = null, audio;
$('breakBtn').addEventListener('click', () => {
  audio = audio || new (window.AudioContext || window.webkitAudioContext)();
  if (window.Notification && Notification.permission === 'default') Notification.requestPermission();
});
function remind() {
  alerted = current.id;
  if (navigator.vibrate) navigator.vibrate([500, 200, 500]);
  if (audio) { const o = audio.createOscillator(); o.connect(audio.destination); o.start(); o.stop(audio.currentTime + 1); }
  try { new Notification('Your break is over'); } catch (e) {}
}
setInterval(() => {
  length.disabled = !!current;
  if (!current) { left.textContent = ''; return; }
  const key = 'break-' + current.start_at;
  if (!localStorage.getItem(key)) localStorage.setItem(key, length.value);
  const s = Math.round(Number(localStorage.getItem(key)) * 60 - (Date.now() - new Date(current.start_at)) / 1000);
  const a = Math.abs(s), text = Math.floor(a / 60) + ':' + String(a % 60).padStart(2, '0');
  left.textContent = s > 0 ? `Break time left: ${text}` : `Break is over by ${text}`;
  if (s <= 0 && alerted !== current.id) remind();
}, 1000);

// My timesheet (employee)
const mine = el('div', { className: 'card' });
mine.innerHTML = '<h3>My timesheet</h3><div class="row"><input type="date" id="myWeek"></div><p class="hint" id="myTotal"></p><table id="mySheet"></table>';
$('employee').append(mine);
$('myWeek').value = sydDate(new Date());
async function loadMine() {
  const records = await api('/api/my/timesheet');
  const d = new Date(($('myWeek').value || sydDate(new Date())) + 'T12:00:00');
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  const from = d.toLocaleDateString('en-CA'); d.setDate(d.getDate() + 6);
  const to = d.toLocaleDateString('en-CA');
  let total = 0;
  const rows = records.filter(r => sydDate(r.clock_in) >= from && sydDate(r.clock_in) <= to).map(r => {
    let unpaid = 0, all = 0;
    r.breaks.forEach(b => { const h = b.end_at ? (new Date(b.end_at) - new Date(b.start_at)) / 36e5 : 0; all += h; if (!Number(b.paid)) unpaid += h; });
    const hours = r.clock_out ? Math.max(0, (new Date(r.clock_out) - new Date(r.clock_in)) / 36e5 - unpaid) : 0;
    total += hours;
    return `<tr><td>${day(sydDate(r.clock_in))}</td><td>${time(r.clock_in)}</td><td>${time(r.clock_out)}</td><td>${Math.round(all * 60)} min</td><td>${hours.toFixed(2)}</td></tr>`;
  }).join('');
  $('myTotal').textContent = `${day(from)} to ${day(to)}. Total: ${total.toFixed(2)} hours`;
  $('mySheet').innerHTML = table(['Date', 'In', 'Out', 'Breaks', 'Hours'], rows);
}
$('myWeek').onchange = loadMine;

// Employee screen: days on shifts, timesheet, break status
const baseEmployee = loadEmployee;
loadEmployee = async function () {
  await baseEmployee();
  const s = await api('/api/clock/status');
  current = s.openBreak;
  $('myShifts').innerHTML = table(['Date', 'Start', 'End'], s.shifts.map(x => `<tr><td>${day(x.shift_date)}</td><td>${esc(x.start_time)}</td><td>${esc(x.end_time)}</td></tr>`).join(''));
  await loadMine();
};

// Admin shifts: day names, upcoming first, delete
loadShifts = async function () {
  const today = sydDate(new Date());
  const list = (await api('/api/admin/shifts')).sort((a, b) =>
    (a.shift_date < today) - (b.shift_date < today) || (a.shift_date < today ? -1 : 1) * a.shift_date.localeCompare(b.shift_date));
  $('shiftList').innerHTML = table(['Date', 'Employee', 'Start', 'End', ''], list.map(s => `<tr><td>${day(s.shift_date)}</td><td>${esc(s.name)}</td><td>${esc(s.start_time)}</td><td>${esc(s.end_time)}</td><td></td></tr>`).join(''));
  list.forEach((s, i) => $('shiftList').rows[i + 1].cells[4].append(btn('Delete', safe(async () => {
    if (confirm('Delete this shift?')) { await api('/api/admin/shifts/' + s.id, 'DELETE'); await loadShifts(); }
  }), 'small danger')));
};

// Employees: remove and reset password
const basePeople = loadPeople;
loadPeople = async function () {
  await basePeople();
  const gone = / \(removed #\d+\)$/;
  [...$('shiftUser').options].forEach(o => { if (gone.test(o.text)) o.remove(); });
  [...$('people').rows].slice(1).forEach(row => {
    const name = row.cells[0].textContent;
    if (gone.test(name)) return row.remove();
    if (row.cells[1].textContent.trim() === 'Admin') return;
    const id = row.querySelector('input').id.split('-')[1];
    row.cells[4].append(' ', btn('New password', safe(async () => {
      const password = prompt('New password for ' + name + ' (6+ characters)');
      if (password) { await api(`/api/admin/users/${id}/password`, 'POST', { password }); alert('Password changed'); }
    })), ' ', btn('Remove', safe(async () => {
      if (confirm('Remove ' + name + '? Past hours are kept.')) { await api('/api/admin/users/' + id, 'DELETE'); await loadPeople(); }
    }), 'small danger'));
  });
};

// Timesheet: add break, delete entry
const baseSheet = loadSheet;
loadSheet = async function () {
  await baseSheet();
  sheetRows.forEach((r, i) => {
    const row = $('sheet').rows[i + 1];
    row.cells[1].textContent = day(sydDate(r.clock_in)) + ', ' + time(r.clock_in);
    row.cells[row.cells.length - 1].append(' ', btn('Add break', safe(async () => {
      const minutes = prompt('Break length in minutes', '30');
      if (!minutes) return;
      const paid = confirm('Is it a PAID break? OK = paid, Cancel = unpaid');
      await api(`/api/admin/records/${r.id}/break`, 'POST', { minutes, paid });
      await loadSheet();
    })), ' ', btn('Delete', safe(async () => {
      if (confirm('Delete these hours for good?')) { await api('/api/admin/records/' + r.id, 'DELETE'); await loadSheet(); }
    }), 'small danger'));
  });
};

// Sudoku
const game = el('div', { className: 'card' });
game.innerHTML = '<h3>Sudoku</h3><div class="row" id="sudokuBar"></div><div id="grid" style="display:grid;grid-template-columns:repeat(9,1fr);max-width:360px;margin:auto"></div><p class="status" id="sudokuMsg"></p>';
$('employee').append(game);
const mix = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);
function newGame() {
  const lines = () => mix([0, 1, 2]).flatMap(g => mix([0, 1, 2]).map(i => g * 3 + i));
  const rows = lines(), cols = lines(), nums = mix([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const blanks = new Set(mix([...Array(81).keys()]).slice(0, 42));
  $('grid').innerHTML = ''; $('sudokuMsg').textContent = '';
  rows.forEach((r, y) => cols.forEach((c, x) => {
    const given = !blanks.has(y * 9 + x);
    const cell = el('input', { inputMode: 'numeric', maxLength: 1, readOnly: given, value: given ? nums[(r * 3 + Math.floor(r / 3) + c) % 9] : '' });
    cell.style.cssText = `width:100%;min-width:0;aspect-ratio:1;padding:0;text-align:center;border-radius:0;border-width:${y % 3 ? 1 : 2}px ${x % 3 === 2 ? 2 : 1}px ${y % 3 === 2 ? 2 : 1}px ${x % 3 ? 1 : 2}px;border-style:solid;border-color:var(--muted);${given ? 'font-weight:700;background:var(--line)' : ''}`;
    cell.oninput = () => { cell.value = cell.value.replace(/[^1-9]/g, ''); };
    $('grid').append(cell);
  }));
}
function check() {
  const v = [...$('grid').children].map(c => c.value);
  if (v.includes('')) return $('sudokuMsg').textContent = 'Some squares are still empty.';
  const good = [...Array(9).keys()].every(i => [
    v.filter((_, k) => Math.floor(k / 9) === i),
    v.filter((_, k) => k % 9 === i),
    v.filter((_, k) => Math.floor(k / 27) * 3 + Math.floor(k % 9 / 3) === i)
  ].every(g => new Set(g).size === 9));
  $('sudokuMsg').textContent = good ? 'Solved. Nice work!' : 'Not quite. Something repeats.';
}
$('sudokuBar').append(btn('New game', newGame), btn('Check', check));
newGame();

// If already logged in, refresh the screen with the new features
api('/api/me').then(me => me.role === 'admin' ? loadPeople() : loadEmployee()).catch(() => {});
})();
