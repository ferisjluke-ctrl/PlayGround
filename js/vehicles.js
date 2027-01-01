import * as THREE from 'three';
import { GeoBuilder, glowSprite, glowTexture, shadowTexture, makeSignTexture } from './utils.js';

// Materials shared by every vehicle mesh (geometry carries vertex colours).
const LAMBERT = new THREE.MeshLambertMaterial({ vertexColors: true });
const BASIC = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

let _shadowMat = null;
function blobShadow(w, l) {
  if (!_shadowMat) _shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.8 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), _shadowMat);
  m.rotation.x = -Math.PI / 2; m.position.y = 0.04; m.renderOrder = 2;
  return m;
}

function addWheel(L, E, x, z, r, w, rimColor = '#d6d0ef', hubColor = '#ff2e93', spokes = false) {
  const tyre = new THREE.CylinderGeometry(r, r, w, 14);
  L.addGeometry(tyre, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, r, z), '#0d0c1b'); tyre.dispose();
  const rim = new THREE.CylinderGeometry(r * 0.64, r * 0.64, w + 0.025, 10);
  L.addGeometry(rim, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, r, z), rimColor); rim.dispose();
  if (spokes) {
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.BoxGeometry(w + 0.05, r * 1.24, 0.055);
      const m = new THREE.Matrix4().makeRotationX(i * Math.PI / 3).setPosition(x, r, z);
      L.addGeometry(sp, m, '#2a2648'); sp.dispose();
    }
  }
  const hub = new THREE.CylinderGeometry(r * 0.23, r * 0.23, w + 0.045, 8);
  E.addGeometry(hub, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, r, z), hubColor); hub.dispose();
}

