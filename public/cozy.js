(() => {
const $id = id => document.getElementById(id);
const zone = { timeZone: 'Australia/Sydney' };
const dayOf = d => new Date(d).toLocaleDateString('en-CA', zone);
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const nowMins = () => mins(new Date().toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
const nice = t => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pickOne = a => a[Math.floor(Math.random() * a.length)];

// fur, shade, belly, stripe, eye line
const SKINS = {
  Ginger: ['#ffcb8a', '#f08a3e', '#fff0da', '#d96f2a', '#2b1a3f'], Midnight: ['#5d5780', '#28243f', '#d8d1f0', '#17142b', '#fff'],
  Snow: ['#ffffff', '#d9dff0', '#fff4f7', '#bcc6e0', '#2b1a3f'], Storm: ['#c9cfdc', '#858ea5', '#f3f5fa', '#555e75', '#232338'],
  Calico: ['#fffaf2', '#f0dfca', '#ffffff', '#d98a3a', '#2b1a3f'], Lavender: ['#e6d6ff', '#a487e3', '#f8f2ff', '#7a59c2', '#2b1a3f'],
  Mint: ['#d2fcea', '#5accaa', '#f1fff9', '#2c9a7e', '#123b30']
};
const ACCESSORIES = { None: '🚫', Glasses: '👓', Bow: '🎀', Cap: '🧢', Party: '🥳', Crown: '👑' };
let look = { skin: 'Ginger', acc: 'None' };
try { Object.assign(look, JSON.parse(localStorage.getItem('miso-look'))); } catch (e) {}

document.head.insertAdjacentHTML('beforeend', `<style>
#employee #cozy{position:relative;flex-wrap:wrap}
#employee #cozy svg.miso{width:118px;height:130px;touch-action:manipulation}
#cozy .m-cat{cursor:pointer;outline:none;transform-box:fill-box;transform-origin:50% 100%;animation:mBreathe 3.4s ease-in-out infinite}
#cozy .m-head{transform-box:fill-box;transform-origin:50% 90%;transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
#cozy[data-act=hop] .m-cat{animation:mHop .7s ease 2}
#cozy[data-act=squish] .m-cat{animation:mSquish .5s ease}
#cozy[data-act=stretch] .m-cat{animation:mStretch 1.6s ease}
#cozy[data-act=wiggle] .m-cat{animation:mWiggle .35s ease 4}
#cozy[data-act=flip] .m-cat{transform-origin:50% 55%;animation:mFlip .9s cubic-bezier(.4,1.4,.5,1)}
.m-tail{transform-box:fill-box;transform-origin:0 100%;animation:mTail 2.4s ease-in-out infinite}
.m-ear{transform-box:fill-box;transform-origin:50% 100%;animation:mEar 4.5s infinite}
.m-eyes{transform-box:fill-box;transform-origin:center;animation:mBlink 4.1s infinite}
.m-pupil{transition:transform .15s}
.m-wave{transform-box:fill-box;transform-origin:20% 100%;animation:mWave .45s ease-in-out infinite alternate}
.m-type{animation:mType .3s ease-in-out infinite alternate}
.m-float{animation:mFloat 2.1s ease-in-out infinite}
#mText span{display:inline-block;animation:mWord .4s ease backwards}
#cozy .m-dress{position:absolute;right:0;top:0;width:32px;height:32px;padding:0;z-index:2}
#mWardrobe{flex-basis:100%;display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
#mWardrobe[hidden]{display:none}
#mWardrobe button{width:38px;height:38px;padding:0;border:2px solid transparent;box-shadow:none}
#mWardrobe button[aria-pressed=true]{border-color:var(--text);transform:scale(1.12)}
.m-bit{position:absolute;pointer-events:none;font-size:20px;z-index:3;animation:mBit 1s ease-out forwards}
@keyframes mBreathe{50%{transform:scale(1.02,.975)}}
@keyframes mHop{35%{transform:translateY(-26px) scale(.94,1.08)}70%{transform:scale(1.1,.9)}}
@keyframes mSquish{35%{transform:scale(1.18,.82)}65%{transform:scale(.92,1.1)}}
@keyframes mStretch{40%,65%{transform:scale(.9,1.16)}}
@keyframes mWiggle{25%{transform:rotate(-6deg)}75%{transform:rotate(6deg)}}
@keyframes mFlip{to{transform:rotate(360deg)}}
@keyframes mTail{50%{transform:rotate(18deg)}}
@keyframes mEar{90%{transform:none}93%{transform:rotate(-12deg)}96%{transform:rotate(5deg)}}
@keyframes mBlink{93%{transform:none}95%{transform:scaleY(.08)}}
@keyframes mWave{to{transform:rotate(28deg)}}
@keyframes mType{to{transform:translateY(-7px)}}
@keyframes mFloat{50%{transform:translateY(-8px)}}
@keyframes mWord{from{opacity:0;filter:blur(5px);transform:translateY(6px)}}
@keyframes mBit{to{transform:translate(var(--dx),var(--dy)) rotate(var(--r)) scale(.6);opacity:0}}
</style>`);

const line = (d, w = 4, c = 'var(--line)') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const eye = (x, big) => `<ellipse cx="${x}" cy="94" rx="${big ? 18 : 14}" ry="${big ? 20 : 16}" fill="#fff"/><g class="m-pupil"><ellipse cx="${x}" cy="96" rx="${big ? 14 : 9}" ry="${big ? 16 : 11}" fill="#2b1a3f"/><circle cx="${x + 4}" cy="89" r="${big ? 6 : 4}" fill="#fff"/><circle cx="${x - 5}" cy="102" r="${big ? 3 : 2}" fill="#fff"/></g>`;
const shop = document.createElement('div');
shop.id = 'cozy';
shop.innerHTML = `<svg class="miso" viewBox="100 6 190 210">
<defs><radialGradient id="mFur" cx=".4" cy=".3" r=".8"><stop offset="0" style="stop-color:var(--fur)"/><stop offset="1" style="stop-color:var(--shade)"/></radialGradient></defs>
<g class="m-cat" tabindex="0" role="button" aria-label="Play with Miso">
<g class="m-tail">${line('M222 192q62 4 46-62', 18, 'var(--shade)')}</g>
<path d="M126 204q-8-86 54-86t54 86Z" fill="url(#mFur)"/><ellipse cx="180" cy="176" rx="31" ry="30" fill="var(--belly)"/>
<g data-skin="Calico"><path d="M131 170q22-14 28 12q-8 22-30 16Z" fill="#d98a3a"/><path d="M214 140q20 10 19 36q-20 2-27-16Z" fill="#3d3450"/></g>
<ellipse cx="155" cy="202" rx="19" ry="10" fill="var(--belly)"/><ellipse data-p="rest" cx="205" cy="202" rx="19" ry="10" fill="var(--belly)"/>
<g data-p="wave"><g class="m-wave">${line('M220 166q26-6 32-38', 18, 'var(--shade)')}<circle cx="253" cy="125" r="12" fill="var(--belly)"/></g></g>
${line('M139 141q41 19 82 0', 9, '#36d9c5')}<circle cx="180" cy="154" r="8" fill="#ffd84d"/>
<g class="m-head">
<path class="m-ear" d="M126 76L124 20q28 8 42 30Z" fill="var(--shade)"/><path class="m-ear" d="M234 76l2-56q-28 8-42 30Z" fill="var(--shade)"/>
<path d="M133 57l-1-25 21 17ZM227 57l1-25-21 17Z" fill="#ff9fb4"/>
<ellipse cx="180" cy="96" rx="66" ry="54" fill="url(#mFur)"/>
<g data-skin="Calico"><path d="M119 76q14-32 48-34q6 30-20 40Z" fill="#d98a3a"/><path d="M210 48q30 12 35 40q-26 6-36-14Z" fill="#3d3450"/></g>
${line('M180 45v17M165 47l3 13M195 47l-3 13', 5, 'var(--stripe)')}
<ellipse cx="180" cy="121" rx="31" ry="21" fill="var(--belly)"/>
<g data-p="open"><g class="m-eyes">${eye(154)}${eye(206)}</g></g>
<g data-p="beg"><g class="m-eyes">${eye(153, true)}${eye(207, true)}</g><path class="m-float" d="M133 110q9 13 0 17q-9-4 0-17Z" fill="#8fd8ff"/></g>
<g data-p="shut">${line('M142 96q12 10 24 0M194 96q12 10 24 0')}</g>
<g data-p="joy">${line('M142 100q12-18 24 0M194 100q12-18 24 0', 5)}</g>
<g data-p="brow">${line('M140 74l24-8M220 74l-24-8')}</g>
<ellipse cx="133" cy="114" rx="11" ry="7" fill="#ff7f9c" opacity=".6"/><ellipse cx="227" cy="114" rx="11" ry="7" fill="#ff7f9c" opacity=".6"/>
<path d="M174 110h12l-6 7Z" fill="#c4486a"/>
<g data-p="smile">${line('M168 120q6 9 12 0q6 9 12 0', 3, '#2b1a3f')}</g>
<path data-p="talk" d="M168 120h24q-2 19-12 19t-12-19Z" fill="#8c2f4f"/>
<g data-p="flat">${line('M170 128q10-8 20 0', 3, '#2b1a3f')}</g>
${line('M122 112l-26-5M122 121l-25 5M238 112l26-5M238 121l25 5', 2.5, 'var(--belly)')}
<g data-acc="Glasses" fill="none" stroke="#ff5d8f" stroke-width="5"><circle cx="153" cy="95" r="22"/><circle cx="207" cy="95" r="22"/><path d="M175 93h10"/></g>
<g data-acc="Cap"><path d="M136 58q6-42 46-40t42 40Z" fill="#6d5ae6"/><path d="M200 52q40-4 52 12q-30 4-52-4Z" fill="#4c3bc4"/></g>
<g data-acc="Party"><path d="M158 48L182-2l22 50Z" fill="#ff5d8f"/>${line('M167 30l28 6', 6, '#ffd84d')}<circle cx="182" cy="-2" r="8" fill="#ffd84d"/></g>
<g data-acc="Crown"><path d="M148 52l-4-36 22 18 14-28 14 28 22-18-4 36Z" fill="#ffd84d"/><circle cx="180" cy="40" r="5" fill="#ff5d8f"/></g>
</g>
<g data-acc="Bow"><path d="M180 152l-28-15v30ZM180 152l28-15v30Z" fill="#ff5d8f"/><circle cx="180" cy="152" r="7" fill="#c92f66"/></g>
<g data-p="laptop"><circle class="m-type" cx="135" cy="198" r="10" fill="var(--belly)"/><circle class="m-type" style="animation-delay:.15s" cx="225" cy="198" r="10" fill="var(--belly)"/><path d="M142 165h76l6 40h-88Z" fill="#c9cfee"/><circle cx="180" cy="185" r="7" fill="#8957f5"/></g>
<g data-p="mug"><path d="M162 166h34v20a17 17 0 01-34 0Z" fill="#36d9c5"/>${line('M196 172q14 2 0 16', 5, '#36d9c5')}<g class="m-float">${line('M172 158q-7-9 0-17M186 158q-7-9 0-17', 3, '#fff')}</g></g>
</g>
<g font-weight="800"><g data-p="z"><text class="m-float" x="244" y="50" font-size="26" fill="#8fd8ff">z z</text></g>
<g data-p="bang"><text class="m-float" x="256" y="56" font-size="46" fill="#ffb020">!</text></g></g>
</svg>
<div id="mBubble" aria-live="polite"><p id="mText"></p><button id="mAct" type="button" hidden></button></div>
<button type="button" class="m-dress" aria-label="Dress up Miso">🎨</button><div id="mWardrobe" hidden></div>`;
document.querySelector('main').prepend(shop);

const MOODS = {
  sleep: 'shut smile rest z', idle: 'open smile rest', eager: 'open talk wave bang', beg: 'beg flat brow rest bang',
  work: 'open smile rest laptop', tea: 'joy smile rest mug', worry: 'open brow flat rest', party: 'joy talk wave', love: 'joy smile rest', yawn: 'shut talk rest'
};
let data = null, reaction = null, was = null, shown = '', taps = 0, lastTap = 0;

function burst(symbols, n) {
  if (still) return;
  for (let i = 0; i < n; i++) {
    const bit = document.createElement('span');
    bit.className = 'm-bit';
    bit.textContent = pickOne(symbols);
    bit.style.cssText = `left:45px;top:50px;--dx:${Math.random() * 180 - 70}px;--dy:${-Math.random() * 110 - 10}px;--r:${Math.random() * 360 - 180}deg`;
    shop.append(bit);
    setTimeout(() => bit.remove(), 1000);
  }
}
function act(name, ms = 1600) {
  shop.dataset.act = '';
  void shop.offsetWidth;
  shop.dataset.act = name;
  clearTimeout(act.timer);
  act.timer = setTimeout(() => shop.dataset.act = '', ms);
}
function react(mood, text, motion, symbols) {
  reaction = { mood, text, until: Date.now() + 3500 };
  act(motion);
  if (symbols) burst(symbols, 12);
  draw();
}

function decide() {
  const rotate = a => a[Math.floor(Date.now() / 14000) % a.length];
  if (!data) return ['idle', 'Hi! I’m Miso.'];
  const { open, openBreak, shifts, recent } = data, today = dayOf(Date.now()), now = nowMins();
  const shift = shifts.find(s => s.shift_date === today);
  if (openBreak) {
    const left = Math.ceil((Number(localStorage.getItem('break-' + openBreak.start_at)) || 30) - (Date.now() - new Date(openBreak.start_at)) / 60000);
    return left > 0 ? ['tea', `Tea time! ${left} min left. Paws up.`] : ['eager', 'Break’s over! I saved your spot.', 'End break', 'breakBtn'];
  }
  if (open) {
    const record = recent.find(r => r.id === open.id);
    if (shift && dayOf(open.clock_in) === today && shift.end_time > shift.start_time && now >= mins(shift.end_time))
      return ['eager', `It’s past ${nice(shift.end_time)}. Go home, you legend!`, 'Clock out', 'clockBtn'];
    if (Date.now() - new Date(open.clock_in) > 5 * 36e5 && record && !record.break_hours)
      return ['worry', 'Five hours, no break? My whiskers are worried.', 'Start break', 'breakBtn'];
    return ['work', rotate(['Typing very important cat things.', 'You work, I supervise. Great system.', 'Sip some water. Boss’s orders. I’m the boss.', 'I sent 40 emails. All say “meow”.'])];
  }
  const done = recent.some(r => r.clock_out && dayOf(r.clock_in) === today);
  if (shift && !done && now < mins(shift.end_time)) {
    const late = now - mins(shift.start_time);
    if (late >= 15) return ['beg', `It’s been ${late} minutes… did you forget me? Pretty please?`, 'Clock in', 'clockBtn'];
    if (late >= 0) return ['eager', 'Shift time! That button isn’t going to press itself.', 'Clock in', 'clockBtn'];
    if (late >= -15) return ['eager', `${-late} minutes to go. Stretch with me!`, 'Clock in', 'clockBtn'];
    return ['idle', `See you at ${nice(shift.start_time)}. I’ll warm the chair.`];
  }
  if (done) return ['sleep', 'Shift done. Go live your life. I’m napping.'];
  return ['idle', rotate(['No shift today. Wanna dress me up? 🎨', 'Tap me. I dare you.', 'I knocked a pen off the desk. No regrets.'])];
}

function draw() {
  const live = reaction && Date.now() < reaction.until;
  const [mood, text, label, target] = live ? [reaction.mood, reaction.text] : decide();
  const key = mood + text + (label || '');
  if (key === shown) return;
  shown = key;
  const parts = MOODS[mood].split(' ');
  shop.querySelectorAll('[data-p]').forEach(el => el.style.display = parts.includes(el.dataset.p) ? '' : 'none');
  $id('mText').innerHTML = '';
  text.split(' ').forEach((word, i) => {
    const span = document.createElement('span');
    span.textContent = word;
    span.style.animationDelay = i * 55 + 'ms';
    $id('mText').append(span, ' ');
  });
  $id('mAct').hidden = !label;
  $id('mAct').textContent = label || '';
  $id('mAct').onclick = () => $id(target).click();
}

// Wardrobe
const wardrobe = shop.querySelector('#mWardrobe');
function dress() {
  ['--fur', '--shade', '--belly', '--stripe', '--line'].forEach((v, i) => shop.style.setProperty(v, (SKINS[look.skin] || SKINS.Ginger)[i]));
  shop.querySelectorAll('[data-skin]').forEach(el => el.style.display = el.dataset.skin === look.skin ? '' : 'none');
  shop.querySelectorAll('[data-acc]').forEach(el => el.style.display = el.dataset.acc === look.acc ? '' : 'none');
  wardrobe.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', look[b.dataset.k] === b.dataset.v));
}
const option = (label, text, onclick) => {
  const b = document.createElement('button');
  b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.textContent = text; b.onclick = onclick;
  wardrobe.append(b);
  return b;
};
const wear = (kind, value) => () => {
  look[kind] = value;
  try { localStorage.setItem('miso-look', JSON.stringify(look)); } catch (e) {}
  dress();
  react('party', pickOne(['Ooh, fancy!', 'Do I look employable?', 'This is SO me.']), 'flip', ['✨']);
};
Object.entries(SKINS).forEach(([name, c]) => {
  const b = option(name, '', wear('skin', name));
  b.dataset.k = 'skin'; b.dataset.v = name;
  b.style.background = name === 'Calico' ? 'conic-gradient(#fffaf2 50%,#d98a3a 0 75%,#3d3450 0)' : `linear-gradient(135deg,${c[0]},${c[1]})`;
});
Object.entries(ACCESSORIES).forEach(([name, icon]) => { const b = option(name, icon, wear('acc', name)); b.dataset.k = 'acc'; b.dataset.v = name; });
option('Give a treat', '🐟', () => react('love', pickOne(['FISH! You’re my favourite human.', 'Nom nom. Worth every second.']), 'wiggle', ['🐟', '💖']));
shop.querySelector('.m-dress').onclick = () => wardrobe.hidden = !wardrobe.hidden;

// Taps: pet, then double tap for a flip
const cat = shop.querySelector('.m-cat');
const pet = () => {
  const quick = Date.now() - lastTap < 400;
  lastTap = Date.now();
  if (quick) return react('party', 'Ta-da! Did you see that?!', 'flip', ['⭐', '✨']);
  const lines = ['Purrrr.', 'Hehe, that tickles!', 'Right behind the ears, please.', 'Boop received.', 'Excuse me, I’m on the clock. Continue.'];
  react('love', lines[taps++ % lines.length], 'squish', ['💖', '🐾']);
};
cat.addEventListener('click', pet);
cat.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pet(); } });

