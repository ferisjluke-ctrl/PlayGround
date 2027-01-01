// ═════════════════════════════════════════════════════════════════
//  GTA VI — VICE CITY AFTER DARK  (fan-made 3D concept)
//  Main game loop: world boot, driving, on-foot action, traffic,
//  Vice PD, missions, collectibles, camera, HUD & audio wiring.
// ═════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import {
  WORLD, SUN_DIR, M2_CHECKPOINTS, M2_FINISH, STUNTS, LANDMARKS, RADIO_STATIONS,
} from './constants.js';
import {
  clamp, lerp, damp, dampAngle, angleDelta, formatMoney,
  shadowTexture, glowSprite,
} from './utils.js';
import { buildWorld } from './world.js';
import { buildCollectibles } from './props.js';
import { buildVehicle, TRAFFIC_COLORS } from './vehicles.js';
import { GameAudio } from './audio.js';
import { drawMinimap, drawBigMap } from './map.js';
import * as UI from './ui.js';

const $ = UI.$;
const TAU = Math.PI * 2;
const pad2 = (n) => String(n).padStart(2, '0');

const CROSS_NAMES = {
  140: 'SUNSET BLVD', 84: 'CORAL WAY', 28: 'VICE BLVD',
  '-28': 'FLAMINGO LN', '-84': 'PIER EXIT', '-140': 'PIER DISTRICT',
};
const RACE_TIME = 58;          // seconds allowed for mission 2 (HEATWAVE)
const CAR_LIMIT = { minX: -73.6, maxX: 22.4, minZ: -168.8, maxZ: 168.8 };
const FOOT_LIMIT = { minX: -73.8, maxX: 25.1, minZ: -169.2, maxZ: 169.2 };

// ─────────────────────────────────────────────────────────────────
//  RUNTIME SINGLETONS
// ─────────────────────────────────────────────────────────────────
let renderer, scene, camera, world, audio;
let heroCar, player, navGroup, navSprite, navRing, navBeam, muzzle;
let flamgos = [], traffic = [], cops = [];
let minimapCanvas, bigMapCanvas, miniTick = 0, bigMapTick = 0;
let navTargetKey = '', navShown = false;

let state = 'boot';            // boot | start | playing | paused | map | help
let overlayReturn = 'start';   // where the map/help overlay returns to
let mode = 'foot';             // foot | car
let touchUI = false;
let time = 0, rt = 0, clockMin = 19 * 60 + 42, lastFrame = 0;
let cash = 1250, health = 100, armor = 100, invulnT = 0, hurtT = 0;
let wanted = 0, heat = 0, evadeT = 0, spawnCopT = 0, wantedFlashT = 0;
let collectedCount = 0, bonusGiven = false;
let camShake = 0, muzzleT = 0, fireCd = 0, shootHeatCd = 0, sharpCd = 0, airFlash = 0;

const cam = {
  yaw: Math.PI, pitch: 0.24, mode: 0, zoom: 0, dragging: false, moved: 0,
  pos: new THREE.Vector3(), look: new THREE.Vector3(), ready: false,
};
const keys = new Set();
const touch = { joyX: 0, joyY: 0, gas: false, brake: false, nitro: false, alt: false, joyId: -1 };
const mission = { idx: 0, step: 'wait', checkpoint: 0, timeLeft: 0, timerOn: false, delay: 0 };

const MISSION_DEFS = [
  { tag: 'STORY', title: 'NEON RUN', reward: 2500 },
  { tag: 'RACE', title: 'HEATWAVE', reward: 5000 },
  { tag: 'HEAT', title: 'FULL HEAT', reward: 10000 },
];

// ─────────────────────────────────────────────────────────────────
//  BOOT — renderer, lights, world, entities
// ─────────────────────────────────────────────────────────────────
function setupRenderer() {
  const wrap = $('canvasWrap');
  renderer = new THREE.WebGLRenderer({
    antialias: (window.devicePixelRatio || 1) < 2,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.domElement.setAttribute('aria-label', 'Vice City 3D view');
  wrap.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#3d1d59', 0.0025);
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.12, 1700);

  const hemi = new THREE.HemisphereLight('#ffc09a', '#2a1e55', 1.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffb377', 2.3);
  sun.position.copy(SUN_DIR).multiplyScalar(160);
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#7a6bff', 0.6);
  rim.position.set(-40, 60, 80);
  scene.add(rim);
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function buildHeroCar() {
  const hv = buildVehicle('hero');
  hv.group.rotation.order = 'YXZ';
  scene.add(hv.group);
  heroCar = {
    group: hv.group, dims: hv.dims,
    x: WORLD.start.car.x, z: WORLD.start.car.z, y: 0, vy: 0, yaw: WORLD.start.car.yaw,
    vx: 0, vz: 0, speed: 0, slip: 0, steer: 0,
    boosting: false, drifting: false, nitro: 100, offroad: 0,
    onRamp: false, airTime: 0, airBonusT: 0, spinT: 0,
    crashCd: 0, hit: false, hitNX: 0, hitNZ: 0,
    pitch: 0, roll: 0, wheelSpin: 0,
    startX: WORLD.start.car.x, startZ: WORLD.start.car.z, startYaw: WORLD.start.car.yaw,
  };
  syncHeroMesh(0);
}

function syncHeroMesh(dt) {
  const c = heroCar;
  c.group.position.set(c.x, c.y, c.z);
  c.group.rotation.y = c.yaw;
  c.group.rotation.x = c.pitch;
  c.group.rotation.z = c.roll;
}

// ── player character on foot ─────────────────────────────────────
function buildPlayerMesh() {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  const jacket = mat('#ff2e93'), pants = mat('#1c1840'), skin = mat('#f2b48c');
  const hairM = mat('#1a1030'), teeM = mat('#f7eefc'), shoeM = mat('#f1ecff'), aquaM = mat('#2ff3ff');

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.32), jacket); torso.position.y = 1.18; g.add(torso);
  const tee = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.335), teeM); tee.position.set(0, 1.16, 0.004); g.add(tee);
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.07, 0.36), teeM); collar.position.y = 1.47; g.add(collar);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 8), skin); neck.position.y = 1.5; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), skin); head.position.y = 1.69; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 9, 0, TAU, 0, Math.PI * 0.55), hairM); hair.position.y = 1.71; g.add(hair);
  hair.rotation.x = -0.22;
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.06), aquaM); shades.position.set(0, 1.71, 0.165); g.add(shades);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.05), skin); nose.position.set(0, 1.65, 0.19); g.add(nose);

  // backpack-ish neon stripe
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.06), mat('#2ff3ff')); back.position.set(0, 1.2, -0.18); g.add(back);

  const armGeo = new THREE.BoxGeometry(0.15, 0.56, 0.16); armGeo.translate(0, -0.26, 0);
  const handGeo = new THREE.SphereGeometry(0.075, 8, 6);
  const mkArm = (side) => {
    const p = new THREE.Group(); p.position.set(side * 0.36, 1.42, 0);
    p.add(new THREE.Mesh(armGeo, jacket));
    const hand = new THREE.Mesh(handGeo, skin); hand.position.y = -0.58; p.add(hand);
    g.add(p); return p;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  const legGeo = new THREE.BoxGeometry(0.2, 0.72, 0.22); legGeo.translate(0, -0.36, 0);
  const shoeGeo = new THREE.BoxGeometry(0.22, 0.13, 0.34);
  const mkLeg = (side) => {
    const p = new THREE.Group(); p.position.set(side * 0.15, 0.86, 0);
    p.add(new THREE.Mesh(legGeo, pants));
    const s = new THREE.Mesh(shoeGeo, shoeM); s.position.set(0, -0.76, 0.05); p.add(s);
    g.add(p); return p;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.75 }),
  );
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.045; shadow.renderOrder = 2; g.add(shadow);

  scene.add(g);
  player = {
    group: g, legL, legR, armL, armR,
    x: WORLD.start.player.x, z: WORLD.start.player.z, y: 0.02, yaw: WORLD.start.player.yaw,
    vx: 0, vz: 0, vy: 0, grounded: true, phase: 0, moveAmt: 0, onPier: false,
    startX: WORLD.start.player.x, startZ: WORLD.start.player.z, startYaw: WORLD.start.player.yaw,
  };
  syncFootMesh();
}

function syncFootMesh() {
  player.group.position.set(player.x, player.y, player.z);
  player.group.rotation.y = player.yaw;
}

// ── navigation beacon (3D objective marker) ──────────────────────
function buildNavMarker() {
  navGroup = new THREE.Group();
  navSprite = new THREE.Sprite(world.beaconMat.clone());
  navSprite.scale.set(3.4, 3.4, 1); navSprite.position.y = 6.6; navSprite.renderOrder = 5;
  navGroup.add(navSprite);

  navRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.1, 0.15, 6, 44),
    new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  navRing.rotation.x = -Math.PI / 2; navRing.position.y = 0.22; navGroup.add(navRing);

  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.07, 6, 36),
    new THREE.MeshBasicMaterial({ color: '#ff4fa3', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  inner.rotation.x = -Math.PI / 2; inner.position.y = 0.26; navGroup.add(inner); navGroup.userData.inner = inner;

  navBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.9, 10, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  );
  navBeam.position.y = 5.0; navGroup.add(navBeam);
  navGroup.visible = false;
  scene.add(navGroup);
}

function buildMuzzle() {
  muzzle = glowSprite('#ffe6a0', 1.7, 0.95);
  muzzle.visible = false;
  scene.add(muzzle);
}

// ── traffic routes ───────────────────────────────────────────────
function makeLoop(zN, zS) {
  // Right-hand traffic rectangle: Ocean northbound -> cross west -> Collins southbound -> cross east.
  const pts = [
    { x: 2.3, z: zS }, { x: 2.3, z: zN - 2.2 },
    { x: -40.3, z: zN - 2.2 }, { x: -40.3, z: zS + 2.2 },
    { x: 2.3, z: zS + 2.2 }, { x: 2.3, z: zS },
  ];
  const segs = []; let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < 0.01) continue;
    segs.push({ x0: a.x, z0: a.z, x1: b.x, z1: b.z, len, start: total, end: total + len, yaw: Math.atan2(dx, dz) });
    total += len;
  }
  return { segs, total };
}

function routePoint(route, d) {
  d = ((d % route.total) + route.total) % route.total;
  let s = route.segs[0];
  for (const seg of route.segs) { if (d >= seg.start && d < seg.end) { s = seg; break; } }
  const t = clamp((d - s.start) / s.len, 0, 1);
  return { x: s.x0 + (s.x1 - s.x0) * t, z: s.z0 + (s.z1 - s.z0) * t, yaw: s.yaw };
}

function buildTraffic() {
  const light = touchUI || window.innerWidth < 820;
  const loops = [[28, 84], [-28, 28], [-84, -28], [-140, -84], [84, 140]];
  const kinds = ['sedan', 'taxi', 'suv', 'sedan', 'van', 'taxi', 'sedan', 'suv', 'sedan', 'taxi', 'van', 'sedan'];
  let idx = 0;
  loops.forEach(([zN, zS], li) => {
    const route = makeLoop(zN, zS);
    const count = light ? 1 : (li === 4 ? 1 : 2);
    for (let k = 0; k < count; k++) {
      const kind = kinds[idx % kinds.length];
      const color = TRAFFIC_COLORS[(idx * 3) % TRAFFIC_COLORS.length];
      const v = buildVehicle(kind, { body: color });
      scene.add(v.group);
      const homeDist = ((k + 0.14 + li * 0.23) / count) * route.total;
      const speed = 8.2 + ((idx * 1.37) % 3.2);
      traffic.push({
        group: v.group, radius: v.dims.radius, route, homeDist, dist: homeDist,
        speed, baseSpeed: speed, slowT: 0, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, idx,
      });
      idx++;
    }
  });
  resetTraffic();
}