// ─────────────────────────────────────────────────────────────────
//  HERO CAR — Zephyr GT (pearl wedge supercar with pink/cyan trim)
// ─────────────────────────────────────────────────────────────────
function buildHero() {
  const L = new GeoBuilder(), E = new GeoBuilder();
  const pearl = '#f1ecff', pearl2 = '#ded6f6', dark = '#16142f', pink = '#ff2e93', cyan = '#2ff3ff', glass = '#151433';
  // tub + rocker
  L.addBox(0, 0.5, 0, 1.9, 0.38, 4.36, pearl);
  L.addBox(0, 0.29, 0, 1.94, 0.15, 3.92, dark);
  // nose, front lip, hood
  L.addBox(0, 0.45, 2.06, 1.84, 0.26, 0.46, pearl);
  L.addBox(0, 0.255, 2.24, 1.94, 0.075, 0.3, dark);
  L.addBox(0, 0.715, 1.28, 1.8, 0.075, 1.78, pearl);
  L.addBox(0, 0.6, 2.265, 1.18, 0.15, 0.06, '#100e26');
  E.addBox(0, 0.66, 2.3, 0.24, 0.045, 0.02, cyan);
  // hood power bulges
  L.addBox(0.68, 0.76, 1.28, 0.3, 0.035, 1.6, pearl2);
  L.addBox(-0.68, 0.76, 1.28, 0.3, 0.035, 1.6, pearl2);
  // cabin base
  L.addBox(0, 0.82, -0.32, 1.66, 0.24, 1.9, pearl);
  // glass canopy
  let g = new THREE.BoxGeometry(1.42, 0.05, 0.88);
  L.addGeometry(g, new THREE.Matrix4().makeRotationX(0.95).setPosition(0, 1.02, 0.42), glass); g.dispose();
  L.addBox(0, 1.335, -0.32, 1.3, 0.07, 1.0, glass);
  g = new THREE.BoxGeometry(1.4, 0.05, 0.9);
  L.addGeometry(g, new THREE.Matrix4().makeRotationX(-0.85).setPosition(0, 1.08, -1.04), glass); g.dispose();
  // roof rails & pillars
  L.addBox(0.68, 1.335, -0.32, 0.12, 0.09, 1.05, pearl);
  L.addBox(-0.68, 1.335, -0.32, 0.12, 0.09, 1.05, pearl);
  for (const sx of [-1, 1]) {
    let pg = new THREE.BoxGeometry(0.09, 0.06, 0.92);
    L.addGeometry(pg, new THREE.Matrix4().makeRotationX(0.95).setPosition(sx * 0.69, 1.02, 0.42), pearl); pg.dispose();
    pg = new THREE.BoxGeometry(0.09, 0.06, 0.94);
    L.addGeometry(pg, new THREE.Matrix4().makeRotationX(-0.85).setPosition(sx * 0.68, 1.08, -1.04), pearl); pg.dispose();
    L.addBox(sx * 0.7, 1.07, -0.34, 0.05, 0.38, 0.11, pearl);
    L.addBox(sx * 0.705, 1.07, -0.34, 0.052, 0.3, 1.0, glass);
  }
  // rear deck + stripes
  L.addBox(0, 0.79, -1.63, 1.84, 0.14, 1.1, pearl);
  L.addBox(0, 0.47, -2.23, 1.86, 0.26, 0.14, dark);
  L.addBox(0, 0.88, -1.64, 1.5, 0.035, 0.9, pearl2);
  // racing stripes
  E.addBox(0, 0.758, 1.3, 0.3, 0.012, 1.62, pink);
  E.addBox(0, 1.378, -0.32, 0.26, 0.012, 0.9, pink);
  E.addBox(0, 0.958, -1.52, 0.3, 0.012, 0.85, pink);
  // side neon blades + rocker glow
  for (const sx of [-1, 1]) {
    E.addBox(sx * 0.958, 0.56, -0.05, 0.012, 0.055, 2.7, pink);
    E.addBox(sx * 0.978, 0.45, -0.05, 0.012, 0.03, 2.1, cyan);
    // side intake
    L.addBox(sx * 0.93, 0.7, -0.95, 0.06, 0.2, 0.6, dark);
  }
  // splitter, diffuser fins, exhausts
  L.addBox(0, 0.2, 2.1, 1.88, 0.05, 0.42, dark);
  for (const dx of [-0.55, -0.2, 0.2, 0.55]) L.addBox(dx, 0.29, -2.17, 0.06, 0.16, 0.26, dark);
  E.addBox(0.42, 0.35, -2.26, 0.2, 0.075, 0.06, '#ffb469');
  E.addBox(-0.42, 0.35, -2.26, 0.2, 0.075, 0.06, '#ffb469');
  // headlights + DRLs
  for (const sx of [-1, 1]) {
    L.addBox(sx * 0.64, 0.67, 2.24, 0.48, 0.13, 0.08, '#221f46');
    E.addBox(sx * 0.64, 0.67, 2.275, 0.42, 0.085, 0.035, '#fff7d9');
    E.addBox(sx * 0.64, 0.595, 2.285, 0.4, 0.024, 0.024, cyan);
    E.addBox(sx * 0.92, 0.62, 2.2, 0.06, 0.06, 0.1, '#ffb14d');
  }
  // tail light bar
  L.addBox(0, 0.76, -2.2, 1.72, 0.16, 0.06, '#241733');
  E.addBox(0, 0.77, -2.235, 1.56, 0.075, 0.03, '#ff2e57');
  E.addBox(0.76, 0.77, -2.23, 0.2, 0.15, 0.035, '#ff4d6a');
  E.addBox(-0.76, 0.77, -2.23, 0.2, 0.15, 0.035, '#ff4d6a');
  // mirrors
  for (const sx of [-1, 1]) {
    L.addBox(sx * 1.0, 0.95, 0.42, 0.24, 0.085, 0.16, pearl);
    E.addBox(sx * 1.1, 0.95, 0.5, 0.02, 0.05, 0.06, cyan);
  }
  // spoiler
  L.addBox(0.62, 1.01, -1.98, 0.08, 0.34, 0.16, dark);
  L.addBox(-0.62, 1.01, -1.98, 0.08, 0.34, 0.16, dark);
  L.addBox(0, 1.2, -2.02, 1.86, 0.065, 0.44, '#221c44');
  E.addBox(0, 1.238, -2.02, 1.7, 0.012, 0.16, pink);
  E.addBox(0.92, 1.24, -2.02, 0.045, 0.13, 0.48, pink);
  E.addBox(-0.92, 1.24, -2.02, 0.045, 0.13, 0.48, pink);
  // wheels (spoked)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addWheel(L, E, sx * 0.9, sz * 1.42, 0.39, 0.3, '#e2dcff', pink, true);
  // brake calipers hint
  E.addBox(0.75, 0.4, 1.44, 0.03, 0.18, 0.2, cyan);
  E.addBox(-0.75, 0.4, 1.44, 0.03, 0.18, 0.2, cyan);

  const G = new THREE.Group();
  G.add(new THREE.Mesh(L.build(), LAMBERT));
  G.add(new THREE.Mesh(E.build(), BASIC));
  G.add(blobShadow(3.6, 6.0));
  // underglow
  const ug = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.6), new THREE.MeshBasicMaterial({ map: glowTexture(), color: pink, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  ug.rotation.x = -Math.PI / 2; ug.position.y = 0.03; ug.renderOrder = 1; G.add(ug);
  // glow sprites
  for (const sx of [-1, 1]) { const s = glowSprite('#fff0c2', 2.1, 0.8); s.position.set(sx * 0.64, 0.67, 2.34); G.add(s); }
  const tg = glowSprite('#ff2e57', 2.2, 0.65); tg.position.set(0, 0.77, -2.28); G.add(tg);
  const ugGlow = glowSprite(pink, 7.5, 0.22); ugGlow.position.set(0, 0.35, 0); G.add(ugGlow);
  return { group: G, dims: { len: 4.6, width: 1.98, wheelR: 0.39, wheelBase: 2.84, frontZ: 2.3, radius: 1.12 }, underglow: ug, tailGlow: tg, headSprites: G.children.filter(c => c.isSprite) };
}

// ─────────────────────────────────────────────────────────────────
//  SEDAN (also taxi + police base)
// ─────────────────────────────────────────────────────────────────
function buildSedan(opts = {}) {
  const L = new GeoBuilder(), E = new GeoBuilder();
  const body = opts.body || '#ff6b9d';
  const dark = '#14122c', glass = '#191737';
  const w = 1.82, hw = w / 2, r = 0.34;
  L.addBox(0, 0.58, 0, w, 0.58, 4.36, body);
  L.addBox(0, 0.34, 0, w + 0.03, 0.14, 3.95, dark);
  L.addBox(0, 0.9, 1.32, w * 0.92, 0.1, 1.32, body);
  L.addBox(0, 0.9, -1.52, w * 0.92, 0.1, 1.08, body);
  L.addBox(0, 1.02, -0.14, w * 0.86, 0.26, 2.05, body);
  // roof
  const roofCol = opts.roof || body;
  L.addBox(0, 1.455, -0.22, w * 0.78, 0.08, 1.46, roofCol);
  // glass
  L.addBox(hw * 0.865, 1.24, -0.2, 0.04, 0.38, 1.5, glass);
  L.addBox(-hw * 0.865, 1.24, -0.2, 0.04, 0.38, 1.5, glass);
  let g = new THREE.BoxGeometry(w * 0.8, 0.05, 0.8);
  L.addGeometry(g, new THREE.Matrix4().makeRotationX(0.78).setPosition(0, 1.2, 0.72), glass); g.dispose();
  g = new THREE.BoxGeometry(w * 0.8, 0.05, 0.72);
  L.addGeometry(g, new THREE.Matrix4().makeRotationX(-0.72).setPosition(0, 1.21, -1.06), glass); g.dispose();
  for (const sx of [-1, 1]) L.addBox(sx * hw * 0.86, 1.255, -0.2, 0.055, 0.42, 0.1, roofCol);
  // bumpers, grille
  L.addBox(0, 0.45, 2.19, w + 0.02, 0.27, 0.2, dark);
  L.addBox(0, 0.45, -2.19, w + 0.02, 0.27, 0.2, dark);
  L.addBox(0, 0.72, 2.195, 0.86, 0.15, 0.06, '#0c0b1d');
  // lights
  for (const sx of [-1, 1]) {
    E.addBox(sx * 0.6, 0.77, 2.21, 0.34, 0.13, 0.05, '#fff3cf');
    E.addBox(sx * 0.6, 0.8, -2.21, 0.38, 0.12, 0.05, '#ff304e');
    L.addBox(sx * 0.6, 0.8, 0.7, 0.16, 0.07, 0.12, body); // mirrors
  }
  // wheels
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addWheel(L, E, sx * (hw - 0.06), sz * 1.33, r, 0.24, '#c9c3e6', '#ff2e93');

  if (opts.taxi) {
    // roof sign + checker band
    L.addBox(0, 1.53, -0.2, 0.5, 0.08, 0.2, dark);
    E.addBox(0, 1.64, -0.2, 0.62, 0.17, 0.23, '#fff2a8');
    for (let i = 0; i < 10; i++) {
      const z = -1.0 + i * 0.22, c = i % 2 ? '#17142e' : '#fff5fb';
      for (const sx of [-1, 1]) L.addBox(sx * (hw + 0.008), 0.62, z, 0.02, 0.16, 0.2, c);
    }
    E.addBox(0, 0.955, 1.32, 0.26, 0.012, 1.3, '#17142e');
  }
  if (opts.stripe) {
    E.addBox(0, 0.938, 1.32, 0.26, 0.012, 1.3, opts.stripe);
    E.addBox(0, 1.5, -0.22, 0.24, 0.012, 1.46, opts.stripe);
    E.addBox(0, 0.955, -1.52, 0.26, 0.012, 1.08, opts.stripe);
    for (const sx of [-1, 1]) E.addBox(sx * (hw + 0.012), 0.62, 0, 0.012, 0.07, 2.5, opts.stripe);
  }
  if (opts.police) {
    for (const sx of [-1, 1]) {
      L.addBox(sx * (hw + 0.006), 0.68, 0.1, 0.02, 0.52, 1.72, '#f5f2ff');
      E.addBox(sx * (hw + 0.02), 0.52, 0.1, 0.012, 0.06, 1.9, '#2ff3ff');
    }
    // push bar
    L.addBox(0, 0.6, 2.35, 1.1, 0.08, 0.08, '#20203a');
    L.addBox(0.42, 0.6, 2.33, 0.08, 0.34, 0.08, '#20203a');
    L.addBox(-0.42, 0.6, 2.33, 0.08, 0.34, 0.08, '#20203a');
  }

  const G = new THREE.Group();
  G.add(new THREE.Mesh(L.build(), LAMBERT));
  G.add(new THREE.Mesh(E.build(), BASIC));
  G.add(blobShadow(3.3, 5.6));

  if (opts.police) {
    // light bar with independent red/blue materials for the flash pattern
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.07, 0.3), new THREE.MeshLambertMaterial({ color: '#141226' }));
    barBase.position.set(0, 1.52, -0.2); G.add(barBase);
    const redMat = new THREE.MeshBasicMaterial({ color: '#ff2e50', toneMapped: false });
    const blueMat = new THREE.MeshBasicMaterial({ color: '#2f7bff', toneMapped: false });
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.24), redMat); red.position.set(-0.28, 1.61, -0.2); G.add(red);
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.24), blueMat); blue.position.set(0.28, 1.61, -0.2); G.add(blue);
    G.userData.lightbar = { redMat, blueMat };
    // VICE PD door decal
    if (!_policeSign || !_policeSign.texture) {
      _policeSign = makeSignTexture('VICE PD', { color: '#2ff3ff', fill: '#f6fdff', fontSize: 96, pad: 18, plaque: false, border: false, width: 512, height: 128 });
      _policeSign.texture.needsUpdate = true;
    }
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: _policeSign.texture, transparent: true, depthWrite: false, toneMapped: false }));
      m.position.set(sx * (hw + 0.035), 0.7, 0.1); m.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      G.add(m);
    }
    // roof number and antenna
    const ant = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.55, 0.03), new THREE.MeshLambertMaterial({ color: '#d7d2ef' }));
    ant.position.set(-0.55, 1.74, -1.0); G.add(ant);
  }
  return { group: G, dims: { len: 4.4, width: 1.84, wheelR: r, wheelBase: 2.66, frontZ: 2.2, radius: 1.1 } };
}
let _policeSign = null;

