(() => {
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const note = (m) => alert(m);
const safe = fn => async (...a) => { try { await fn(...a); } catch (e) { note(e.message); } };

// Wrap the existing Edit button so it also shows the breaks for that shift.
const priorEdit = window.editRow;
window.editRow = async function (i) {
  priorEdit(i);
  const r = sheetRows[i];
  const row = $('sheet').rows[i + 1];
  const cell = row.cells[row.cells.length - 1];
  const box = el('div', { className: 'card', style: 'margin:8px 0;padding:12px' });
  box.innerHTML = '<strong>Breaks on this shift</strong><div class="hint">Change the length or paid tick, then tap Save break. Delete removes a mistaken break.</div>';
  const list = el('div');
  box.append(list);
  cell.append(box);

  async function draw() {
    const breaks = await api('/api/admin/records/' + r.id + '/breaks');
    list.innerHTML = '';
    if (!breaks.length) { list.textContent = 'No breaks on this shift.'; return; }
    breaks.forEach((b, n) => {
      const line = el('div', { className: 'row', style: 'align-items:center;gap:8px;margin:6px 0' });
      const mins = el('input', { type: 'number', min: 1, step: 1, value: b.minutes || '', disabled: b.open, style: 'width:80px' });
      const paid = el('input', { type: 'checkbox', checked: !!b.paid, disabled: b.open });
      const save = el('button', { className: 'small', type: 'button', textContent: 'Save break', disabled: b.open,
        onclick: safe(async () => {
          await api('/api/admin/breaks/' + b.id, 'PUT', { minutes: mins.value, paid: paid.checked });
          await loadSheet();
          note('Break saved. The timesheet now shows the new hours and pay.');
        }) });
      const del = el('button', { className: 'small danger', type: 'button', textContent: 'Delete',
        onclick: safe(async () => {
          if (!confirm('Delete this break?')) return;
          await api('/api/admin/breaks/' + b.id, 'DELETE');
          await loadSheet();
          note('Break deleted. The timesheet now shows the new hours and pay.');
        }) });
      line.append('Break ' + (n + 1) + ':', mins, 'min', el('label', { textContent: ' paid' }), paid, save, del);
      if (b.open) line.append(el('span', { className: 'hint', textContent: 'Still running. End it by clocking the employee out.' }));
      list.append(line);
    });
  }
  await draw();
};

})();