// Eyes and head lean towards your finger
const look_ = e => {
  const box = cat.getBoundingClientRect();
  if (!box.width || still) return;
  const x = e.clientX - (box.left + box.width / 2), y = e.clientY - (box.top + box.height * .4), d = Math.hypot(x, y) || 1;
  shop.querySelectorAll('.m-pupil').forEach(p => p.style.transform = `translate(${x / d * 5}px,${y / d * 5}px)`);
  shop.querySelector('.m-head').style.transform = `rotate(${x / d * 7}deg)`;
};
addEventListener('pointermove', look_);
addEventListener('pointerdown', look_);

// Little things Miso does when left alone
setInterval(() => {
  if (still || !shop.offsetParent || (reaction && Date.now() < reaction.until)) return;
  const mood = decide()[0];
  if (mood === 'sleep') return;
  const next = pickOne(['hop', 'stretch', 'wiggle', 'tilt', 'yawn']);
  if (next === 'yawn') { reaction = { mood: 'yawn', text: '*yaaawn*', until: Date.now() + 1500 }; return draw(); }
  if (next === 'tilt') return void (shop.querySelector('.m-head').style.transform = `rotate(${pickOne([-14, 14])}deg)`);
  act(next);
}, 7000);

async function load() {
  if (!$id('employee') || $id('employee').classList.contains('hidden')) return;
  try { data = await api('/api/clock/status'); } catch (e) { return; }
  const state = data.openBreak ? 'break' : data.open ? 'work' : 'off';
  if (was === 'off' && state === 'work') react('party', 'YES! You showed up! Best day ever.', 'flip', ['🎉', '✨', '⭐']);
  else if (was && was !== 'off' && state === 'off') react('party', 'You did it! High paw! 🐾', 'hop', ['🎉', '💖']);
  was = state;
  draw();
}
const observer = new MutationObserver(load);
['employee', 'clockBtn', 'breakBtn'].forEach(id => $id(id) && observer.observe($id(id), { attributes: true, childList: true }));
dress();
draw();
load();
setInterval(load, 30000);
setInterval(draw, 1000);
})();