// ─────────────────────────────────────────────────────────────────
//  SUV
// ─────────────────────────────────────────────────────────────────
function buildSUV(opts = {}) {
  const L = new GeoBuilder(), E = new GeoBuilder();
  const body = opts.body || '#7de3ff';
  const roofCol = opts.roof || '#f2eefc';
  const dark = '#14122c', glass = '#17163a';
  const w = 1.94, hw = w / 2, r = 0.39;
  L.addBox(0, 0.7, 0, w, 0.72, 4.58, body);
  L.addBox(0, 0.4, 0, w + 0.03, 0.2, 4.2, dark);
  L.addBox(0, 1.12, 1.42, w * 0.94, 0.16, 1.32, body);
  L.addBox(0, 1.42, -0.36, w * 0.93, 0.68, 2.62, body);
  L.addBox(0, 1.79, -0.36, w * 0.88, 0.08, 2.42, roofCol);
  // glass
  for (const sx of [-1, 1]) {
    L.addBox(sx * (hw * 0.935 + 0.012), 1.48, -0.36, 0.04, 0.42, 2.18, glass);
    L.addBox(sx * (hw * 0.935 + 0.03), 1.48, -0.2, 0.06, 0.46, 0.12, body);
    L.addBox(sx * (hw * 0.935 + 0.03), 1.48, -1.1, 0.06, 0.46, 0.1, body);
  }
  let g = new THREE.BoxGeometry(w * 0.84, 0.05, 0.5);
  L.addGeometry(g, new THREE.Matrix4().makeRotationX(0.52).setPosition(0, 1.42, 0.96), glass); g.dispose();
  L.addBox(0, 1.46, -1.69, w * 0.82, 0.42, 0.05, glass);
  // cladding bumpers + arches
  L.addBox(0, 0.58, 2.32, w + 0.04, 0.34, 0.24, dark);
  L.addBox(0, 0.58, -2.32, w + 0.04, 0.34, 0.24, dark);
  L.addBox(0, 0.7, 2.36, w * 0.86, 0.1, 0.1, '#c9c4df'); // chrome bar
  // grille + lights
  L.addBox(0, 0.98, 2.335, 1.0, 0.2, 0.06, '#0e0d20');
  for (const sx of [-1, 1]) {
    E.addBox(sx * 0.68, 1.0, 2.35, 0.36, 0.15, 0.05, '#fff3cf');
    E.addBox(sx * 0.78, 1.12, -2.36, 0.18, 0.34, 0.05, '#ff304e');
    L.addBox(sx * (hw + 0.09), 1.24, 0.74, 0.18, 0.1, 0.13, body);
    // roof rails
    L.addBox(sx * 0.72, 1.87, -0.36, 0.06, 0.06, 2.1, dark);
  }
  // tailgate spare wheel + rear glass wiper + license
  const spare = new THREE.CylinderGeometry(0.37, 0.37, 0.2, 12);
  L.addGeometry(spare, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 1.02, -2.42), '#101020'); spare.dispose();
  const spareRim = new THREE.CylinderGeometry(0.2, 0.2, 0.215, 8);
  L.addGeometry(spareRim, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 1.02, -2.43), '#cfc9e8'); spareRim.dispose();
  L.addBox(0, 0.72, -2.455, 0.52, 0.16, 0.03, '#f4f0ff');
  // roof box on some
  if (opts.box) {
    L.addBox(0, 2.0, -0.6, 1.1, 0.26, 1.6, '#2a2650');
    L.addBox(0, 2.15, -0.6, 1.14, 0.05, 1.64, '#ff4fa3');
    E.addBox(0, 2.185, -0.6, 0.5, 0.012, 1.2, '#2ff3ff');
  }
  if (opts.stripe) for (const sx of [-1, 1]) E.addBox(sx * (hw + 0.012), 0.62, 0, 0.012, 0.08, 2.8, opts.stripe);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addWheel(L, E, sx * 0.9, sz * 1.46, r, 0.28, '#d3cdea', '#ff2e93');

  const G = new THREE.Group();
  G.add(new THREE.Mesh(L.build(), LAMBERT));
  G.add(new THREE.Mesh(E.build(), BASIC));
  G.add(blobShadow(3.5, 6.1));
  return { group: G, dims: { len: 4.72, width: 1.96, wheelR: r, wheelBase: 2.92, frontZ: 2.35, radius: 1.16 } };
}