function resetTraffic() {
  for (const c of traffic) {
    c.dist = c.homeDist; c.speed = c.baseSpeed; c.slowT = 0;
    const p = routePoint(c.route, c.dist);
    c.x = p.x; c.z = p.z; c.yaw = p.yaw;
    c.vx = Math.sin(c.yaw) * c.speed; c.vz = Math.cos(c.yaw) * c.speed;
    c.group.position.set(c.x, 0, c.z); c.group.rotation.y = c.yaw;
  }
}

// ─────────────────────────────────────────────────────────────────
//  GAME FLOW — start, pause, map, help, restart
// ─────────────────────────────────────────────────────────────────
function ensureAudio() {
  if (!audio) audio = new GameAudio();
  audio.init();
  audio.resume();
}

function refreshTouchUI() {
  document.body.classList.toggle('touch-on', touchUI);
  const t = $('touch');
  if (t) t.classList.toggle('hidden', !(touchUI && state === 'playing'));
}

function startGame() {
  if (state !== 'start') return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  ensureAudio();
  audio.play('click');
  $('startScreen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  document.body.classList.add('playing');
  setMode('foot');
  state = 'playing';
  cam.mode = 0; cam.pitch = 0.24; cam.ready = false;
  mission.idx = 0; mission.step = 'car'; mission.delay = 0; mission.checkpoint = 0;
  mission.timeLeft = 0; mission.timerOn = false;
  UI.toast('Welcome to Vice City — the Zephyr GT is parked right beside you', 'pink', 3600);
  refreshTouchUI();
}

function restartRun() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  ensureAudio();
  audio.resume();
  audio.setStation(0);
  $('pauseScreen').classList.add('hidden');
  $('mapScreen').classList.add('hidden');
  $('helpScreen').classList.add('hidden');
  $('startScreen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  document.body.classList.add('playing');
  UI.hideBanner();
  resetRun();
  state = 'playing';
  refreshTouchUI();
  UI.toast('Run restarted — fresh paint, clean record', 'mint', 2800);
}

function resetRun() {
  cash = 1250; health = 100; armor = 100; invulnT = 0; hurtT = 0;
  wanted = 0; heat = 0; evadeT = 0; spawnCopT = 0; wantedFlashT = 0;
  collectedCount = 0; bonusGiven = false;
  time = 0; clockMin = 19 * 60 + 42;
  camShake = 0; muzzleT = 0; fireCd = 0; shootHeatCd = 0; sharpCd = 0; airFlash = 0;
  mission.idx = 0; mission.step = 'car'; mission.delay = 0; mission.checkpoint = 0;
  mission.timeLeft = 0; mission.timerOn = false;
  keys.clear();
  touch.gas = touch.brake = touch.nitro = touch.alt = false; touch.joyX = 0; touch.joyY = 0; touch.joyId = -1;
  clearCops();
  resetHeroAndPlayer();
  for (const f of flamgos) { f.collected = false; f.group.visible = true; }
  resetTraffic();
  if (muzzle) muzzle.visible = false;
  cam.mode = 0; cam.zoom = 0; cam.pitch = 0.24; cam.dragging = false; cam.ready = false; cam.yaw = WORLD.start.player.yaw;
  syncRunButtons();
}

function resetHeroAndPlayer() {
  Object.assign(heroCar, {
    x: heroCar.startX, z: heroCar.startZ, y: 0, vy: 0, yaw: heroCar.startYaw,
    vx: 0, vz: 0, speed: 0, slip: 0, steer: 0, boosting: false, drifting: false,
    nitro: 100, offroad: 0, onRamp: false, airTime: 0, airBonusT: 0, spinT: 0,
    crashCd: 0, pitch: 0, roll: 0,
  });
  Object.assign(player, {
    x: player.startX, z: player.startZ, y: 0.02, yaw: player.startYaw,
    vx: 0, vz: 0, vy: 0, grounded: true, phase: 0, moveAmt: 0, onPier: false,
  });
  syncHeroMesh(0);
  syncFootMesh();
  setMode('foot');
}

function setMode(m) {
  mode = m;
  document.body.classList.toggle('mode-car', m === 'car');
  document.body.classList.toggle('mode-foot', m === 'foot');
  player.group.visible = m === 'foot';
  if (m === 'car') { cam.yaw = heroCar.yaw; cam.zoom = 0; }
}

function pauseGame() {
  if (state !== 'playing') return;
  state = 'paused';
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  $('pauseScreen').classList.remove('hidden');
  $('pauseSub').textContent = missionSentence();
  refreshTouchUI();
  syncRunButtons();
  if (audio) { audio.setEngine(false); audio.setSiren(0); audio.setSkid(0); audio.suspend(); }
}

function resumeGame() {
  if (state !== 'paused') return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  state = 'playing';
  $('pauseScreen').classList.add('hidden');
  refreshTouchUI();
  if (audio) audio.resume();
  lastFrame = performance.now();
}

function openMap() {
  if (state !== 'playing' && state !== 'paused') return;
  overlayReturn = state;
  state = 'map';
  $('pauseScreen').classList.add('hidden');
  $('mapScreen').classList.remove('hidden');
  refreshTouchUI();
  bigMapTick = 0;
  drawBigMap(bigMapCanvas, mapState());
  if (audio) audio.play('click');
}

function closeMap() {
  if (state !== 'map') return;
  $('mapScreen').classList.add('hidden');
  if (overlayReturn === 'paused') {
    state = 'paused';
    $('pauseScreen').classList.remove('hidden');
  } else {
    state = 'playing';
    refreshTouchUI();
    if (audio) audio.resume();
  }
  lastFrame = performance.now();
}

function openHelp(returnTo) {
  if (state === 'map') closeMap();
  overlayReturn = returnTo || state;
  if (returnTo === 'paused' && state === 'playing') { state = 'paused'; }
  if (state === 'playing' || state === 'paused') {
    if (audio) audio.suspend();
  }
  state = 'help';
  $('pauseScreen').classList.add('hidden');
  $('helpScreen').classList.remove('hidden');
  refreshTouchUI();
}

function closeHelp() {
  if (state !== 'help') return;
  $('helpScreen').classList.add('hidden');
  if (overlayReturn === 'start') {
    state = 'start';
  } else if (overlayReturn === 'paused' || overlayReturn === 'playing') {
    // Came from an active run: drop into the pause menu so the player can resume.
    state = 'paused';
    $('pauseScreen').classList.remove('hidden');
    $('pauseSub').textContent = missionSentence();
    syncRunButtons();
  } else {
    state = 'paused';
    $('pauseScreen').classList.remove('hidden');
  }
  refreshTouchUI();
}

function toggleCamMode() {
  cam.mode = cam.mode === 0 ? 1 : 0;
  UI.toast(cam.mode === 0 ? 'Camera · close chase' : 'Camera · wide cinematic', '', 1500);
  if (audio) audio.play('click');
}

function nextStation() {
  if (!audio) return;
  const i = audio.nextStation();
  const info = RADIO_STATIONS[i];
  UI.showRadioToast('📻 ' + info.freq + ' ' + info.name + ' — ' + info.track);
  if (audio.ctx) audio.play('click');
  syncRunButtons();
}

function toggleSound() {
  if (!audio) return;
  audio.setSoundOn(!audio.soundOn);
  syncRunButtons();
}

function toggleMusic() {
  if (!audio) return;
  audio.setMusicOn(!audio.musicOn);
  syncRunButtons();
  if (audio.musicOn) UI.showRadioToast('📻 ' + RADIO_STATIONS[audio.station].freq + ' ' + RADIO_STATIONS[audio.station].name);
}

function syncRunButtons() {
  const soundOn = !audio || audio.soundOn !== false;
  const musicOn = !audio || audio.musicOn !== false;
  const bs = $('btnSound'), bm = $('btnPauseMute');
  if (bs) { bs.classList.toggle('off', !soundOn); bs.innerHTML = '<span class="tick"></span> SOUND: ' + (soundOn ? 'ON' : 'OFF'); }
  if (bm) { bm.classList.toggle('off', !musicOn); bm.innerHTML = '<span class="tick"></span> MUSIC: ' + (musicOn ? 'ON' : 'OFF'); }
}

// ─────────────────────────────────────────────────────────────────
//  ENTER / EXIT VEHICLE
// ─────────────────────────────────────────────────────────────────
function nearHeroCar() {
  const dx = player.x - heroCar.x, dz = player.z - heroCar.z;
  return (dx * dx + dz * dz) < 18.5 && Math.abs(heroCar.speed) < 6;
}

function toggleVehicle() {
  if (state !== 'playing') return;
  if (mode === 'foot') { if (nearHeroCar()) enterCar(); }
  else exitCar();
}

function enterCar() {
  if (mode !== 'foot' || !nearHeroCar()) return;
  mode = 'car';
  document.body.classList.add('mode-car');
  document.body.classList.remove('mode-foot');
  player.group.visible = false;
  cam.pitch = Math.max(cam.pitch, 0.18);
  cam.yaw = heroCar.yaw;
  cam.zoom = 0;
  heroCar.vx = 0; heroCar.vz = 0; heroCar.speed = 0;
  syncFootMesh();
  if (audio) { audio.play('glass'); audio.play('click'); }
  UI.toast('ZEPHYR GT · W/S drive · A/D steer · SPACE drift · SHIFT nitro · H horn', '', 3200);
}

function exitCar() {
  if (mode !== 'car') return;
  if (Math.abs(heroCar.speed) > 4.5) {
    UI.toast('Slow down before bailing out!', 'red', 1500);
    return;
  }
  // Step out on the driver side (left = -right vector).
  const lx = Math.cos(heroCar.yaw), lz = -Math.sin(heroCar.yaw);
  player.x = heroCar.x + lx * 1.75;
  player.z = heroCar.z + lz * 1.75;
  player.y = 0.02; player.vx = 0; player.vz = 0; player.vy = 0; player.grounded = true;
  clampPlayerToCity(player, heroCar.x, heroCar.z);
  resolveColliders(player, 0.42, true);
  clampPlayerToCity(player, player.x, player.z);
  player.yaw = heroCar.yaw;
  heroCar.vx = 0; heroCar.vz = 0; heroCar.speed = 0; heroCar.steer = 0;
  heroCar.boosting = false; heroCar.drifting = false;
  mode = 'foot';
  document.body.classList.add('mode-foot');
  document.body.classList.remove('mode-car');
  player.group.visible = true;
  cam.yaw = heroCar.yaw;
  syncHeroMesh(0); syncFootMesh();
  if (audio) { audio.play('click'); audio.setEngine(false); audio.setSkid(0); }
}

function resetCarToRoad() {
  const c = heroCar;
  // Snap to the nearest lane (Ocean Drive or Collins Ave), or the closest cross street.
  const onCross = WORLD.crossZ.find((cz) => Math.abs(c.z - cz) < 9 && c.x > -44 && c.x < 9);
  if (onCross !== undefined && Math.abs(c.x) > 6 && Math.abs(c.x + 38) > 6) {
    const lane = c.x > -19 ? 2.2 : -40.2;
    if (Math.abs(c.x + 38) < 6) { c.x = c.x < -38 ? -40.2 : -35.8; c.z = onCross; c.yaw = 0; }
    else { c.z = onCross + ((c.x >= 0) ? 2.2 : -2.2); c.yaw = c.x >= 0 ? Math.PI / 2 : -Math.PI / 2; if (lane === 2.2) c.x = Math.min(Math.max(c.x, -30), 4); else c.x = Math.max(c.x, -30); }
  } else {
    const onCollins = Math.abs(c.x + 38) < Math.abs(c.x) - 2;
    const dir = Math.cos(c.yaw) >= 0 ? 1 : -1; // +1 heading south (+z)
    if (onCollins) c.x = -38 + (dir > 0 ? -2.3 : 2.3); else c.x = dir > 0 ? -2.3 : 2.3;
    c.z = clamp(c.z, CAR_LIMIT.minZ + 4, CAR_LIMIT.maxZ - 4);
    c.yaw = dir > 0 ? 0 : Math.PI;
  }
  c.y = 0; c.vy = 0; c.vx = 0; c.vz = 0; c.speed = 0; c.slip = 0; c.steer = 0;
  c.onRamp = false; c.airTime = 0;
  syncHeroMesh(0);
  cam.yaw = c.yaw;
  if (audio) audio.play('click');
  UI.toast('Zephyr GT reset to the nearest lane', '', 1700);
}

function doActionButton() {
  if (mode === 'car') exitCar();
  else if (nearHeroCar()) enterCar();
  else jumpPlayer();
}

function jumpPlayer() {
  if (player.grounded) {
    player.vy = 5.4; player.grounded = false;
    if (audio) audio.play('step');
  }
}

// ─────────────────────────────────────────────────────────────────
//  INPUT — keyboard, mouse, wheel, touch controls
// ─────────────────────────────────────────────────────────────────
function setupInput() {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { keys.clear(); });

  const cv = renderer.domElement;
  let dragId = null, dragX = 0, dragY = 0;
  cv.addEventListener('pointerdown', (e) => {
    if (state !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragId = e.pointerId; dragX = e.clientX; dragY = e.clientY;
    cam.dragging = true; cam.moved = 0;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    if (e.pointerType !== 'mouse') markTouch();
  });
  cv.addEventListener('pointermove', (e) => {
    if (dragId !== e.pointerId || state !== 'playing') return;
    const dx = e.clientX - dragX, dy = e.clientY - dragY;
    dragX = e.clientX; dragY = e.clientY;
    cam.moved += Math.abs(dx) + Math.abs(dy);
    if (cam.moved > 5) {
      cam.yaw -= dx * 0.0052;
      cam.pitch = clamp(cam.pitch + dy * 0.0035, 0.06, 1.05);
    }
  });
  const endDrag = (e) => {
    if (dragId !== e.pointerId) return;
    dragId = null; cam.dragging = false;
    if (e.type === 'pointerup' && e.pointerType === 'mouse' && cam.moved <= 6 && state === 'playing' && mode === 'foot') fireGun();
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => {
    if (state !== 'playing') return;
    e.preventDefault();
    cam.zoom = clamp(cam.zoom + Math.sign(e.deltaY) * 0.55, -1.6, 4.5);
  }, { passive: false });
}

function onKeyDown(e) {
  const code = e.code;
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Tab') {
    if (state === 'playing' || state === 'start') e.preventDefault();
  }
  if (e.repeat) { keys.add(code); return; }
  keys.add(code);
  if (code === 'Enter') {
    if (state === 'start') startGame();
    else if (state === 'paused') resumeGame();
    else if (state === 'map') closeMap();
    else if (state === 'help') closeHelp();
    return;
  }
  if (code === 'Escape' || code === 'KeyP') {
    if (state === 'playing') pauseGame();
    else if (state === 'paused') resumeGame();
    else if (state === 'map') closeMap();
    else if (state === 'help') closeHelp();
    return;
  }
  if (code === 'KeyM') {
    if (state === 'playing' || state === 'paused') openMap();
    else if (state === 'map') closeMap();
    return;
  }
  if (state !== 'playing') return;
  switch (code) {
    case 'KeyF': toggleVehicle(); break;
    case 'KeyQ': nextStation(); break;
    case 'KeyV': toggleCamMode(); break;
    case 'KeyH': if (mode === 'car' && audio) { audio.play('horn'); heroCar.spinT = 0; } break;
    case 'KeyR': if (mode === 'car') resetCarToRoad(); break;
    case 'Space': if (mode === 'foot') fireGun(); break;
    default: break;
  }
}

