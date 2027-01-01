// ─────────────────────────────────────────────────────────────────
//  DOM / HUD layer: cached text updates, toasts, banners, effects.
// ─────────────────────────────────────────────────────────────────
export const $ = (id) => document.getElementById(id);

const cache = new Map();
function setText(id, value) {
  const key = id + ':t';
  if (cache.get(key) === value) return;
  cache.set(key, value);
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}
function setStyle(id, prop, value) {
  const key = id + ':' + prop;
  if (cache.get(key) === value) return;
  cache.set(key, value);
  const el = document.getElementById(id);
  if (el) el.style[prop] = value;
}
function setClass(id, cls, on) {
  const key = id + ':' + cls;
  const v = !!on;
  if (cache.get(key) === v) return;
  cache.set(key, v);
  const el = document.getElementById(id);
  if (el) el.classList.toggle(cls, v);
}

// ── one-time DOM setup ──────────────────────────────────────────
export function initUI() {
  const w = $('wanted');
  if (w && !w.children.length) for (let i = 0; i < 5; i++) { const s = document.createElement('span'); s.textContent = '★'; w.appendChild(s); }
  const rc = $('radioChip');
  if (rc) { rc.style.pointerEvents = 'auto'; rc.style.cursor = 'pointer'; }
}

// ── toasts ──────────────────────────────────────────────────────
const TOAST_ICONS = { gold: '★', pink: '🦩', mint: '✓', red: '!' };
export function toast(text, type = '', ms = 2800) {
  const box = $('toasts');
  if (!box) return;
  while (box.children.length >= 4) box.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'toast' + (type ? ' ' + type : '');
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 380); }, ms);
}

// ── big centre banner ───────────────────────────────────────────
let bannerTimer = null;
export function showBanner(kicker, title, sub, { failed = false, duration = 3200 } = {}) {
  const b = $('banner');
  if (!b) return;
  if (bannerTimer) clearTimeout(bannerTimer);
  $('bannerKicker').textContent = kicker;
  $('bannerTitle').textContent = title;
  $('bannerSub').textContent = sub || '';
  $('bannerSub').style.display = sub ? '' : 'none';
  b.classList.toggle('failed', !!failed);
  b.classList.add('show');
  bannerTimer = setTimeout(() => { b.classList.remove('show'); bannerTimer = null; }, duration);
}
export function hideBanner() {
  const b = $('banner');
  if (b) b.classList.remove('show');
  if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
}

let radioToastTimer = null;
export function showRadioToast(text) {
  const el = $('radioToast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  if (radioToastTimer) clearTimeout(radioToastTimer);
  radioToastTimer = setTimeout(() => el.classList.remove('show'), 1900);
}

// ── transient effects ───────────────────────────────────────────
let damageTimer = null;
export function flashDamage(strength = 1) {
  const el = $('fx-damage');
  if (!el) return;
  el.style.transition = 'opacity .05s';
  el.style.opacity = String(Math.min(0.95, 0.45 + strength * 0.35));
  if (damageTimer) clearTimeout(damageTimer);
  damageTimer = setTimeout(() => {
    el.style.transition = 'opacity .5s';
    el.style.opacity = '0';
  }, 110);
}

export function pulseCard() {
  const c = $('missionCard');
  if (!c) return;
  c.classList.remove('pulse');
  void c.offsetWidth;
  c.classList.add('pulse');
}
let cashBumpTimer = null;
export function bumpCash() {
  const el = document.querySelector('.cash-row');
  if (!el) return;
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  if (cashBumpTimer) clearTimeout(cashBumpTimer);
  cashBumpTimer = setTimeout(() => el.classList.remove('bump'), 480);
}

// ── per-frame HUD snapshot ──────────────────────────────────────
export function renderHUD(d) {
  setText('locationName', d.location);
  setText('locationTime', d.clock);
  setStyle('healthFill', 'width', Math.max(0, Math.min(100, d.health)) + '%');
  setStyle('armorFill', 'width', Math.max(0, Math.min(100, d.armor)) + '%');
  setClass('heatWrap', 'hidden', !d.showHeat);
  setStyle('heatFill', 'width', Math.round(Math.max(0, Math.min(1, d.heat)) * 100) + '%');
  setText('heatText', d.heatText || '');
  setClass('heatWrap', 'ready', !!d.heatReady);
  setClass('wanted', 'flash', !!d.wantedFlash);
  if (d.wanted !== undefined) {
    if (cache.get('wanted:current') !== d.wanted) {
      cache.set('wanted:current', d.wanted);
      const stars = $('wanted').children;
      for (let i = 0; i < stars.length; i++) stars[i].classList.toggle('on', i < d.wanted);
    }
  }
  setText('cashValue', d.cash);
  setText('flamingoCount', d.flamingos);
  // mission card
  setText('missionNum', d.missionNum);
  setText('missionTag', d.missionTag);
  setText('missionTitle', d.title);
  setText('missionObjective', d.objective);
  setText('missionReward', d.reward);
  setText('missionExtra', d.extra || '');
  setClass('missionTimerWrap', 'hidden', !d.timerShow);
  if (d.timerShow) {
    setStyle('missionTimerFill', 'width', Math.max(0, Math.min(100, d.timerPct)) + '%');
    setClass('missionTimerWrap', 'low', !!d.timerLow);
  }
  // speedo
  setText('speedValue', String(d.speed));
  setText('gearValue', d.gear);
  setText('driveMode', d.driveMode);
  setStyle('rpmRing', '--rpm', String(Math.round(d.rpm)));
  setStyle('nitroFill', 'width', Math.round(Math.max(0, Math.min(100, d.nitro))) + '%');
  setClass('nitro', 'boosting', !!d.boosting);
  // prompt
  setClass('prompt', 'hidden', !d.prompt);
  if (d.prompt) { setText('promptText', d.prompt.text); setText('promptKbd', d.prompt.key); setStyle('promptKbd', 'display', d.prompt.showKey ? '' : 'none'); }
  // radio
  setText('radioStation', d.radio.name + ' · ' + d.radio.freq);
  setText('radioTrack', d.radio.track);
  setClass('radioChip', 'muted', !!d.muted);
  // touch buttons
  if (d.touch) {
    setText('tbtnActionLabel', d.actionLabel);
    setText('tbtnActionSub', d.actionSub);
    setClass('tbtnAction', 'ready', !!d.actionReady);
    setText('tbtnGasLabel', d.gasLabel || 'GAS');
    setText('tbtnGasSub', d.gasSub || '▴');
    setText('tbtnAltSub', d.altSub || 'DRIFT');
    setText('tbtnAltLabel', d.altLabel || '↯');
  }
}