// ─────────────────────────────────────────────────────────────────
//  VAN
// ─────────────────────────────────────────────────────────────────
function buildVan(opts = {}) {
  const L = new GeoBuilder(), E = new GeoBuilder();
  const body = opts.body || '#f4f0ff';
  const dark = '#15132d', glass = '#18173a';
  const w = 2.0, hw = w / 2, r = 0.37;
  L.addBox(0, 0.84, 0, w, 1.02, 4.94, body);
  L.addBox(0, 1.62, -0.56, w, 0.72, 3.52, body);
  L.addBox(0, 2.0, -0.56, w - 0.08, 0.06, 3.44, opts.roof || '#e9e4f8');
  L.addBox(0, 0.42, 0, w + 0.03, 0.2, 4.5, dark);
  // cab nose
  L.addBox(0, 0.96, 2.2, w - 0.06, 0.42, 0.62, body);
  let g = new THREE.BoxGeometry(w * 0.9, 0.05, 0.62);
  L.addGeometry(g, new THREE.Matrix4().makeRotationX(0.42).setPosition(0, 1.48, 1.42), glass); g.dispose();
  for (const sx of [-1, 1]) {
    L.addBox(sx * (hw + 0.004), 1.6, 1.02, 0.04, 0.46, 0.86, glass);
    L.addBox(sx * (hw + 0.006), 1.06, -0.55, 0.025, 0.2, 3.2, opts.stripe || '#ff2e93');
    E.addBox(sx * (hw + 0.02), 0.66, 0.4, 0.012, 0.05, 3.6, '#2ff3ff');
  }
  // roof vent + rear ladder
  L.addBox(0, 2.1, 0.2, 0.7, 0.14, 0.7, '#dcd6ef');
  L.addBox(0.55, 1.3, -2.34, 0.06, 1.5, 0.06, '#c9c3e2');
  L.addBox(-0.55, 1.3, -2.34, 0.06, 1.5, 0.06, '#c9c3e2');
  // bumpers, grille, lights
  L.addBox(0, 0.52, 2.53, w + 0.04, 0.3, 0.22, dark);
  L.addBox(0, 0.52, -2.53, w + 0.04, 0.3, 0.22, dark);
  L.addBox(0, 0.92, 2.52, 1.0, 0.18, 0.05, '#0e0d20');
  L.addBox(0, 1.5, -2.345, w * 0.72, 0.5, 0.05, glass);
  for (const sx of [-1, 1]) {
    E.addBox(sx * 0.7, 0.98, 2.54, 0.34, 0.16, 0.05, '#fff3cf');
    E.addBox(sx * 0.8, 1.12, -2.49, 0.16, 0.4, 0.05, '#ff304e');
    L.addBox(sx * (hw + 0.1), 1.42, 1.35, 0.2, 0.14, 0.14, body);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addWheel(L, E, sx * 0.91, sz * 1.54, r, 0.26, '#cfc9e8', '#2ff3ff');

  const G = new THREE.Group();
  G.add(new THREE.Mesh(L.build(), LAMBERT));
  G.add(new THREE.Mesh(E.build(), BASIC));
  G.add(blobShadow(3.6, 6.4));
  return { group: G, dims: { len: 5.08, width: 2.02, wheelR: r, wheelBase: 3.08, frontZ: 2.56, radius: 1.24 } };
}

/**
 * Build a complete vehicle.
 * kind: 'hero' | 'sedan' | 'suv' | 'van' | 'taxi' | 'police'
 * Returns { group, dims, ...extras }.
 */
export function buildVehicle(kind = 'sedan', opts = {}) {
  let v;
  switch (kind) {
    case 'hero': v = buildHero(); break;
    case 'suv': v = buildSUV(opts); break;
    case 'van': v = buildVan(opts); break;
    case 'taxi': v = buildSedan({ ...opts, body: '#ffd23f', roof: '#ffd23f', taxi: true }); break;
    case 'police': v = buildSedan({ ...opts, body: '#1b284f', roof: '#f3f0fb', police: true }); break;
    default: v = buildSedan(opts);
  }
  v.group.userData.vehicle = v;
  return v;
}

export const TRAFFIC_COLORS = ['#ff6b9d', '#7de3ff', '#ffd166', '#b18cff', '#ff9d6b', '#9df5d0', '#ff5a5a', '#6f8cff', '#f6a8ff', '#ffe9c4'];
