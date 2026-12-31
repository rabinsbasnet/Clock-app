(() => {
const $id = id => document.getElementById(id);
const zone = { timeZone: 'Australia/Sydney' };
const dayOf = d => new Date(d).toLocaleDateString('en-CA', zone);
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const nowMins = () => mins(new Date().toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' }));
const nice = t => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); };

document.head.insertAdjacentHTML('beforeend', `<style>
#cozy svg{width:100%;height:auto;max-height:300px;background:#1b1f47}
#cozy .m-cat{cursor:pointer;outline:none;transform-box:fill-box;transform-origin:50% 100%;animation:mBreathe 3.4s ease-in-out infinite}
#cozy.jump .m-cat{animation:mJump .7s ease 2}
#cozy.squish .m-cat{animation:mSquish .45s ease}
.m-tail{transform-box:fill-box;transform-origin:0 100%;animation:mTail 2.6s ease-in-out infinite}
.m-ear{transform-box:fill-box;transform-origin:50% 100%;animation:mEar 5s infinite}
.m-eyes{transform-box:fill-box;transform-origin:center;animation:mBlink 4.2s infinite}
.m-wave{transform-box:fill-box;transform-origin:20% 100%;animation:mWave .6s ease-in-out infinite alternate}
.m-type{animation:mType .35s ease-in-out infinite alternate}
.m-float{animation:mFloat 2.2s ease-in-out infinite}
#mBubble{position:relative;margin:0 14px 14px;padding:14px 16px;border-radius:20px;background:#fff;color:#241b45;text-align:center;font-weight:800}
#mBubble:before{content:'';position:absolute;top:-8px;left:50%;margin-left:-8px;border:8px solid transparent;border-top:0;border-bottom-color:#fff}
#mText{margin:0}#mAct{margin-top:10px;padding:10px 22px}
@keyframes mBreathe{50%{transform:scale(1.015,.985)}}
@keyframes mJump{40%{transform:translateY(-24px) scale(.97,1.05)}70%{transform:scale(1.07,.93)}}
@keyframes mSquish{40%{transform:scale(1.12,.86)}70%{transform:scale(.95,1.05)}}
@keyframes mTail{50%{transform:rotate(14deg)}}
@keyframes mEar{92%{transform:none}95%{transform:rotate(-9deg)}}
@keyframes mBlink{94%{transform:none}96%{transform:scaleY(.08)}}
@keyframes mWave{to{transform:rotate(24deg)}}
@keyframes mType{to{transform:translateY(-6px)}}
@keyframes mFloat{50%{transform:translateY(-7px)}}
</style>`);

const eye = x => `<ellipse cx="${x}" cy="94" rx="14" ry="16" fill="#fff"/><g class="m-pupil"><ellipse cx="${x}" cy="96" rx="9" ry="11" fill="#2b1a3f"/><circle cx="${x + 3}" cy="91" r="4" fill="#fff"/><circle cx="${x - 4}" cy="101" r="2" fill="#fff"/></g>`;
const shop = document.createElement('div');
shop.id = 'cozy';
shop.innerHTML = `<svg viewBox="0 0 360 230">
<defs><radialGradient id="mFur" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#ffcb8a"/><stop offset="1" stop-color="#f08a3e"/></radialGradient>
<radialGradient id="mGlow"><stop offset="0" stop-color="#ffd980" stop-opacity=".55"/><stop offset="1" stop-color="#ffd980" stop-opacity="0"/></radialGradient></defs>
<rect class="m-sky" x="22" y="28" width="82" height="104" rx="41"/><circle class="m-orb" cx="78" cy="58" r="11"/>
<path d="M63 28V132M22 86H104" stroke="#4a5488" stroke-width="4"/>
<circle class="m-glow" cx="312" cy="80" r="90" fill="url(#mGlow)"/>
<path d="M312 -40V42" stroke="#8a91ab" stroke-width="3"/><path d="M292 62q20-40 40 0Z" fill="#8957f5"/>
<rect x="-600" y="196" width="1560" height="90" fill="#3a2f63"/>
<ellipse cx="180" cy="206" rx="86" ry="10" fill="#000" opacity=".25"/>
<g class="m-cat" tabindex="0" role="button" aria-label="Pet Miso">
<path class="m-tail" d="M222 192q62 4 46-62" fill="none" stroke="#f08a3e" stroke-width="17" stroke-linecap="round"/>
<path d="M126 204q-8-86 54-86t54 86Z" fill="url(#mFur)"/><ellipse cx="180" cy="176" rx="31" ry="30" fill="#fff0da"/>
<ellipse cx="155" cy="202" rx="19" ry="10" fill="#ffd9a8"/><ellipse data-p="rest" cx="205" cy="202" rx="19" ry="10" fill="#ffd9a8"/>
<g data-p="wave"><g class="m-wave"><path d="M220 166q26-6 32-38" fill="none" stroke="#f79a4d" stroke-width="18" stroke-linecap="round"/><circle cx="253" cy="125" r="12" fill="#ffd9a8"/></g></g>
<path class="m-ear" d="M126 76L124 20q28 8 42 30Z" fill="#f79a4d"/><path class="m-ear" d="M234 76l2-56q-28 8-42 30Z" fill="#f79a4d"/>
<path d="M133 57l-1-25 21 17ZM227 57l1-25-21 17Z" fill="#ff9fb4"/>
<ellipse cx="180" cy="96" rx="66" ry="54" fill="url(#mFur)"/>
<path d="M180 45v17M165 47l3 13M195 47l-3 13" stroke="#d96f2a" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="180" cy="120" rx="30" ry="20" fill="#fff0da"/>
<g data-p="open"><g class="m-eyes">${eye(154)}${eye(206)}</g></g>
<path data-p="shut" d="M142 96q12 10 24 0M194 96q12 10 24 0" fill="none" stroke="#2b1a3f" stroke-width="4" stroke-linecap="round"/>
<path data-p="joy" d="M142 100q12-18 24 0M194 100q12-18 24 0" fill="none" stroke="#2b1a3f" stroke-width="5" stroke-linecap="round"/>
<path data-p="brow" d="M142 76l22-7M218 76l-22-7" stroke="#2b1a3f" stroke-width="4" stroke-linecap="round"/>
<ellipse cx="135" cy="114" rx="10" ry="6" fill="#ff7f9c" opacity=".6"/><ellipse cx="225" cy="114" rx="10" ry="6" fill="#ff7f9c" opacity=".6"/>
<path d="M174 110h12l-6 7Z" fill="#c4486a"/>
<path data-p="smile" d="M168 120q6 9 12 0q6 9 12 0" fill="none" stroke="#2b1a3f" stroke-width="3" stroke-linecap="round"/>
<path data-p="talk" d="M168 120h24q-2 18-12 18t-12-18Z" fill="#8c2f4f"/>
<path data-p="flat" d="M170 128q10-7 20 0" fill="none" stroke="#2b1a3f" stroke-width="3" stroke-linecap="round"/>
<path d="M122 112l-26-5M122 121l-25 5M238 112l26-5M238 121l25 5" stroke="#fff0da" stroke-width="2.5" stroke-linecap="round"/>
<path d="M139 141q41 19 82 0" fill="none" stroke="#36d9c5" stroke-width="9" stroke-linecap="round"/><circle cx="180" cy="154" r="8" fill="#ffd84d"/>
<g data-p="laptop"><circle class="m-type" cx="135" cy="198" r="10" fill="#ffd9a8"/><circle class="m-type" style="animation-delay:.17s" cx="225" cy="198" r="10" fill="#ffd9a8"/><path d="M142 164h76l6 40h-88Z" fill="#c9cfee"/><circle cx="180" cy="184" r="7" fill="#8957f5"/></g>
<g data-p="mug"><path d="M162 166h34v20a17 17 0 01-34 0Z" fill="#36d9c5"/><path d="M196 172q14 2 0 16" fill="none" stroke="#36d9c5" stroke-width="5"/><path class="m-float" d="M172 158q-7-9 0-17M186 158q-7-9 0-17" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>
</g>
<g fill="#fff" font-weight="800"><g data-p="z"><text class="m-float" x="248" y="62" font-size="24">z z</text></g>
<g data-p="bang"><text class="m-float" x="252" y="58" font-size="46" fill="#ffd84d">!</text></g>
<g data-p="drop"><path class="m-float" d="M250 56q14 20 0 25q-14-5 0-25Z" fill="#8fd8ff"/></g>
<g data-p="love" fill="#ff7f9c" font-size="28"><text class="m-float" x="105" y="52">♥</text><text class="m-float" style="animation-delay:.5s" x="248" y="70">♥</text></g></g>
</svg><div id="mBubble" aria-live="polite"><p id="mText"></p><button id="mAct" type="button" hidden></button></div>`;
document.querySelector('main').prepend(shop);

const MOODS = {
  sleep: 'shut smile rest z', idle: 'open smile rest', eager: 'open talk wave bang', work: 'open smile rest laptop',
  tea: 'joy smile rest mug', worry: 'open brow flat rest drop', party: 'joy talk wave love', love: 'joy smile rest love'
};
let data = null, reaction = null, was = null, pets = 0;

function react(mood, text, motion) {
  reaction = { mood, text, until: Date.now() + 3500 };
  shop.classList.remove('jump', 'squish'); void shop.offsetWidth; shop.classList.add(motion);
  draw();
}

function decide() {
  const h = Math.floor(nowMins() / 60), pick = a => a[Math.floor(Date.now() / 12000) % a.length];
  if (!data) return ['idle', 'Hi! I’m Miso.'];
  const { open, openBreak, shifts, recent } = data, today = dayOf(Date.now()), now = nowMins();
  const shift = shifts.find(s => s.shift_date === today);
  if (openBreak) {
    const left = Math.ceil((Number(localStorage.getItem('break-' + openBreak.start_at)) || 30) - (Date.now() - new Date(openBreak.start_at)) / 60000);
    return left > 0 ? ['tea', `Tea time. ${left} min left, so put your feet up.`] : ['eager', 'Psst! Break’s over. Shall we?', 'End break', 'breakBtn'];
  }
  if (open) {
    const record = recent.find(r => r.id === open.id);
    if (shift && dayOf(open.clock_in) === today && mins(shift.end_time) > mins(shift.start_time) && now >= mins(shift.end_time))
      return ['eager', `Your shift ended at ${nice(shift.end_time)}. Home time!`, 'Clock out', 'clockBtn'];
    if (Date.now() - new Date(open.clock_in) > 5 * 36e5 && record && !record.break_hours)
      return ['worry', 'Five hours and no break? Please take one.', 'Start break', 'breakBtn'];
    return ['work', pick(['Tap tap tap. Look at us go.', 'You’re doing fine. I’m supervising.', 'Water check! Had a sip lately?', 'I typed “meow” 40 times. Very productive.'])];
  }
  const done = recent.some(r => r.clock_out && dayOf(r.clock_in) === today);
  if (shift && !done && now < mins(shift.end_time)) {
    const wait = mins(shift.start_time) - now;
    if (wait <= 0) return ['eager', `Your shift started at ${nice(shift.start_time)}. Clock in before I knock something over!`, 'Clock in', 'clockBtn'];
    if (wait <= 15) return ['eager', `${wait} min to your shift. Stretch with me!`, 'Clock in', 'clockBtn'];
    return ['idle', `See you at ${nice(shift.start_time)}. I’ll keep the seat warm.`];
  }
  if (done) return ['sleep', 'All done for today. Go enjoy your life. I’m napping.'];
  if (h >= 21 || h < 6) return ['sleep', 'It’s late. Shouldn’t we both be asleep?'];
  return ['idle', pick(['No shift on the books. Tap me, I’m bored.', 'My bell is extra shiny today. Just saying.', 'Ready when you are!'])];
}

let shown = '';
function draw() {
  const live = reaction && Date.now() < reaction.until;
  if (!live) shop.classList.remove('jump', 'squish');
  const [mood, text, label, target] = live ? [reaction.mood, reaction.text] : decide();
  const key = mood + text + (label || '');
  if (key !== shown) {
    shown = key;
    const parts = MOODS[mood].split(' ');
    shop.querySelectorAll('[data-p]').forEach(el => el.style.display = parts.includes(el.dataset.p) ? '' : 'none');
    $id('mText').textContent = text;
    $id('mAct').hidden = !label;
    $id('mAct').textContent = label || '';
    $id('mAct').onclick = () => $id(target).click();
  }
  const h = Math.floor(nowMins() / 60);
  const [sky, orb] = h >= 5 && h < 8 ? ['#ffb89a', '#fff1b8'] : h >= 8 && h < 17 ? ['#9fd8ff', '#ffe36e'] : h >= 17 && h < 20 ? ['#c88ae8', '#ffb25e'] : ['#0c1030', '#e8ecff'];
  shop.querySelector('.m-sky').setAttribute('fill', sky);
  shop.querySelector('.m-orb').setAttribute('fill', orb);
  shop.querySelector('.m-glow').style.opacity = data && data.open ? 1 : .15;
}

async function load() {
  if (!$id('employee') || $id('employee').classList.contains('hidden')) return;
  try { data = await api('/api/clock/status'); } catch (e) { return; }
  const state = data.openBreak ? 'break' : data.open ? 'work' : 'off';
  if (was === 'off' && state === 'work') react('party', 'Yes! Lights on. Let’s have a good one.', 'jump');
  else if (was && was !== 'off' && state === 'off') react('party', 'You did it! Off you go, superstar.', 'jump');
  was = state;
  draw();
}

const cat = shop.querySelector('.m-cat');
const pet = () => {
  pets++;
  const lines = ['Purrrr.', 'Hehe, that tickles!', 'Right behind the ears, please.', 'Boop received.', 'I’m a professional. Mostly.'];
  react('love', pets % 7 === 0 ? 'Okay, okay! I’m all yours.' : lines[pets % lines.length], 'squish');
};
cat.addEventListener('click', pet);
cat.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pet(); } });

// Miso's eyes follow your finger
const look = e => {
  const box = cat.getBoundingClientRect();
  if (!box.width) return;
  const x = e.clientX - (box.left + box.width / 2), y = e.clientY - (box.top + box.height * .4), d = Math.hypot(x, y) || 1;
  shop.querySelectorAll('.m-pupil').forEach(p => p.style.transform = `translate(${x / d * 4}px,${y / d * 4}px)`);
};
document.addEventListener('pointermove', look);
document.addEventListener('pointerdown', look);

const watch = new MutationObserver(load);
['employee', 'clockBtn', 'breakBtn'].forEach(id => $id(id) && watch.observe($id(id), { attributes: true, childList: true }));
load();
setInterval(load, 30000);
setInterval(draw, 1000);
})();