function onKeyUp(e) {
  keys.delete(e.code);
}

function markTouch() {
  if (!touchUI) {
    touchUI = true;
    refreshTouchUI();
  }
}

function setupTouch() {
  window.addEventListener('touchstart', () => markTouch(), { passive: true, capture: true });

  const joy = $('joystick'), knob = $('joyKnob');
  let cx = 0, cy = 0, maxR = 44;
  const setKnob = (dx, dy) => { if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`; };
  const moveJoy = (e) => {
    const dx = clamp((e.clientX - cx) / maxR, -1, 1), dy = clamp((e.clientY - cy) / maxR, -1, 1);
    const m = Math.hypot(dx, dy), k = m > 1 ? 1 / m : 1;
    touch.joyX = dx * k; touch.joyY = dy * k;
    setKnob(dx * k * maxR, dy * k * maxR);
  };
  joy.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state !== 'playing') return;
    const r = joy.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2; maxR = r.width * 0.33;
    touch.joyId = e.pointerId;
    try { joy.setPointerCapture(e.pointerId); } catch (_) {}
    moveJoy(e);
  });
  joy.addEventListener('pointermove', (e) => { if (touch.joyId === e.pointerId) { e.preventDefault(); moveJoy(e); } });
  const endJoy = (e) => {
    if (touch.joyId !== e.pointerId) return;
    touch.joyId = -1; touch.joyX = 0; touch.joyY = 0; setKnob(0, 0);
  };
  joy.addEventListener('pointerup', endJoy);
  joy.addEventListener('pointercancel', endJoy);
  joy.addEventListener('lostpointercapture', endJoy);

  const hold = (id, key) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add('pressed'); touch[key] = true;
    });
    const off = () => { el.classList.remove('pressed'); touch[key] = false; };
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
  };
  hold('tbtnGas', 'gas');
  hold('tbtnBrake', 'brake');
  hold('tbtnNitro', 'nitro');
  hold('tbtnFire', 'alt');

  const act = $('tbtnAction');
  if (act) {
    act.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      act.classList.add('pressed');
      if (state === 'playing') doActionButton();
    });
    const off = () => act.classList.remove('pressed');
    act.addEventListener('pointerup', off);
    act.addEventListener('pointercancel', off);
    act.addEventListener('lostpointercapture', off);
  }
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    // Safety: clear held flags if a pointer vanished outside its button.
    if (!document.querySelector('.tbtn.pressed')) { touch.gas = touch.brake = touch.nitro = touch.alt = false; }
  }, true);
}

function setupUiEvents() {
  const bind = (id, fn) => {
    const el = $(id);
    if (el) el.addEventListener('click', (e) => {
      if (el.tagName === 'BUTTON') el.blur();
      fn(e);
    });
  };
  bind('btnStart', startGame);
  bind('btnHelp', () => openHelp('start'));
  bind('btnHelpClose', closeHelp);
  bind('btnPauseHud', pauseGame);
  bind('btnResume', resumeGame);
  bind('btnPauseMap', openMap);
  bind('btnPauseHelp', () => openHelp('paused'));
  bind('btnRestart', restartRun);
  bind('btnSound', toggleSound);
  bind('btnPauseMute', toggleMusic);
  bind('btnMapClose', closeMap);
  const rc = $('radioChip');
  if (rc) rc.addEventListener('click', () => { if (state === 'playing' || state === 'paused') nextStation(); });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pauseGame();
  });
  window.addEventListener('resize', onResize);
}

function onResize() {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// ─────────────────────────────────────────────────────────────────
//  WORLD QUERIES & COLLISION HELPERS
// ─────────────────────────────────────────────────────────────────
function isOnRoad(x, z) {
  if (Math.abs(x) <= 5.2 && z > -172 && z < 172) return true;
  if (Math.abs(x + 38) <= 5.2 && z > -172 && z < 172) return true;
  for (const cz of WORLD.crossZ) if (Math.abs(z - cz) <= 4.7 && x >= -76 && x <= 8.4) return true;
  return false;
}

/** Push a circle body out of the city's box colliders. Accumulates the escape normal. */
function resolveColliders(body, radius, skipBarrier) {
  body.hit = false; body.hitNX = 0; body.hitNZ = 0;
  for (const c of world.colliders) {
    if (skipBarrier && c.barrier) continue;
    if (body.x < c.minX - radius || body.x > c.maxX + radius || body.z < c.minZ - radius || body.z > c.maxZ + radius) continue;
    const qx = Math.max(c.minX, Math.min(body.x, c.maxX));
    const qz = Math.max(c.minZ, Math.min(body.z, c.maxZ));
    const dx = body.x - qx, dz = body.z - qz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    let nX, nZ, pen;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2); nX = dx / d; nZ = dz / d; pen = radius - d;
    } else {
      const dl = body.x - c.minX, dr = c.maxX - body.x, dn = body.z - c.minZ, ds = c.maxZ - body.z;
      const m = Math.min(dl, dr, dn, ds);
      if (m === dl) { nX = -1; nZ = 0; pen = dl + radius; }
      else if (m === dr) { nX = 1; nZ = 0; pen = dr + radius; }
      else if (m === dn) { nX = 0; nZ = -1; pen = dn + radius; }
      else { nX = 0; nZ = 1; pen = ds + radius; }
    }
    body.x += nX * pen; body.z += nZ * pen;
    body.hit = true; body.hitNX += nX; body.hitNZ += nZ;
  }
  return body.hit;
}

/** Reflect a body's velocity off the accumulated collision normal; returns the impact speed. */
function bounceBody(body, restitution) {
  if (!body.hit) return 0;
  const len = Math.hypot(body.hitNX, body.hitNZ);
  if (len < 1e-5) return 0;
  const nx = body.hitNX / len, nz = body.hitNZ / len;
  const vn = body.vx * nx + body.vz * nz;
  if (vn < 0) {
    body.vx -= nx * vn * (1 + restitution);
    body.vz -= nz * vn * (1 + restitution);
    return -vn;
  }
  return 0;
}

function clampCarToCity(c) {
  const L = CAR_LIMIT; let nx = 0, nz = 0;
  if (c.x < L.minX) { c.x = L.minX; nx = 1; } else if (c.x > L.maxX) { c.x = L.maxX; nx = -1; }
  if (c.z < L.minZ) { c.z = L.minZ; nz = 1; } else if (c.z > L.maxZ) { c.z = L.maxZ; nz = -1; }
  if (nx || nz) {
    const vn = c.vx * nx + c.vz * nz;
    if (vn < 0) { c.vx -= nx * vn * 1.3; c.vz -= nz * vn * 1.3; return -vn; }
  }
  return 0;
}

function clampPlayerToCity(body, prevX, prevZ) {
  const L = FOOT_LIMIT, pz = WORLD.pier.z;
  let onPier = false;
  if (prevX > 8.25 && Math.abs(body.z - pz) < 2.85) {
    // Over the pier deck: rails keep us on the planks and the Ferris wheel ends the boardwalk.
    body.x = Math.min(body.x, 60.3);
    body.z = clamp(body.z, pz - 2.85, pz + 2.85);
    onPier = true;
  }
  if (body.x < L.minX) body.x = L.minX;
  if (!onPier && body.x > L.maxX) body.x = L.maxX; // the surf line stops us on the sand
  body.z = clamp(body.z, L.minZ, L.maxZ);
}

// ─────────────────────────────────────────────────────────────────
//  ON FOOT
// ─────────────────────────────────────────────────────────────────
function updateFoot(dt) {
  const p = player;
  const kUp = keys.has('KeyW') || keys.has('ArrowUp');
  const kDown = keys.has('KeyS') || keys.has('ArrowDown');
  const kLeft = keys.has('KeyA') || keys.has('ArrowLeft');
  const kRight = keys.has('KeyD') || keys.has('ArrowRight');
  let ix = (kRight ? 1 : 0) - (kLeft ? 1 : 0) + touch.joyX;
  let iz = (kUp ? 1 : 0) - (kDown ? 1 : 0) - touch.joyY;
  let mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; mag = 1; }
  const keyMove = kUp || kDown || kLeft || kRight;
  const joyMag = Math.hypot(touch.joyX, touch.joyY);
  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  let speed = 4.4;
  if (keyMove) speed = sprint ? 6.8 : 4.6;
  else if (joyMag > 0.05) speed = lerp(2.0, 6.8, clamp(joyMag, 0, 1));
  if (mag < 0.08) { ix = 0; iz = 0; mag = 0; }

  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  const rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
  const dirX = fx * iz + rx * ix, dirZ = fz * iz + rz * ix;
  p.vx = damp(p.vx, dirX * speed, p.grounded ? 12 : 3, dt);
  p.vz = damp(p.vz, dirZ * speed, p.grounded ? 12 : 3, dt);

  const prevX = p.x, prevZ = p.z;
  p.x += p.vx * dt; p.z += p.vz * dt;

  // jump / gravity
  if (!p.grounded) {
    p.vy -= 19 * dt; p.y += p.vy * dt;
    if (p.y <= 0.02) { p.y = 0.02; p.vy = 0; p.grounded = true; }
  }
  p.hitNX = 0; p.hitNZ = 0;
  resolveColliders(p, 0.42, true);
  bounceBody(p, 0.0);
  clampPlayerToCity(p, prevX, prevZ);
  p.onPier = p.x > 8.3 && Math.abs(p.z - WORLD.pier.z) < 2.9;
  if (p.grounded) p.y = damp(p.y, p.onPier ? 0.46 : 0.02, 16, dt);

  // facing + walk cycle
  const gait = Math.hypot(p.vx, p.vz);
  if (gait > 0.4) p.yaw = dampAngle(p.yaw, Math.atan2(p.vx, p.vz), 11, dt);
  p.phase += gait * dt * 2.15;
  const swing = Math.sin(p.phase) * clamp(gait / 5.2, 0, 1) * 0.72;
  p.legL.rotation.x = damp(p.legL.rotation.x, swing, 20, dt);
  p.legR.rotation.x = damp(p.legR.rotation.x, -swing, 20, dt);
  p.armL.rotation.x = damp(p.armL.rotation.x, -swing * 0.85, 20, dt);
  p.armR.rotation.x = damp(p.armR.rotation.x, swing * 0.85, 20, dt);
  // torso bob while walking
  p.group.position.set(p.x, p.y + Math.abs(Math.sin(p.phase)) * 0.035 * clamp(gait / 5, 0, 1), p.z);
  p.group.rotation.y = p.yaw;
  p.group.rotation.x = clamp(-p.vy * 0.012, -0.12, 0.16);

  if (gait > 3.2 && p.grounded) {
    const step = Math.floor(p.phase / Math.PI);
    if (step !== p.lastStep) { p.lastStep = step; if (audio) audio.play('step'); }
  }
  if (touch.alt) fireGun(); // holding FIRE on touch
}

function fireGun() {
  if (state !== 'playing' || mode !== 'foot' || fireCd > 0) return;
  fireCd = 0.24;
  const p = player;
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  muzzle.position.set(p.x + fx * 0.95 + Math.cos(p.yaw) * 0.22, p.y + 1.25, p.z + fz * 0.95 - Math.sin(p.yaw) * 0.22);
  muzzle.visible = true; muzzleT = 0.06;
  muzzle.material.rotation = Math.random() * TAU;
  camShake = Math.max(camShake, 0.05);
  if (audio) audio.play('shot');
  if (wanted > 0) evadeT = 0; // gunfire tells them exactly where you are
  if (shootHeatCd <= 0) {
    const before = wanted;
    if (wanted < 5) raiseWanted(Math.max(1, before + 1));
    shootHeatCd = 1.25;
    if (before === 0) UI.toast('Shots fired — the Vice PD is on the way', 'red', 2400);
  }
}

// ─────────────────────────────────────────────────────────────────
//  HERO CAR — arcade physics with drift, nitro, ramp jumps & collisions
// ─────────────────────────────────────────────────────────────────
function rampHeightAt(z) {
  const rl = STUNTS.ramp.l / 2;
  return 1.75 * clamp((STUNTS.ramp.z + rl - z) / (2 * rl), 0, 1);
}

function handleCarCrash(c, impact, dmgScale) {
  if (c.crashCd > 0) return;
  c.crashCd = 0.32;
  const k = clamp(impact / 12, 0.25, 1.4);
  if (audio) audio.play('crash', k);
  camShake = Math.max(camShake, 0.08 + k * 0.2);
  if (impact > 7.5) damagePlayer((impact - 5) * 0.9 * dmgScale, c.x, c.z);
}

function updateHeroCar(dt) {
  const c = heroCar;
  const kUp = keys.has('KeyW') || keys.has('ArrowUp');
  const kDown = keys.has('KeyS') || keys.has('ArrowDown');
  const kLeft = keys.has('KeyA') || keys.has('ArrowLeft');
  const kRight = keys.has('KeyD') || keys.has('ArrowRight');
  let throttle = (kUp ? 1 : 0) + (touch.gas ? 1 : 0);
  let brake = (kDown ? 1 : 0) + (touch.brake ? 1 : 0);
  if (touch.joyY < -0.3) throttle += (-touch.joyY - 0.3) / 0.7;
  if (touch.joyY > 0.35) brake += (touch.joyY - 0.35) / 0.65;
  throttle = clamp(throttle, 0, 1); brake = clamp(brake, 0, 1);
  let steerInput = (kRight ? 1 : 0) - (kLeft ? 1 : 0);
  if (Math.abs(touch.joyX) > 0.1) steerInput = clamp(steerInput + touch.joyX, -1, 1);
  const driftInput = keys.has('Space') || touch.alt;
  const nitroInput = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.nitro;

  if (c.crashCd > 0) c.crashCd -= dt;
  if (c.spinT > 0) c.spinT -= dt;
  if (c.airBonusT > 0) c.airBonusT -= dt;

  const f = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const r = { x: -Math.cos(c.yaw), z: Math.sin(c.yaw) };
  let vF = c.vx * f.x + c.vz * f.z;
  let vL = c.vx * r.x + c.vz * r.z;

  const road = isOnRoad(c.x, c.z);
  const sand = !road && c.x > 5.0;
  c.offroad = sand ? 1 : 0;
  const grounded = c.y <= 0.03 || c.onRamp;

  // nitro
  const wantBoost = nitroInput && c.nitro > 1 && throttle > 0.1 && vF > 3 && grounded;
  c.boosting = wantBoost;
  if (wantBoost) c.nitro = Math.max(0, c.nitro - 25 * dt);
  else c.nitro = Math.min(100, c.nitro + (sand ? 3.5 : 6.5) * dt);

  // longitudinal forces
  let acc = 0;
  if (grounded) {
    if (throttle > 0.01) {
      if (vF < -0.5) acc += 26 * throttle;
      else {
        const maxS = (wantBoost ? 62 : 50) * (sand ? 0.6 : 1);
        const curve = 1 - Math.pow(clamp(vF / maxS, 0, 1), 1.6);
        acc += (19.5 * curve + (wantBoost ? 17 : 0)) * throttle * (sand ? 0.78 : 1);
      }
    }
    if (brake > 0.01) {
      if (vF > 0.6) acc -= 34 * brake;
      else {
        const revMax = 13 * (sand ? 0.6 : 1);
        if (vF > -revMax) acc -= 11 * brake;
      }
    }
    if (throttle < 0.02 && brake < 0.02) {
      const roll = sand ? 7.5 : 2.4;
      vF -= Math.sign(vF) * Math.min(Math.abs(vF), roll * dt);
    }
    vF += acc * dt;
    vF -= vF * (sand ? 0.44 : 0.1) * dt;
    if (!wantBoost && vF > 50) vF -= (vF - 50) * 1.6 * dt;
    if (vF < -14) vF = -14;
  }

  // steering
  c.steer = damp(c.steer, steerInput, 8.5, dt);
  const speedNorm = clamp(Math.abs(vF) / 55, 0, 1);
  const authority = clamp(Math.abs(vF) / 5, 0, 1);
  const drifting = driftInput && grounded && Math.abs(vF) > 7 && Math.abs(c.steer) > 0.12;
  c.drifting = drifting;
  const dir = vF >= 0 ? 1 : -1;
  if (grounded && Math.abs(vF) > 0.3) {
    const turnRate = 2.3 * (1 - 0.52 * speedNorm) * (drifting ? 1.62 : 1) * (sand ? 0.82 : 1);
    c.yaw -= c.steer * turnRate * authority * dir * dt;
  } else if (!grounded) {
    c.yaw -= c.steer * 0.55 * dt;
  }
  if (drifting) vF -= vF * (sand ? 0.75 : 0.42) * dt;

  // rotate velocity into the new heading, then bleed lateral slip by grip
  const f2 = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const r2 = { x: -Math.cos(c.yaw), z: Math.sin(c.yaw) };
  const wvx = f.x * vF + r.x * vL, wvz = f.z * vF + r.z * vL;
  let nvF = wvx * f2.x + wvz * f2.z;
  let nvL = wvx * r2.x + wvz * r2.z;
  const grip = !grounded ? 0.25 : drifting ? (sand ? 1.7 : 2.25) : (sand ? 5.0 : 10.5);
  nvL *= Math.exp(-grip * dt);
  const maxSlide = Math.abs(nvF) * 0.85 + 2.5;
  if (Math.abs(nvL) > maxSlide) nvL = Math.sign(nvL) * maxSlide;
  c.vx = f2.x * nvF + r2.x * nvL; c.vz = f2.z * nvF + r2.z * nvL;
  c.speed = nvF; c.slip = nvL;
  c.x += c.vx * dt; c.z += c.vz * dt;

  // static city collisions
  resolveColliders(c, c.dims.radius, false);
  const wallImpact = bounceBody(c, 0.22);
  if (wallImpact > 2.2) handleCarCrash(c, wallImpact, 0.7);
  const boundImpact = clampCarToCity(c);
  if (boundImpact > 2.2) handleCarCrash(c, boundImpact, 0.6);

  // traffic collisions
  for (const t of traffic) {
    const dx = c.x - t.x, dz = c.z - t.z, d2 = dx * dx + dz * dz, minD = 2.5;
    if (d2 < minD * minD && d2 > 1e-6) {
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = minD - d;
      c.x += nx * pen; c.z += nz * pen;
      const rv = c.vx * nx + c.vz * nz;
      if (rv < -0.1) {
        c.vx -= nx * rv * 1.15; c.vz -= nz * rv * 1.15;
        t.slowT = 1.5;
        if (-rv > 3) handleCarCrash(c, -rv, 0.5);
      }
    }
  }

  // ── vertical: ramp ride, launch, flight, landing ──
  const rl = STUNTS.ramp.l / 2, rw = STUNTS.ramp.w / 2;
  const onRamp = Math.abs(c.x - STUNTS.ramp.x) < rw - 0.2 && Math.abs(c.z - STUNTS.ramp.z) < rl;
  if (onRamp && c.y <= rampHeightAt(c.z) + 0.7) {
    c.onRamp = true;
    c.y = rampHeightAt(c.z);
    c.vy = 0;
  } else {
    if (c.onRamp) {
      c.onRamp = false;
      if (c.y > 0.2 && Math.abs(vF) > 6) {
        c.vy = clamp(Math.abs(vF) * 0.3, 0, 14.5);
        c.airTime = 0.001;
        if (Math.abs(vF) > 14) {
          camShake = Math.max(camShake, 0.16);
          UI.toast('LAUNCH!', 'gold', 1000);
          if (audio) audio.play('sirenBlip');
        }
      }
    }
    if (c.y > 0.001 || c.vy > 0) {
      if (c.y > 0.001) c.airTime += dt;
      c.vy -= 25 * dt;
      c.y += c.vy * dt;
      if (c.y <= 0) {
        const impact = -c.vy;
        c.y = 0; c.vy = 0;
        if (impact > 6) { camShake = Math.max(camShake, Math.min(0.5, impact * 0.025)); if (audio) audio.play('crash', 0.55); }
        if (c.airTime > 0.7 && c.airBonusT <= 0) {
          const bonus = Math.round(150 + c.airTime * 320);
          cash += bonus; UI.bumpCash(); if (audio) audio.play('cash');
          UI.toast('STYLE BONUS · ' + c.airTime.toFixed(1) + 's AIR · +$' + bonus, 'gold', 2800);
          c.airBonusT = 2.5;
        }
        c.airTime = 0;
      }
    }
  }

  // body attitude for the render mesh
  let targetPitch;
  if (c.onRamp) targetPitch = -0.22;
  else if (c.y > 0.01) targetPitch = clamp(-c.vy * 0.028, -0.34, 0.4);
  else targetPitch = clamp(-acc * 0.0016, -0.05, 0.055);
  const targetRoll = clamp(c.steer * 0.055 * speedNorm * dir, -0.07, 0.07) * (drifting ? 1.35 : 1);
  c.pitch = damp(c.pitch, targetPitch, 8, dt);
  c.roll = damp(c.roll, targetRoll, 8, dt);
  syncHeroMesh(dt);
}

// ─────────────────────────────────────────────────────────────────
//  HEALTH / DAMAGE / WASTED
// ─────────────────────────────────────────────────────────────────
function damagePlayer(amount, sx, sz) {
  if (invulnT > 0 || state !== 'playing' || amount <= 0) return;
  let amt = amount;
  if (armor > 0) { const a = Math.min(armor, amt * 0.6); armor -= a; amt -= a; }
  health = Math.max(0, health - amt);
  invulnT = 0.45; hurtT = 0.4;
  UI.flashDamage(clamp(amt / 22, 0.3, 1.2));
  if (audio) audio.play('hit');
  camShake = Math.max(camShake, 0.24);
  if (health <= 0) wasted();
}

function wasted() {
  if (state !== 'playing') return;
  health = 100; armor = 100; invulnT = 2.6;
  const fee = Math.min(cash, 250); cash -= fee;
  UI.flashDamage(1.3);
  UI.showBanner('WASTED', 'VICE CITY NEVER SLEEPS', `Patched up at the hideout · −$${formatMoney(fee)}`, { failed: true, duration: 3000 });
  if (audio) audio.play('fail');
  wanted = 0; heat = 0; evadeT = 0; clearCops();
  if (mission.idx === 1) { mission.step = 'car'; mission.checkpoint = 0; mission.timeLeft = 0; mission.timerOn = false; mission.delay = 0; }
  if (mission.idx === 2 && mission.step === 'lose') mission.step = 'hideout';
  const hx = -61.5, hz = WORLD.hideout.z;
  if (mode === 'car') {
    Object.assign(heroCar, { x: hx, z: hz, y: 0, vy: 0, yaw: Math.PI / 2, vx: 0, vz: 0, speed: 0, slip: 0, steer: 0, nitro: 60, onRamp: false, airTime: 0, pitch: 0, roll: 0 });
    cam.yaw = heroCar.yaw; syncHeroMesh(0);
  } else {
    Object.assign(player, { x: -55, z: hz - 5.5, y: 0.02, vx: 0, vz: 0, vy: 0, grounded: true });
    clampPlayerToCity(player, player.x, player.z);
    resolveColliders(player, 0.42, true);
    clampPlayerToCity(player, player.x, player.z);
    player.yaw = Math.PI / 2;
    Object.assign(heroCar, { x: hx, z: hz, y: 0, vy: 0, yaw: Math.PI / 2, vx: 0, vz: 0, speed: 0, slip: 0, onRamp: false });
    cam.yaw = Math.PI / 2; syncHeroMesh(0); syncFootMesh();
  }
}

// ─────────────────────────────────────────────────────────────────
//  VICE PD — spawn, grid-style pursuit, pressure & evasion
// ─────────────────────────────────────────────────────────────────
function nearestCrossZ(z) {
  let best = WORLD.crossZ[0];
  for (const cz of WORLD.crossZ) if (Math.abs(cz - z) < Math.abs(best - z)) best = cz;
  return best;
}

function clearCops() {
  for (const c of cops) scene.remove(c.group);
  cops.length = 0;
}

function removeCopAt(i) {
  const c = cops[i];
  if (!c) return;
  scene.remove(c.group);
  cops.splice(i, 1);
}

function raiseWanted(n = 1) {
  const prev = wanted;
  wanted = Math.min(5, Math.max(wanted, n));
  wantedFlashT = 1.3;
  if (wanted > prev) {
    UI.toast('WANTED LEVEL ' + wanted + '  ' + '★'.repeat(wanted), 'red', 2400);
    spawnCopT = Math.min(spawnCopT, 0.35);
  }
  if (wanted > 0) evadeT = Math.min(evadeT, 0.4);
}

function pickCopSpawn() {
  const ex = mode === 'car' ? heroCar.x : player.x;
  const ez = mode === 'car' ? heroCar.z : player.z;
  const cands = [];
  for (const [lane, dir] of [[2.3, Math.PI], [-2.3, 0], [-35.7, Math.PI], [-40.3, 0]]) {
    for (const off of [-50, 50, -74, 74]) {
      const z = clamp(ez + off, CAR_LIMIT.minZ + 8, CAR_LIMIT.maxZ - 8);
      cands.push({ x: lane, z, yaw: dir, crossZ: nearestCrossZ(z) });
    }
  }
  for (const cz of WORLD.crossZ) {
    if (Math.abs(ez - cz) > 46) continue;
    // From the west along the cross street, heading east on the south lane.
    if (ex > -50 && ex < 4) cands.push({ x: clamp(ex - 46, -70, -6), z: cz + 2.2, yaw: Math.PI / 2, crossZ: cz });
    // From the east side heading west on the north lane.
    if (ex < 0) cands.push({ x: clamp(ex + 40, -30, 4), z: cz - 2.2, yaw: -Math.PI / 2, crossZ: cz });
  }
  let best = null, bestScore = -1e9;
  for (const cnd of cands) {
    if (Math.abs(cnd.x - ex) < 3 && Math.abs(cnd.z - ez) < 3) continue;
    const d = Math.hypot(cnd.x - ex, cnd.z - ez);
    if (d < 32 || d > 120) continue;
    let minCop = 1e9;
    for (const c of cops) minCop = Math.min(minCop, Math.hypot(c.x - cnd.x, c.z - cnd.z));
    if (minCop < 11) continue;
    const score = -Math.abs(d - 52) + Math.random() * 16;
    if (score > bestScore) { bestScore = score; best = cnd; }
  }
  return best;
}

function setupCopNav(c, ex, ez, s) {
  if (s.crossZ !== undefined && Math.abs(s.z - s.crossZ) < 4) {
    c.mode = 'cross'; c.crossZ = s.crossZ; c.streetX = 0;
  } else {
    c.mode = 'ave'; c.streetX = Math.abs(s.x) < 7 ? 0 : -38; c.crossZ = nearestCrossZ(ez);
  }
}

function spawnCop() {
  if (wanted <= 0) return;
  const cap = Math.min(4, wanted + 1);
  if (cops.length >= cap) return;
  const s = pickCopSpawn();
  if (!s) return;
  const v = buildVehicle('police');
  const red = glowSprite('#ff2e57', 3.0, 0.9), blue = glowSprite('#3b8dff', 3.0, 0.9);
  red.position.set(-0.34, 1.72, -0.2); blue.position.set(0.34, 1.72, -0.2);
  red.visible = false; v.group.add(red, blue);
  scene.add(v.group);
  const ex = mode === 'car' ? heroCar.x : player.x, ez = mode === 'car' ? heroCar.z : player.z;
  const c = {
    group: v.group, radius: v.dims.radius, x: s.x, z: s.z, yaw: s.yaw, px: s.x, pz: s.z,
    speed: 15, vx: Math.sin(s.yaw) * 15, vz: Math.cos(s.yaw) * 15,
    hp: 3, wrecked: false, wreckT: 0, shootCd: 1.1, stuckT: 0, mode: 'ave', streetX: 0, crossZ: nearestCrossZ(ez),
    lights: [red, blue], flashSeed: cops.length * 0.37,
  };
  setupCopNav(c, ex, ez, s);
  cops.push(c);
  c.group.position.set(c.x, 0, c.z); c.group.rotation.y = c.yaw;
}

/** Pick the next steering point for a pursuing cruiser along the street grid. */
function copWaypoint(c, tx, tz) {
  const pxStreet = tx > -6 && tx < 6 ? 0 : (tx > -44 && tx < -32 ? -38 : null);

  if (c.mode === 'ave') {
    const hunting = pxStreet === c.streetX || (pxStreet === null && (c.streetX === 4.0 || c.streetX < -46));
    if (hunting) return { x: pxStreet === null ? c.streetX : tx, z: tz };
    const cz = c.crossZ;
    if (Math.abs(c.z - cz) < 2.7) {
      c.mode = 'cross';
    } else {
      const dir = cz >= c.z ? 1 : -1;
      return { x: c.streetX + (dir > 0 ? -2.3 : 2.3), z: cz };
    }
  }
  // cross-street mode: drive toward the player's avenue (or the nearest road end)
  const txGoal = pxStreet !== null ? pxStreet : (tx > 8 ? 4.0 : tx < -46 ? clamp(tx, -70, -46) : 4.0);
  const dirX = Math.sign(txGoal - c.x) || 1;
  if (Math.abs(c.x - txGoal) < 2.4) {
    c.mode = 'ave';
    c.streetX = pxStreet !== null ? pxStreet : txGoal;
    const dirZ = Math.sign(tz - c.z) || 1;
    const lane = c.streetX === 4.0 || c.streetX < -46 ? 0 : (dirZ > 0 ? -2.2 : 2.2);
    return { x: c.streetX + lane, z: tz };
  }
  return { x: txGoal, z: c.crossZ + dirX * 2.2 };
}

function updateCops(dt) {
  const ex = mode === 'car' ? heroCar.x : player.x;
  const ez = mode === 'car' ? heroCar.z : player.z;

  if (wanted > 0) {
    const cap = Math.min(4, wanted + 1);
    spawnCopT -= dt;
    if (cops.length < cap && spawnCopT <= 0) {
      spawnCop();
      spawnCopT = cops.length < cap ? 1.1 : 2.6;
    }
  }

  let nearest = 1e9, siren = 0;
  for (let i = cops.length - 1; i >= 0; i--) {
    const c = cops[i];
    if (c.wrecked) {
      c.wreckT -= dt;
      c.speed = Math.max(0, c.speed - 20 * dt);
      c.x += Math.sin(c.yaw) * c.speed * dt; c.z += Math.cos(c.yaw) * c.speed * dt;
      c.group.position.set(c.x, 0, c.z);
      c.group.rotation.z = damp(c.group.rotation.z, 0.07, 3, dt);
      for (const l of c.lights) l.visible = false;
      if (c.wreckT <= 0) removeCopAt(i);
      continue;
    }

    const dxP = ex - c.x, dzP = ez - c.z, distP = Math.hypot(dxP, dzP);
    const wp = copWaypoint(c, ex, ez);
    const wantYaw = Math.atan2(wp.x - c.x, wp.z - c.z);
    const dYaw = angleDelta(c.yaw, wantYaw);
    c.yaw += clamp(dYaw, -2.7 * dt, 2.7 * dt);

    let wantSpeed = (distP < 6.5 && mode === 'car') ? 5 : 21 + wanted * 3.2;
    if (Math.abs(dYaw) > 0.85) wantSpeed *= 0.55;
    if (distP > 80) wantSpeed *= 1.22;
    c.speed = damp(c.speed, wantSpeed, 1.7, dt);
    c.vx = Math.sin(c.yaw) * c.speed; c.vz = Math.cos(c.yaw) * c.speed;
    c.x += c.vx * dt; c.z += c.vz * dt;

    resolveColliders(c, 1.22, false);
    c.x = clamp(c.x, CAR_LIMIT.minX + 1, CAR_LIMIT.maxX - 1);
    c.z = clamp(c.z, CAR_LIMIT.minZ + 1, CAR_LIMIT.maxZ - 1);

    // stuck or hopelessly lost -> re-enter the chase from a fresh street position
    const moved = Math.hypot(c.x - c.px, c.z - c.pz);
    c.px = c.x; c.pz = c.z;
    if (wantSpeed > 9 && moved < wantSpeed * dt * 0.3) c.stuckT += dt; else c.stuckT = Math.max(0, c.stuckT - dt * 2);
    if (c.stuckT > 1.6 || distP > 170) {
      const s = pickCopSpawn();
      if (s) {
        c.x = s.x; c.z = s.z; c.yaw = s.yaw; c.px = c.x; c.pz = c.z; c.speed = 10;
        setupCopNav(c, ex, ez, s); c.stuckT = 0;
      }
    }

    if (mode === 'car') {
      // ── cruiser vs Zephyr ──
      const dx = heroCar.x - c.x, dz = heroCar.z - c.z, d2 = dx * dx + dz * dz, minD = 2.65;
      if (d2 < minD * minD && d2 > 1e-6) {
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = minD - d;
        heroCar.x += nx * pen * 0.78; heroCar.z += nz * pen * 0.78;
        c.x -= nx * pen * 0.22; c.z -= nz * pen * 0.22;
        const rv = (heroCar.vx - c.vx) * nx + (heroCar.vz - c.vz) * nz;
        if (rv < -0.5) {
          const imp = -rv;
          heroCar.vx -= nx * imp * 0.85; heroCar.vz -= nz * imp * 0.85;
          c.vx += nx * imp * 0.7; c.vz += nz * imp * 0.7;
          c.speed *= 0.55;
          if (heroCar.crashCd <= 0) {
            handleCarCrash(heroCar, imp, 0.5);
            if (imp > 6) {
              c.hp -= imp > 11 ? 2 : 1;
              const beforeW = wanted;
              if (wanted < 5) raiseWanted(Math.max(1, wanted + 1));
              if (c.hp <= 0) {
                c.wrecked = true; c.wreckT = 5; c.speed = Math.max(c.speed, 9);
                if (audio) audio.play('crash', 1.3);
                UI.toast('CRUISER DISABLED — keep moving', 'gold', 2000);
              } else if (beforeW > 0 && wanted > beforeW) {
                UI.toast('CRUISER RAMMED — HEAT IS RISING', 'red', 1700);
              }
            }
          }
        }
      }
    } else {
      // ── cruiser vs player on foot ──
      if (distP < 2.3) {
        damagePlayer(12, c.x, c.z);
        if (distP > 0.05) { player.x += (dxP / distP) * 0.9; player.z += (dzP / distP) * 0.9; }
      }
      c.shootCd -= dt;
      if (distP < 26 && c.shootCd <= 0) {
        c.shootCd = 1.55 - Math.min(0.55, wanted * 0.12);
        if (audio) audio.play('shot');
        if (distP < 19) damagePlayer(4 + wanted, c.x, c.z);
      }
    }

    nearest = Math.min(nearest, distP);
    siren = Math.max(siren, clamp(1 - distP / 78, 0, 1));

    // render pose + flashing light bars
    c.group.position.set(c.x, 0, c.z);
    c.group.rotation.y = c.yaw;
    c.group.rotation.z = damp(c.group.rotation.z, clamp(-c.vx * 0.004, -0.045, 0.045), 6, dt);
    const phase = Math.floor((rt * 6 + c.flashSeed * 4) % 2) === 0;
    c.lights[0].visible = phase; c.lights[1].visible = !phase;
  }

  // ── pressure / evasion ──
  if (wanted > 0) {
    const cap = Math.min(4, wanted + 1);
    if (cops.length > cap) {
      let far = -1, farD = -1;
      for (let j = 0; j < cops.length; j++) {
        if (cops[j].wrecked) continue;
        const dd = Math.hypot(cops[j].x - ex, cops[j].z - ez);
        if (dd > farD) { farD = dd; far = j; }
      }
      if (far >= 0 && farD > 70) removeCopAt(far);
    }
    if (nearest < 26) heat = clamp(heat + (0.22 + 0.32 * (1 - nearest / 26)) * dt, 0, 1);
    else heat = Math.max(0, heat - 0.2 * dt);
    if (nearest > 40) evadeT += dt; else evadeT = Math.max(0, evadeT - dt * 0.7);
    if (evadeT > 4.0) {
      wanted = Math.max(0, wanted - 1);
      evadeT = 0; heat = Math.max(0, heat - 0.45);
      if (wanted === 0) {
        clearCops(); heat = 0;
        UI.toast('YOU LOST THE VICE PD', 'mint', 2400);
        if (audio) audio.play('cash');
      } else {
        UI.toast('VICE PD THINNING OUT — ' + wanted + ' ★ LEFT', 'mint', 2300);
        spawnCopT = 1.8;
      }
    }
  } else {
    heat = Math.max(0, heat - dt * 2);
    evadeT = 0;
  }

  if (audio) audio.setSiren(state === 'playing' ? siren : 0);
}

// ─────────────────────────────────────────────────────────────────
//  TRAFFIC — loop-following cars that brake for obstacles
// ─────────────────────────────────────────────────────────────────
function updateTraffic(dt) {
  const hx = mode === 'car' ? heroCar.x : player.x;
  const hz = mode === 'car' ? heroCar.z : player.z;
  for (const c of traffic) {
    if (c.slowT > 0) c.slowT -= dt;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = -fz, rz = fx;
    let block = false;
    // hero / player ahead?
    const hdx = hx - c.x, hdz = hz - c.z;
    const hAhead = hdx * fx + hdz * fz, hLat = hdx * rx + hdz * rz;
    if (hAhead > -0.4 && hAhead < 8.5 && Math.abs(hLat) < 2.1) block = true;
    // traffic ahead?
    if (!block) {
      for (const o of traffic) {
        if (o === c) continue;
        const ox = o.x - c.x, oz = o.z - c.z;
        const oAhead = ox * fx + oz * fz, oLat = ox * rx + oz * rz;
        if (oAhead > 0.4 && oAhead < 7.2 && Math.abs(oLat) < 1.9) { block = true; break; }
      }
    }
    if (c.slowT > 0) block = true;
    c.speed = damp(c.speed, block ? 0 : c.baseSpeed, block ? 6 : 1.5, dt);
    if (block && c.speed < 0.08) c.speed = 0;
    c.dist += c.speed * dt;
    const p = routePoint(c.route, c.dist);
    c.x = p.x; c.z = p.z;
    c.yaw = dampAngle(c.yaw, p.yaw, 6.5, dt);
    c.vx = fx * c.speed; c.vz = fz * c.speed;
    c.group.position.set(c.x, 0, c.z);
    c.group.rotation.y = c.yaw;
  }
}

// ─────────────────────────────────────────────────────────────────
//  MISSIONS — NEON RUN → HEATWAVE → FULL HEAT → FREE ROAM
// ─────────────────────────────────────────────────────────────────
function raceTarget(idx) {
  if (idx < M2_CHECKPOINTS.length) {
    const t = M2_CHECKPOINTS[idx];
    return { x: t.x, z: t.z, label: t.label, radius: 5.6 };
  }
  return { x: M2_FINISH.x, z: M2_FINISH.z, label: M2_FINISH.label, radius: 6.6 };
}

function currentTarget() {
  const inCar = mode === 'car';
  if (mission.idx === 0) {
    if (inCar) return { x: WORLD.destination.x, z: WORLD.destination.z, label: 'FLAMINGO VALET', radius: 4.8 };
    return { x: heroCar.x, z: heroCar.z, label: 'ZEPHYR GT', radius: 4.2 };
  }
  if (mission.idx === 1) {
    if (mission.step === 'run' && inCar) {
      const t = raceTarget(mission.checkpoint);
      const label = mission.checkpoint < M2_CHECKPOINTS.length ? `CP ${mission.checkpoint + 1} · ${t.label}` : t.label;
      return { x: t.x, z: t.z, label, radius: t.radius };
    }
    return { x: heroCar.x, z: heroCar.z, label: 'ZEPHYR GT', radius: 4.2 };
  }
  if (mission.idx === 2) {
    if (mission.step === 'hideout') return { x: WORLD.hideout.x, z: WORLD.hideout.z, label: 'HIDEOUT', radius: 5.8 };
    return null;
  }
  return null;
}

function currentRoute() {
  if (mission.idx === 0 && mode === 'car') return [{ x: WORLD.destination.x, z: WORLD.destination.z }];
  if (mission.idx === 1 && mission.step === 'run') {
    const rest = [];
    for (let i = mission.checkpoint; i < M2_CHECKPOINTS.length; i++) rest.push({ x: M2_CHECKPOINTS[i].x, z: M2_CHECKPOINTS[i].z });
    rest.push({ x: M2_FINISH.x, z: M2_FINISH.z });
    return rest;
  }
  if (mission.idx === 2 && mission.step === 'hideout') return [{ x: WORLD.hideout.x, z: WORLD.hideout.z }];
  return null;
}

function missionHUD() {
  if (mission.idx >= 3) {
    const all = collectedCount >= 10;
    return {
      missionNum: '★ / ★', missionTag: 'FREE ROAM', title: 'VICE CITY IS YOURS',
      objective: all ? 'All flamingos found — enjoy the night' : 'Free roam · collect the neon flamingos',
      reward: all ? '+$5,000 PAID' : '+$5,000 BONUS', extra: `${collectedCount} / 10 FOUND`,
      timerShow: false, timerPct: 100, timerLow: false,
    };
  }
  const def = MISSION_DEFS[mission.idx];
  let objective = '', extra = '', timerShow = false, timerPct = 100, timerLow = false;
  if (mission.idx === 0) {
    objective = mode === 'car' ? 'Drive to the Flamingo Hotel valet' : 'Get in the Zephyr GT';
    extra = mode === 'car' ? 'VALET · OCEAN DRIVE' : 'PRESS F TO ENTER';
  } else if (mission.idx === 1) {
    if (mission.step === 'run') {
      const t = raceTarget(mission.checkpoint);
      if (mode === 'car') {
        objective = mission.checkpoint < M2_CHECKPOINTS.length
          ? `${t.label} · checkpoint ${mission.checkpoint + 1} of 6`
          : 'Sprint to the Pier District finish line';
        extra = `${mission.checkpoint} / 6 CHECKPOINTS`;
      } else {
        objective = 'Get back in the Zephyr GT — the clock is paused';
        extra = 'CLOCK PAUSED';
      }
      timerShow = true;
      timerPct = clamp(mission.timeLeft / RACE_TIME, 0, 1) * 100;
      timerLow = mission.timeLeft < 12;
    } else {
      objective = mode === 'car' ? 'Roll out — Heatwave starts when the banner clears' : 'Get in the Zephyr GT to start Heatwave';
      extra = '6 CHECKPOINTS · 0:58';
    }
  } else if (mission.idx === 2) {
    if (mission.step === 'raise') { objective = 'Raise your wanted level — fire a shot (SPACE) or ram a cruiser'; extra = 'VICE PD · 0 ★'; }
    else if (mission.step === 'lose') { objective = 'Lose the Vice PD — outrun them until the heat bar empties'; extra = wanted + ' ★ ON YOUR TAIL'; }
    else if (mission.step === 'hideout') { objective = 'Reach the hideout on Sunset Blvd'; extra = 'SUNSET BLVD · WEST OF COLLINS'; }
    else { objective = 'Hold on — the heat is building…'; extra = 'STAND BY'; }
  }
  return {
    missionNum: `0${mission.idx + 1} / 03`, missionTag: def.tag, title: def.title,
    objective, reward: '+$' + formatMoney(def.reward), extra, timerShow, timerPct, timerLow,
  };
}

function missionSentence() {
  return missionHUD().objective;
}

function completeMission(i) {
  const def = MISSION_DEFS[i];
  cash += def.reward; UI.bumpCash(); UI.pulseCard();
  if (audio) audio.play('success');
  const subs = [
    '+$2,500 · the night is just getting started',
    '+$5,000 · six checkpoints, zero mercy',
    '+$10,000 · STORY COMPLETE — the city is yours',
  ];
  UI.showBanner(i === 2 ? 'STORY COMPLETE' : 'MISSION PASSED', def.title, subs[i], { duration: 3600 });
  UI.toast('+' + formatMoney(def.reward) + ' · ' + def.title + ' complete', 'gold', 3400);
  mission.idx = i + 1; mission.step = 'wait'; mission.delay = 3.4;
  mission.checkpoint = 0; mission.timerOn = false; mission.timeLeft = 0;
}

function failRace() {
  mission.step = 'car'; mission.checkpoint = 0; mission.timerOn = false; mission.timeLeft = 0; mission.delay = 2.8;
  UI.showBanner("TIME'S UP", 'HEATWAVE FAILED', 'Stay in the Zephyr GT and try again', { failed: true, duration: 2700 });
  if (audio) audio.play('fail');
}

function updateMissions(dt) {
  if (mission.delay > 0) {
    mission.delay -= dt;
    if (mission.delay > 0) return;
    mission.delay = 0;
    if (mission.step === 'wait') {
      if (mission.idx === 1) {
        mission.step = 'car';
        UI.toast('HEATWAVE · 6 checkpoints across Vice City — clock starts when you drive', 'gold', 3200);
      } else if (mission.idx === 2) {
        mission.step = wanted > 0 ? 'lose' : 'raise';
        UI.toast('FULL HEAT · Raise your wanted level to kick it off', 'red', 3200);
      } else if (mission.idx >= 3) {
        mission.step = 'free';
        UI.toast('Free roam unlocked — the city is yours tonight', 'mint', 2800);
      }
    }
  }
  const c = heroCar;

  // ── 01 · NEON RUN ──
  if (mission.idx === 0) {
    if (mode === 'car' && Math.hypot(c.x - WORLD.destination.x, c.z - WORLD.destination.z) < 4.8) completeMission(0);
    return;
  }

  // ── 02 · HEATWAVE ──
  if (mission.idx === 1) {
    if (mission.step === 'wait') return;
    if (mission.step === 'car') {
      if (mode === 'car') {
        mission.step = 'run'; mission.checkpoint = 0; mission.timeLeft = RACE_TIME; mission.timerOn = true;
        if (audio) audio.play('sirenBlip');
        UI.toast('HEATWAVE · 6 checkpoints · GO!', 'gold', 2200);
        UI.pulseCard();
      }
      return;
    }
    if (mission.timerOn && mode !== 'car') mission.timerOn = false;
    if (!mission.timerOn && mode === 'car') mission.timerOn = true;
    if (!mission.timerOn) return;
    mission.timeLeft -= dt;
    if (mission.timeLeft <= 0) { failRace(); return; }
    const tgt = raceTarget(mission.checkpoint);
    if (Math.hypot(c.x - tgt.x, c.z - tgt.z) < tgt.radius) {
      mission.checkpoint++;
      if (mission.checkpoint < M2_CHECKPOINTS.length) {
        cash += 150; UI.bumpCash();
        if (audio) audio.play('cash');
        UI.toast(`CHECKPOINT ${mission.checkpoint} / 6 · +$150 · NEXT: ${M2_CHECKPOINTS[mission.checkpoint].label}`, 'mint', 2000);
      } else if (mission.checkpoint === M2_CHECKPOINTS.length) {
        cash += 150; UI.bumpCash();
        if (audio) audio.play('cash');
        UI.toast('CHECKPOINT 5 / 6 · +$150 · NEXT: PIER DISTRICT FINISH', 'mint', 2200);
      } else {
        completeMission(1);
      }
    }
    return;
  }

  // ── 03 · FULL HEAT ──
  if (mission.idx === 2) {
    if (mission.step === 'wait') return;
    if (mission.step === 'raise') {
      if (wanted > 0) {
        mission.step = 'lose';
        if (audio) audio.play('sirenBlip');
        UI.toast('FULL HEAT · Lose the Vice PD — outrun them until the heat bar empties', 'red', 3600);
      }
      return;
    }
    if (mission.step === 'lose') {
      if (wanted <= 0) {
        mission.step = 'hideout';
        if (audio) audio.play('cash');
        UI.toast('HEAT CLEARED · Hideout on Sunset Blvd — get there', 'mint', 3400);
      }
      return;
    }
    if (mission.step === 'hideout') {
      const p = mode === 'car' ? c : player;
      if (Math.hypot(p.x - WORLD.hideout.x, p.z - WORLD.hideout.z) < 5.8) completeMission(2);
    }
  }
}

// ─────────────────────────────────────────────────────────────────
//  NEON FLAMINGO COLLECTIBLES
// ─────────────────────────────────────────────────────────────────
function collectFlamingo(f) {
  f.collected = true; f.group.visible = false;
  collectedCount++;
  cash += 500; UI.bumpCash();
  if (audio) audio.play('collect');
  UI.toast(`+$500 · NEON FLAMINGO ${collectedCount} / 10`, 'pink', 2400);
  if (collectedCount >= 10 && !bonusGiven) {
    bonusGiven = true; cash += 5000; UI.bumpCash();
    if (audio) { audio.play('cash'); setTimeout(() => audio.play('success'), 180); }
    UI.toast('ALL 10 NEON FLAMINGOS · BONUS +$5,000', 'gold', 4600);
  }
}

function updateCollectibles(dt) {
  const t = rt;
  const px = mode === 'car' ? heroCar.x : player.x;
  const pz = mode === 'car' ? heroCar.z : player.z;
  for (const f of flamgos) {
    if (f.collected) continue;
    f.visual.position.y = Math.sin(t * 2.1 + f.phase) * 0.2;
    f.visual.rotation.y = t * 1.25 + f.phase;
    f.ring.rotation.z = t * 0.7 + f.phase;
    const rs = 1 + Math.sin(t * 3 + f.phase) * 0.09;
    f.ring.scale.set(rs, rs, 1);
    f.glow.material.opacity = 0.45 + Math.sin(t * 2.6 + f.phase) * 0.12;
    const dx = f.x - px, dz = f.z - pz;
    if (dx * dx + dz * dz < 2.7 * 2.7) collectFlamingo(f);
  }
}

// ─────────────────────────────────────────────────────────────────
//  LIVING WORLD — sky, ocean, wheel, blimp, beacon, overlays
// ─────────────────────────────────────────────────────────────────
function updateWorldFx(dt, dtReal) {
  const t = rt;
  if (world) {
    world.sky.mat.uniforms.uTime.value = t;
    world.ocean.mat.uniforms.uTime.value = t;
    const pier = world.pier;
    if (pier) {
      pier.wheel.rotation.z += dt * 0.17;
      const a0 = pier.wheel.rotation.z, R = pier.R;
      for (const g of pier.gondolas) {
        const a = g.userData.angle + a0;
        g.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
      }
      pier.bulbsPts.material.opacity = 0.62 + Math.sin(t * 3.1) * 0.25;
    }
    const b = world.blimp;
    if (b) {
      b.position.x += dt * 2.4;
      if (b.position.x > 150) b.position.x = -150;
      b.position.y = 60 + Math.sin(t * 0.24) * 1.6 + Math.sin(t * 0.61) * 0.4;
      b.rotation.z = Math.sin(t * 0.3) * 0.025;
    }
    if (world.lamps && world.lamps.haloPoints) world.lamps.haloPoints.material.opacity = 0.5 + Math.sin(t * 1.9) * 0.06;
  }

  // 3D objective beacon
  const tgt = state === 'start' || state === 'boot' ? null : currentTarget();
  if (tgt) {
    const key = tgt.x.toFixed(1) + ',' + tgt.z.toFixed(1);
    if (key !== navTargetKey) { navTargetKey = key; navGroup.position.set(tgt.x, 0.04, tgt.z); }
    if (!navShown) { navShown = true; navGroup.visible = true; }
    navSprite.position.y = 6.6 + Math.sin(t * 2.6) * 0.42;
    const pulse = 1 + Math.sin(t * 3.2) * 0.07;
    navRing.scale.set(pulse, pulse, 1);
    navGroup.userData.inner.rotation.z = -t * 0.7;
    navRing.material.opacity = 0.65 + Math.sin(t * 4) * 0.25;
    navBeam.material.opacity = 0.06 + Math.sin(t * 2.2) * 0.025;
  } else if (navShown) {
    navShown = false; navGroup.visible = false; navTargetKey = '';
  }

  // muzzle flash lifetime
  if (muzzle && muzzle.visible && dtReal > 0) {
    muzzleT -= dtReal;
    if (muzzleT <= 0) muzzle.visible = false;
  }

  // speed-line overlay (only while driving fast)
  const fx = $('fx-speed');
  if (fx) {
    let op = 0;
    if (state === 'playing' && mode === 'car') {
      const sp = Math.abs(heroCar.speed);
      op = clamp((sp - 26) / 34, 0, 1) * 0.55 + (heroCar.boosting ? 0.32 : 0);
      if (op < 0.02) op = 0;
    }
    fx.style.opacity = op.toFixed(2);
  }
  const vig = $('fx-vignette');
  if (vig) vig.style.opacity = hurtT > 0 ? String(clamp(hurtT / 0.4, 0, 1)) : '1';
}

// ─────────────────────────────────────────────────────────────────
//  CAMERA — chase cam while driving, free orbit on foot
// ─────────────────────────────────────────────────────────────────
function attractCamera(dtReal) {
  const t = rt;
  const ang = 2.35 + Math.sin(t * 0.1) * 0.5;
  const cx = heroCar.x + Math.sin(ang) * 18;
  const cz = heroCar.z + Math.cos(ang) * 16;
  camera.position.set(cx, 5.4 + Math.sin(t * 0.17) * 0.8, cz);
  camera.lookAt(heroCar.x + 1.5, 1.5, heroCar.z - 3);
  if (Math.abs(camera.fov - 55) > 0.05) { camera.fov = 55; camera.updateProjectionMatrix(); }
}

function updateCamera(dt) {
  const driving = mode === 'car';
  const sp = clamp(Math.abs(heroCar.speed) / 55, 0, 1);

  if (driving) {
    if (!cam.dragging) {
      cam.yaw = dampAngle(cam.yaw, heroCar.yaw, 2.4 + sp * 2.6, dt);
      cam.pitch = damp(cam.pitch, 0.2 + sp * 0.06, 1.6, dt);
    }
    cam.pitch = clamp(cam.pitch, 0.07, 1.0);
  } else {
    cam.pitch = clamp(cam.pitch, 0.07, 1.02);
  }

  const baseDist = driving ? (cam.mode === 0 ? 8.4 : 12.6) : (cam.mode === 0 ? 5.2 : 7.8);
  const speedZoom = driving ? sp * 1.5 + (heroCar.boosting ? 0.7 : 0) : 0;
  const dist = Math.max(2.6, baseDist + cam.zoom + speedZoom);
  const cp = Math.cos(cam.pitch), spn = Math.sin(cam.pitch);
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);

  let tx, ty, tz;
  if (driving) { tx = heroCar.x; ty = heroCar.y + 1.35; tz = heroCar.z; }
  else { tx = player.x; ty = player.y + 1.5; tz = player.z; }

  const lookAhead = driving ? clamp(heroCar.speed * 0.16, -0.6, 5.2) : 0;
  const lookX = tx + fx * lookAhead, lookY = ty + (driving ? 0.15 : 0.05), lookZ = tz + fz * lookAhead;

  let px = tx - fx * dist * cp;
  let pz = tz - fz * dist * cp;
  let py = ty + 0.9 + dist * spn;
  py = Math.max(py, 0.55);
  // Ease the follow camera back if it drifts out over the open ocean.
  if (px > 25.5 && !(Math.abs(pz - WORLD.pier.z) < 6 && px < 63)) px = 25.5 - (px - 25.5) * 0.25;

  if (!cam.ready) {
    cam.pos.set(px, py, pz); cam.look.set(lookX, lookY, lookZ); cam.ready = true;
  } else {
    const kp = 1 - Math.exp(-(driving ? 9 : 12) * dt);
    const kl = 1 - Math.exp(-(driving ? 11 : 14) * dt);
    cam.pos.x += (px - cam.pos.x) * kp; cam.pos.y += (py - cam.pos.y) * kp; cam.pos.z += (pz - cam.pos.z) * kp;
    cam.look.x += (lookX - cam.look.x) * kl; cam.look.y += (lookY - cam.look.y) * kl; cam.look.z += (lookZ - cam.look.z) * kl;
  }

  let shx = 0, shy = 0, shz = 0;
  if (camShake > 0.001) {
    const s = camShake * 0.42;
    shx = (Math.random() - 0.5) * s; shy = (Math.random() - 0.5) * s; shz = (Math.random() - 0.5) * s;
  }
  camera.position.set(cam.pos.x + shx, cam.pos.y + shy, cam.pos.z + shz);
  camera.lookAt(cam.look.x, cam.look.y + shy * 0.4, cam.look.z);

  const targetFov = driving ? 61 + sp * 10 + (heroCar.boosting ? 5 : 0) : 58;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = damp(camera.fov, targetFov, 4, dt);
    camera.updateProjectionMatrix();
  }
}

// ─────────────────────────────────────────────────────────────────
//  HUD + MINIMAP
// ─────────────────────────────────────────────────────────────────
function locationLabel(x, z) {
  if (x > 8.2) return (x < 63 && Math.abs(z - WORLD.pier.z) < 5.2) ? 'VICE CITY PIER' : 'VICE BEACH';
  if (Math.abs(x) <= 8.2) return 'OCEAN DRIVE';
  if (Math.abs(x + 38) <= 8.5) return 'COLLINS AVE';
  let best = WORLD.crossZ[0], bd = 1e9;
  for (const cz of WORLD.crossZ) { const d = Math.abs(z - cz); if (d < bd) { bd = d; best = cz; } }
  if (bd < 9) return CROSS_NAMES[best] || 'VICE CITY';
  return 'DOWNTOWN VICE';
}

function mapState() {
  const ent = mode === 'car' ? heroCar : player;
  const tr = []; for (const c of traffic) tr.push({ x: c.x, z: c.z });
  const cp = []; for (const c of cops) cp.push({ x: c.x, z: c.z });
  const col = []; for (const f of flamgos) col.push(f.collected);
  return {
    px: ent.x, pz: ent.z, yaw: cam.yaw, mode,
    traffic: tr, cops: cp, collected: col,
    route: currentRoute(), target: currentTarget(), time: rt, landmarks: LANDMARKS,
  };
}

function updateHUD() {
  const driving = mode === 'car';
  const speed = driving ? Math.round(Math.abs(heroCar.speed) * 2.23694) : 0;
  const sp = clamp(Math.abs(heroCar.speed) / 55, 0, 1);
  const mh = missionHUD();
  const station = RADIO_STATIONS[(audio && audio.station) || 0];
  const hh = Math.floor(clockMin / 60) % 24, mm = Math.floor(clockMin % 60);

  let prompt = null;
  if (!driving && nearHeroCar()) prompt = { key: touchUI ? '⚡' : 'F', text: touchUI ? 'Tap ENTER to take the Zephyr GT' : 'Enter Zephyr GT', showKey: true };

  let gear = 'D';
  if (driving) {
    if (heroCar.speed < -0.4) gear = 'R';
    else if (Math.abs(heroCar.speed) < 0.4) gear = 'N';
  }
  let driveMode = 'CRUISE';
  if (driving) {
    if (heroCar.y > 0.3) driveMode = 'AIRBORNE';
    else if (heroCar.boosting) driveMode = 'NITRO';
    else if (heroCar.drifting) driveMode = 'DRIFT';
    else if (heroCar.offroad) driveMode = 'OFF-ROAD';
  }

  let showHeat = wanted > 0;
  let heatText = 'VICE PD TAIL';
  if (heat > 0.86) heatText = 'BOXED IN — SHAKE THEM';
  else if (evadeT > 0.4) heatText = 'LOSING THEM… ' + Math.max(0, Math.ceil(4.0 - evadeT)) + 's';

  // touch button captions
  let actionLabel = 'JUMP', actionSub = 'HOP', actionReady = false;
  if (driving) { actionLabel = 'EXIT'; actionSub = 'LEAVE CAR'; }
  else if (nearHeroCar()) { actionLabel = 'ENTER'; actionSub = 'ZEPHYR GT'; actionReady = true; }

  UI.renderHUD({
    location: locationLabel(mode === 'car' ? heroCar.x : player.x, mode === 'car' ? heroCar.z : player.z),
    clock: 'VICE CITY · ' + pad2(hh) + ':' + pad2(mm),
    health, armor,
    showHeat, heat, heatText, heatReady: evadeT > 1.4,
    wanted, wantedFlash: wantedFlashT > 0,
    cash: formatMoney(cash),
    flamingos: collectedCount + ' / 10',
    missionNum: mh.missionNum, missionTag: mh.missionTag, title: mh.title, objective: mh.objective,
    reward: mh.reward, extra: mh.extra, timerShow: mh.timerShow, timerPct: mh.timerPct, timerLow: mh.timerLow,
    speed: String(speed), gear, driveMode, rpm: 8 + sp * 92, nitro: heroCar.nitro, boosting: driving && heroCar.boosting,
    prompt,
    radio: station, muted: !!(audio && !audio.musicOn),
    touch: touchUI,
    actionLabel, actionSub, actionReady,
    gasLabel: driving ? 'GAS' : 'RUN', gasSub: '▴', altSub: driving ? 'DRIFT' : 'FIRE', altLabel: driving ? '↯' : '✦',
  });

  if (minimapCanvas) {
    miniTick++;
    if (!touchUI || (miniTick & 1) === 0) drawMinimap(minimapCanvas, mapState());
  }
}

// ─────────────────────────────────────────────────────────────────
//  SIMULATION STEP
// ─────────────────────────────────────────────────────────────────
function update(dt) {
  if (fireCd > 0) fireCd -= dt;
  if (shootHeatCd > 0) shootHeatCd -= dt;
  if (invulnT > 0) invulnT -= dt;
  if (hurtT > 0) hurtT -= dt;
  if (wantedFlashT > 0) wantedFlashT -= dt;
  if (camShake > 0) camShake = Math.max(0, camShake - dt * 1.6);

  if (mode === 'car') updateHeroCar(dt); else updateFoot(dt);
  updateTraffic(dt);
  updateCops(dt);
  updateMissions(dt);
  updateCollectibles(dt);
  updateCamera(dt);
  updateHUD();

  if (audio) {
    if (mode === 'car') {
      const sp = clamp(Math.abs(heroCar.speed) / 55, 0, 1);
      const thr = (keys.has('KeyW') || keys.has('ArrowUp') || touch.gas) ? 1 : 0;
      audio.setEngine(true, sp, thr, heroCar.boosting ? 1 : 0, heroCar.offroad);
      audio.setSkid(heroCar.drifting ? clamp(Math.abs(heroCar.slip) / 8 + 0.4, 0, 1) : 0);
    } else {
      audio.setEngine(false);
      audio.setSkid(0);
    }
  }
}

// ─────────────────────────────────────────────────────────────────
//  MAIN LOOP
// ─────────────────────────────────────────────────────────────────
let lastAttractRender = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (!lastFrame) lastFrame = now;
  const dtRaw = Math.min(0.05, Math.max(0.0005, (now - lastFrame) / 1000));
  lastFrame = now;
  rt += dtRaw;

  if (!renderer || !scene || !camera || state === 'boot') return;

  if (state === 'playing') {
    const dt = Math.min(0.033, dtRaw);
    time += dt;
    clockMin = (clockMin + dt * 0.45) % 1440;
    update(dt);
    updateWorldFx(dtRaw, dtRaw);
  } else if (state === 'start') {
    // Attract mode: keep the living city ticking, render at a relaxed rate behind the title art.
    updateWorldFx(dtRaw, dtRaw);
    attractCamera(dtRaw);
    if (now - lastAttractRender < 90) return;
    lastAttractRender = now;
  } else {
    updateWorldFx(0, dtRaw);
    if (state === 'map') {
      bigMapTick -= dtRaw;
      if (bigMapTick <= 0) { bigMapTick = 0.16; drawBigMap(bigMapCanvas, mapState()); }
    }
  }
  renderer.render(scene, camera);
}

// ─────────────────────────────────────────────────────────────────
//  BOOT
// ─────────────────────────────────────────────────────────────────
async function boot() {
  UI.initUI();
  setupRenderer();
  minimapCanvas = $('minimap');
  bigMapCanvas = $('bigMap');
  audio = new GameAudio();
  touchUI = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    || (navigator.maxTouchPoints > 0 && Math.min(window.innerWidth, window.innerHeight) < 860);

  const setProgress = (p, text) => {
    const bar = $('loadProgress'), st = $('loadStatus');
    if (bar) bar.style.width = Math.round(p * 100) + '%';
    if (st && text) st.textContent = text;
  };
  setProgress(0.04, 'WAKING UP VICE CITY…');

  const keyart = await loadImage('assets/keyart.jpg');
  try {
    world = await buildWorld(scene, renderer, keyart, (p, label) => setProgress(0.04 + p * 0.88, label));
  } catch (err) {
    console.error('World build failed', err);
    setProgress(1, 'THE CITY FAILED TO LOAD — ' + (err && err.message ? err.message : err));
    return;
  }

  setProgress(0.94, 'STOCKING THE NEON FLAMINGOS…');
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  flamgos = buildCollectibles(scene);

  setProgress(0.97, 'PARKING THE ZEPHYR GT…');
  buildHeroCar();
  buildPlayerMesh();
  buildNavMarker();
  buildMuzzle();
  buildTraffic();

  setupInput();
  setupTouch();
  setupUiEvents();
  syncRunButtons();

  cam.yaw = Math.PI; cam.ready = false;
  attractCamera(0);
  updateWorldFx(0, 0);

  setProgress(1, 'VICE CITY IS READY');
  if (new URLSearchParams(location.search).has('debug')) {
    window.__vice = {
      get state() { return state; }, get mode() { return mode; },
      get heroCar() { return heroCar; }, get player() { return player; },
      get mission() { return mission; }, get wanted() { return wanted; }, get cash() { return cash; },
      get health() { return health; }, get flamgos() { return flamgos; }, get cops() { return cops; },
      get traffic() { return traffic; }, get touchUI() { return touchUI; },
      get cam() { return cam; }, renderer, scene, camera, world,
      startGame, restartRun, pauseGame, resumeGame, openMap, closeMap, enterCar, exitCar, toggleVehicle,
      raiseWanted, clearCops, completeMission, collectFlamingo, nextStation, fireGun, damagePlayer,
      setTouch(v) { touchUI = !!v; refreshTouchUI(); },
      setWanted(n) { wanted = Math.max(0, Math.min(5, n | 0)); evadeT = 0; },
      setCash(n) { cash = n; },
      key(code, down) { if (down) keys.add(code); else keys.delete(code); },
      step(dt) { if (state === 'playing') { update(dt); updateWorldFx(dt, dt); } },
      teleport(x, z, yaw = heroCar.yaw) {
        Object.assign(heroCar, { x, z, yaw, vx: 0, vz: 0, speed: 0, y: 0, vy: 0, onRamp: false });
        syncHeroMesh(0); cam.yaw = yaw;
        if (mode === 'foot') { Object.assign(player, { x: x + 1.9, z, y: 0.02 }); syncFootMesh(); }
      },
    };
  }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  document.body.classList.add('loaded');
  state = 'start';
  // Warm up the renderer with one frame of the attract view before the title screen lifts.
  renderer.render(scene, camera);
  requestAnimationFrame((t) => { lastFrame = t; requestAnimationFrame(frame); });
}

boot();
