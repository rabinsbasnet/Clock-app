(() => {
  const $id = id => document.getElementById(id);
  const shown = id => $id(id) && !$id(id).classList.contains('hidden');
  const shop = document.createElement('div');
  shop.id = 'cozy';
  shop.innerHTML = `<svg viewBox="0 0 360 170" role="img" aria-label="The shop and its cat">
  <rect class="sky" x="30" y="18" width="120" height="92" rx="46"/>
  <circle class="orb" cx="115" cy="48" r="13"/>
  <path d="M90 18V110M30 70H150" stroke="#4a5488" stroke-width="4"/>
  <path class="lit" d="M276 42L220 150H340Z" fill="#ffd980" fill-opacity=".25"/>
  <path d="M280 0V28" stroke="#8a91ab" stroke-width="3"/><path d="M262 44q18-32 36 0Z" fill="#8957f5"/>
  <rect y="138" width="360" height="32" fill="#3a2f63"/>
  <g fill="#f2a766">
    <path class="tail" d="M230 134q42 2 30-34" fill="none" stroke="#f2a766" stroke-width="10" stroke-linecap="round"/>
    <ellipse cx="205" cy="122" rx="34" ry="20"/>
    <circle cx="182" cy="100" r="21"/><path d="M164 92l2-24 17 14ZM200 92l-2-24-17 14Z"/>
  </g>
  <g stroke="#3b2400" stroke-width="2.5" fill="none" stroke-linecap="round">
    <path class="asleep" d="M170 100q5 4 10 0M188 100q5 4 10 0"/>
    <path d="M181 110q3 3 6 0"/>
  </g>
  <g class="awake" fill="#3b2400"><circle cx="175" cy="99" r="3.5"/><circle cx="193" cy="99" r="3.5"/></g>
  <g class="tea"><path d="M118 118h26v12a13 13 0 01-26 0Z" fill="#36d9c5"/><path class="steam" d="M126 112q-6-8 0-15M137 112q-6-8 0-15" stroke="#fff" stroke-width="2.5" fill="none"/></g>
  <rect class="shade" width="360" height="170" fill="#050716"/>
  <text class="asleep zz" x="212" y="78" fill="#fff" font-size="18" font-weight="800">z z</text>
  </svg><p id="cozyLine"></p><div id="cozyWindows"></div>`;
  document.querySelector('main').prepend(shop);

  function sky() {
    const h = Number(new Date().toLocaleString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', hourCycle: 'h23' }));
    const [colour, orb] = h >= 5 && h < 8 ? ['#ffb89a', '#fff1b8'] : h >= 8 && h < 17 ? ['#9fd8ff', '#ffe36e']
      : h >= 17 && h < 20 ? ['#c88ae8', '#ffb25e'] : ['#0c1030', '#e8ecff'];
    shop.querySelector('.sky').setAttribute('fill', colour);
    shop.querySelector('.orb').setAttribute('fill', orb);
  }

  let team = null, fetched = 0;
  async function windows() {
    if (Date.now() - fetched < 30000) return;
    fetched = Date.now();
    try { team = await api('/api/admin/today'); } catch (e) { return; }
    const box = $id('cozyWindows');
    box.innerHTML = '';
    for (let i = 0; i < Math.max(team.staffCount, team.working.length); i++) {
      const p = team.working[i], w = document.createElement('div');
      w.className = 'win' + (p ? (p.onBreak ? ' brk' : ' on') : '');
      w.textContent = p ? p.name : 'Out';
      box.append(w);
    }
  }

  function tick() {
    let state = 'off', line = 'Miso is asleep. Sign in to wake the shop.';
    if (shown('admin')) {
      windows();
      if (team) {
        state = team.working.length ? 'working' : 'off';
        line = team.working.length + ' of ' + team.staffCount + ' staff clocked in';
      }
    } else {
      fetched = 0; team = null; $id('cozyWindows').innerHTML = '';
      if (shown('employee')) {
        const working = $id('clockBtn').classList.contains('out');
        const resting = working && $id('breakBtn').textContent.trim() === 'End break';
        state = resting ? 'break' : working ? 'working' : 'off';
        line = resting ? 'Tea’s poured. Enjoy your break.' : working ? 'Lights on. Miso’s keeping you company.' : 'Lights are off. Clock in to open up.';
      }
    }
    shop.dataset.state = state;
    $id('cozyLine').textContent = line;
    sky();
  }
  tick();
  setInterval(tick, 700);
})();
