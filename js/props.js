import * as THREE from 'three';
import { WORLD, COLLECTIBLE_POS, STUNTS } from './constants.js';
import { col, makeCanvas, makeSignTexture, makeSignPlane, glowTexture, glowSprite } from './utils.js';

function shade(color, k) { return col(color).clone().multiplyScalar(k); }

function beam(B, a, b, thickness, color, depth = null) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  const g = new THREE.BoxGeometry(thickness, len, depth || thickness);
  B.addGeometry(g, m, color, 1); g.dispose();
}

// ─────────────────────────────────────────────────────────────────
//  STREET LAMPS
// ─────────────────────────────────────────────────────────────────
export function buildStreetLamps(ctx) {
  const { B, G, scene } = ctx;
  const lamps = [];
  const nearCross = (z, pad) => WORLD.crossZ.some(c => Math.abs(z - c) < pad);
  for (const [x, dir] of [[-5.72, 1], [5.72, -1]]) {
    let n = 0;
    for (let z = -156.5; z <= 164; z += 22.8) {
      if (nearCross(z, 7.2)) continue;
      lamps.push({ x, z, dir, warm: n % 2 === 0 }); n++;
    }
  }
  for (const [x, dir] of [[-43.72, 1], [-32.28, -1]]) {
    let n = 0;
    for (let z = -160; z <= 164; z += 25.2) {
      if (nearCross(z, 7.4)) continue;
      lamps.push({ x, z, dir, warm: n % 2 === 0 }); n++;
    }
  }
  const pos = [], colors = [];
  for (const l of lamps) {
    // base + slim pole
    B.addCylinder(l.x, 0.28, l.z, 0.2, 0.28, 0.56, 8, '#221b36');
    B.addBox(l.x, 2.95, l.z, 0.13, 5.34, 0.13, '#26203d');
    B.addBox(l.x + l.dir * 0.14, 5.42, l.z, 0.22, 0.16, 0.22, '#2f2849');
    // arm arcs toward the road
    B.addBox(l.x + l.dir * 0.48, 5.58, l.z, 0.96, 0.09, 0.11, '#26203d');
    const hx = l.x + l.dir * 0.92, hy = 5.34;
    B.addCylinder(hx, 5.52, l.z, 0.17, 0.25, 0.22, 10, '#2f2849');
    const bulb = new THREE.IcosahedronGeometry(0.22, 1);
    G.addGeometry(bulb, new THREE.Matrix4().makeTranslation(hx, hy - 0.14, l.z), l.warm ? '#ffe1a6' : '#ffb3d9');
    bulb.dispose();
    pos.push(hx, hy - 0.12, l.z);
    const c = l.warm ? [1.0, 0.78, 0.55] : [1.0, 0.55, 0.78];
    colors.push(...c);
  }
  // Additive halo points for the bulbs
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({ map: glowTexture(), size: 6.2, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
  return { lamps, haloPoints: pts };
}

// ─────────────────────────────────────────────────────────────────
//  LIFEGUARD HUTS & BEACH DRESSING
// ─────────────────────────────────────────────────────────────────
function addLifeguard(ctx, h, idx) {
  const { B, G, colliders } = ctx;
  const { x, z, body, roof, accent } = h;
  // stilts
  for (const sx of [-1.08, 1.08]) for (const sz of [-1.08, 1.08]) B.addBox(x + sx, 1.12, z + sz, 0.22, 2.24, 0.22, '#eadfce');
  // cross braces
  B.addBox(x, 0.72, z - 1.08, 2.6, 0.12, 0.12, '#d6c5b1', 0, 1);
  // deck
  B.addBox(x, 1.32, z, 3.3, 0.22, 3.3, '#f2e7d8');
  B.addBox(x, 1.2, z, 2.6, 0.12, 2.6, shade(body, 0.62));
  // cabin
  B.addBox(x, 2.85, z, 2.66, 2.6, 2.72, body, 0, 1);
  B.addBox(x, 4.16, z, 2.95, 0.16, 3.0, '#fff2df', 0, 1);
  // windows
  const oceanX = x + 1.36, westX = x - 1.36;
  G.addBox(oceanX, 3.08, z, 0.08, 1.24, 1.62, shade('#ffe3a8', 0.95));
  B.addBox(oceanX + 0.02, 2.4, z, 0.12, 0.14, 1.86, '#f7e8d4');
  B.addBox(oceanX + 0.02, 3.76, z, 0.12, 0.14, 1.86, '#f7e8d4');
  G.addBox(westX, 3.08, z, 0.08, 1.24, 1.62, shade('#bff4ff', 0.9));
  // roof pyramid
  const cone = new THREE.ConeGeometry(2.52, 1.42, 4, 1);
  const m = new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(x, 4.94, z);
  B.addGeometry(cone, m, roof, 1); cone.dispose();
  G.addBox(x, 4.2, z + 1.5, 2.92, 0.075, 0.075, accent);
  G.addBox(x, 4.2, z - 1.5, 2.92, 0.075, 0.075, accent);
  G.addBox(x + 1.49, 4.2, z, 0.075, 0.075, 2.98, accent);
  // front balcony rail
  for (let i = -1; i <= 1; i++) B.addBox(x + 1.56, 1.85, z + i * 0.8, 0.08, 0.8, 0.08, '#f2e7d8');
  B.addBox(x + 1.56, 2.28, z, 0.09, 0.1, 2.0, '#f2e7d8');
  // ramp down to the sand (west)
  const ramp = new THREE.BoxGeometry(4.9, 0.14, 1.22);
  const rm = new THREE.Matrix4().makeRotationZ(0.268).setPosition(x - 3.55, 0.72, z);
  B.addGeometry(ramp, rm, '#e9d7bf', 1); ramp.dispose();
  // rail posts along ramp
  for (let i = 0; i < 4; i++) {
    const px = x - 1.85 - i * 1.15, py = 1.42 - i * 0.32;
    B.addBox(px, py + 0.38, z + 0.58, 0.08, 0.8, 0.08, '#f2e7d8');
    B.addBox(px, py + 0.38, z - 0.58, 0.08, 0.8, 0.08, '#f2e7d8');
  }
  // surfboards leaning on the hut (glow-like bright colors)
  const boardCols = ['#2ff3ff', '#ff4fa3', '#ffd166', '#8d5bff'];
  for (let i = 0; i < 2; i++) {
    const bg = new THREE.BoxGeometry(0.58, 2.3, 0.1);
    const bm = new THREE.Matrix4().makeRotationZ(-0.16 - i * 0.15).setPosition(x + 2.25 + i * 0.36, 1.16, z - 0.8 + i * 0.55);
    B.addGeometry(bg, bm, boardCols[(idx + i) % boardCols.length], 1); bg.dispose();
    const sg = new THREE.BoxGeometry(0.4, 1.2, 0.11);
    const sm = new THREE.Matrix4().makeRotationZ(-0.16 - i * 0.15).setPosition(x + 2.25 + i * 0.36, 1.3, z - 0.8 + i * 0.55);
    B.addGeometry(sg, sm, boardCols[(idx + i + 2) % boardCols.length], 1); sg.dispose();
  }
  // flag
  B.addBox(x - 1.1, 5.65, z - 1.1, 0.07, 2.1, 0.07, '#f4eadf');
  B.addBox(x - 0.68, 6.42, z - 1.1, 0.62, 0.38, 0.05, accent);
  colliders.push({ minX: x - 1.85, maxX: x + 1.85, minZ: z - 1.9, maxZ: z + 1.9 });
}

export function buildBeach(ctx) {
  const { B, G, colliders, scene } = ctx;
  const huts = [
    { x: 15.6, z: -98, body: '#ff8fb8', roof: '#2ff3ff', accent: '#ffd166' },
    { x: 16.8, z: -64, body: '#8fe6d5', roof: '#ffd166', accent: '#ff4fa3' },
    { x: 16.2, z: -6, body: '#ffd166', roof: '#ff4fa3', accent: '#2ff3ff' },
    { x: 16.4, z: 40, body: '#ff9d7a', roof: '#8d5bff', accent: '#2ff3ff' },
    { x: 16.0, z: 90, body: '#b7a4f4', roof: '#2ff3ff', accent: '#ff2e93' },
    { x: 15.4, z: -154, body: '#f4c06c', roof: '#ff2e93', accent: '#2ff3ff' },
    { x: 16.2, z: 146, body: '#ff8fb8', roof: '#2ff3ff', accent: '#ffd166' },
  ];
  huts.forEach((h, i) => addLifeguard(ctx, h, i));

  // Beach umbrellas + towels
  const umbrellas = [
    [12.4, -8, '#ff4fa3', '#aef7ff'], [19.4, -18, '#2ff3ff', '#ffd166'], [12.8, -30, '#ffd166', '#ff6d8d'],
    [20.0, -40, '#aef7ff', '#8d5bff'], [13.0, -54, '#ff4fa3', '#fff1c9'], [19.2, -74, '#8d5bff', '#ffd166'],
    [12.5, -82, '#2ff3ff', '#ff7a9c'], [20.3, -90, '#ffd166', '#2ff3ff'], [12.6, 16, '#ff6d8d', '#aef7ff'],
    [20.6, 8, '#2ff3ff', '#ff4fa3'], [12.6, 30, '#ffd166', '#8d5bff'], [20.4, 54, '#ff4fa3', '#fff1c9'],
    [13.4, 72, '#aef7ff', '#ffd166'], [20.4, 82, '#ff7a9c', '#2ff3ff'], [12.4, 118, '#ffd166', '#ff4fa3'],
    [19.4, 128, '#8d5bff', '#ffd166'], [14.6, 156, '#2ff3ff', '#ff6d8d'], [20.2, 166, '#ff4fa3', '#aef7ff'],
  ];
  for (const [ux, uz, c1, c2] of umbrellas) {
    B.addCylinder(ux, 1.0, uz, 0.045, 0.055, 2.0, 6, '#f4ecdf');
    const cone = new THREE.ConeGeometry(1.62, 0.58, 10, 1);
    B.addGeometry(cone, new THREE.Matrix4().setPosition(ux, 2.12, uz), c1, 1); cone.dispose();
    const cap = new THREE.IcosahedronGeometry(0.1, 0);
    B.addGeometry(cap, new THREE.Matrix4().setPosition(ux, 2.45, uz), c2, 1); cap.dispose();
    // towel beside it
    B.addBox(ux + 1.15, 0.035, uz + 0.75, 1.9, 0.035, 0.95, c2, 0.25, 1);
    B.addBox(ux + 1.15, 0.05, uz + 0.75, 0.42, 0.03, 0.96, c1, 0.25, 1);
    // little cooler
    B.addBox(ux - 0.9, 0.2, uz + 0.7, 0.55, 0.4, 0.38, '#f4f0ff', 0.15, 1);
    B.addBox(ux - 0.9, 0.42, uz + 0.7, 0.57, 0.08, 0.4, '#ff4fa3', 0.15, 1);
  }

  // Volleyball net on the sand
  const nz = 23, nx = 12.2;
  B.addBox(nx, 1.35, nz - 3.6, 0.11, 2.7, 0.11, '#f0e9df'); B.addBox(nx, 1.35, nz + 3.6, 0.11, 2.7, 0.11, '#f0e9df');
  B.addBox(nx, 2.32, nz, 0.04, 0.08, 7.2, '#fff8ee'); B.addBox(nx, 1.68, nz, 0.035, 0.035, 7.2, '#fff8ee');
  for (let i = 0; i < 12; i++) B.addBox(nx, 2.0, nz - 3.3 + i * 0.6, 0.03, 0.62, 0.025, '#d8d2ea');
  // surfboard rack near south beach
  for (let i = 0; i < 4; i++) {
    const bg = new THREE.BoxGeometry(0.56, 2.25, 0.1);
    const bm = new THREE.Matrix4().makeRotationZ(-0.12 + i * 0.04).setPosition(11.2, 1.14, 134 + i * 0.42);
    B.addGeometry(bg, bm, ['#2ff3ff', '#ffd166', '#ff4fa3', '#aef7ff'][i], 1); bg.dispose();
  }

  // Stunt ramp — a bright wedge on the sand creating a launch ramp toward the north
  const r = STUNTS.ramp;
  const wedge = makeRampMesh();
  wedge.position.set(r.x, 0.03, r.z);
  scene.add(wedge);
  // chevrons on ramp via emissive boxes
  G.addBox(r.x, 0.06, r.z - r.l * 0.38, r.w * 0.72, 0.04, 0.18, '#2ff3ff');
  G.addBox(r.x, 0.5, r.z - r.l * 0.18, r.w * 0.6, 0.04, 0.14, '#ff4fa3');
  // side flags
  for (const sx of [-1, 1]) { B.addBox(r.x + sx * (r.w / 2 + 0.3), 1.15, r.z + r.l * 0.42, 0.08, 2.3, 0.08, '#f2e7d8'); B.addBox(r.x + sx * (r.w / 2 + 0.3), 2.05, r.z + r.l * 0.42 + 0.32, 0.05, 0.44, 0.64, sx > 0 ? '#ff4fa3' : '#2ff3ff'); }
}

function makeRampMesh() {
  // Wedge rising toward -z: low edge at +z, top edge at -z
  const w = STUNTS.ramp.w / 2, l = STUNTS.ramp.l / 2, h = 1.75;
  const pos = [
    // sloped top
    -w, 0, l, w, 0, l, w, h, -l, -w, h, -l,
    // back (north face)
    -w, 0, -l, w, 0, -l, w, h, -l, -w, h, -l,
    // left side
    -w, 0, l, -w, h, -l, -w, 0, -l,
    // right side
    w, 0, l, w, 0, -l, w, h, -l,
  ];
  const idx = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 11, 12, 13];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: '#ff4fa3', side: THREE.DoubleSide });
  return new THREE.Mesh(g, mat);
}

// ─────────────────────────────────────────────────────────────────
//  STREET FURNITURE & STREET-NAME SIGNS
// ─────────────────────────────────────────────────────────────────
function streetSignTexture(top, bottom) {
  const c = makeCanvas(420, 150), x = c.getContext('2d');
  x.fillStyle = '#0c5a48'; x.fillRect(0, 0, 420, 150);
  x.strokeStyle = '#f4f7ef'; x.lineWidth = 7; x.strokeRect(7, 7, 406, 136);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '400 62px "Bebas Neue", sans-serif'; x.fillText(top, 210, 56);
  x.font = '400 40px "Bebas Neue", sans-serif'; x.fillStyle = '#ffd166'; x.fillText(bottom, 210, 112);
  return c;
}

export function buildStreetFurniture(ctx) {
  const { B, G, scene, signs } = ctx;
  // Benches facing the ocean on the east sidewalk
  for (const z of [52, 18, -44, -110, 126]) {
    const x = 7.25;
    B.addBox(x, 0.5, z, 0.56, 0.1, 2.2, '#8a5a45', 0, 1);
    B.addBox(x + 0.31, 0.87, z, 0.1, 0.74, 2.2, '#96614b', 0, 1);
    for (const dz of [-0.9, 0.9]) { B.addBox(x - 0.22, 0.25, z + dz, 0.1, 0.5, 0.1, '#2e2940'); B.addBox(x + 0.22, 0.42, z + dz, 0.1, 0.84, 0.1, '#2e2940'); }
    // trash bin
    B.addCylinder(7.45, 0.48, z - 1.85, 0.28, 0.24, 0.96, 8, '#1e6f6a');
    B.addCylinder(7.45, 0.98, z - 1.85, 0.3, 0.3, 0.08, 8, '#154b49');
  }
  // Hydrants
  for (const z of [40, -8, -66, -132, 102]) {
    B.addCylinder(-5.72, 0.38, z, 0.16, 0.19, 0.7, 8, '#f6c744');
    B.addCylinder(-5.72, 0.76, z, 0.1, 0.14, 0.2, 8, '#ffdd77');
    B.addBox(-5.72, 0.46, z, 0.5, 0.14, 0.14, '#e2b234');
  }
  // Street name blades at key corners
  const corners = [
    { x: 5.9, z: 34.5, top: 'OCEAN DR', bottom: 'VICE BLVD' },
    { x: -32.9, z: 34.5, top: 'COLLINS AVE', bottom: 'VICE BLVD' },
    { x: -7.2, z: -77.5, top: 'OCEAN DR', bottom: 'PIER DISTRICT' },
    { x: -45.5, z: 34.5, top: 'COLINS SIDE', bottom: 'OCEAN DR' },
  ];
  corners[3].top = 'COLLINS AVE';
  for (const c of corners) {
    B.addCylinder(c.x, 2.45, c.z, 0.06, 0.07, 4.9, 6, '#2c2742');
    const cvs = streetSignTexture(c.top, c.bottom);
    const t = new THREE.CanvasTexture(cvs); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, toneMapped: false });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 0.91), mat);
    p.position.set(c.x, 4.5, c.z + 0.05); scene.add(p);
    const p2 = p.clone(); p2.rotation.y = Math.PI / 2; p2.position.set(c.x + 0.05, 4.5, c.z); scene.add(p2);
  }
}

// ─────────────────────────────────────────────────────────────────
//  VICE CITY PIER + FERRIS WHEEL
// ─────────────────────────────────────────────────────────────────
export function buildPier(ctx) {
  const { B, G, scene, colliders } = ctx;
  const pz = WORLD.pier.z, wheelX = WORLD.pier.x;
  // Deck planks
  const woodCols = ['#7b5741', '#8c654b', '#6d4b3b', '#947054'];
  let pi = 0;
  for (let px = 8.4; px <= 61; px += 1.28) {
    B.addBox(px, 0.34, pz, 1.19, 0.2, 6.4, woodCols[pi % 4], 0, 1); pi++;
  }
  // Deck edge beams
  B.addBox(34.6, 0.22, pz - 3.24, 53, 0.28, 0.24, '#4f352c'); B.addBox(34.6, 0.22, pz + 3.24, 53, 0.28, 0.24, '#4f352c');
  // Piles down into the water
  for (let px = 10; px <= 60; px += 6.25) for (const dz of [-3.0, 0, 3.0]) B.addBox(px, -0.65, pz + dz, 0.34, 2.3, 0.34, '#3f2b2a');
  // Railing posts and rails
  for (let px = 9.2; px <= 60.5; px += 2.56) for (const dz of [-3.05, 3.05]) B.addBox(px, 1.05, pz + dz, 0.13, 1.24, 0.13, '#efe4d6');
  for (const dz of [-3.05, 3.05]) { B.addBox(34.8, 1.64, pz + dz, 52, 0.12, 0.14, '#f3eadf'); B.addBox(34.8, 1.06, pz + dz, 52, 0.07, 0.08, '#d9cabb'); }
  // Lamp posts on the pier
  for (const px of [12.5, 22, 31.5, 55.5]) for (const dz of [-2.86, 2.86]) {
    B.addBox(px, 1.95, pz + dz, 0.12, 3.2, 0.12, '#26203d');
    B.addBox(px, 3.56, pz + dz - Math.sign(dz) * 0.36, 0.1, 0.1, 0.72, '#26203d');
    G.addBox(px, 3.44, pz + dz - Math.sign(dz) * 0.68, 0.28, 0.22, 0.28, '#ffe0a4');
  }
  // Barrier at pier entrance so cars stay on the beach
  for (const dz of [-2.7, -0.9, 0.9, 2.7]) { B.addCylinder(8.35, 0.62, pz + dz, 0.14, 0.17, 1.0, 8, '#ff4fa3'); B.addCylinder(8.35, 1.16, pz + dz, 0.2, 0.2, 0.16, 8, '#ffe0a4'); }
  B.addBox(8.35, 0.86, pz, 0.1, 0.08, 5.8, '#ffd166');
  colliders.push({ minX: 7.95, maxX: 9.3, minZ: pz - 3.5, maxZ: pz + 3.5, barrier: true });

  // Entrance pylon sign visible from Ocean Drive — "VICE CITY PIER"
  const sign = makeSignTexture('VICE CITY PIER', { color: '#2ff3ff', fill: '#f4feff', fontSize: 108, pad: 34, sub: 'FERRIS WHEEL · SUNSETS · ARCADE' });
  const sm = makeSignPlane(sign, 6.9, { opacity: 1 });
  sm.position.set(7.1, 6.25, -133.86); scene.add(sm); ctx.signs.push(sm);
  for (const px of [3.62, 10.58]) {
    B.addBox(px, 3.25, -133.95, 0.26, 6.5, 0.26, '#1c1732');
    B.addBox(px, 0.35, -133.95, 0.6, 0.7, 0.6, '#2a2245');
    B.addCylinder(px, 6.72, -133.95, 0.1, 0.1, 0.24, 8, '#2ff3ff');
  }
  B.addBox(7.1, 7.02, -133.95, 7.2, 0.18, 0.22, '#1c1732');
  G.addBox(7.1, 7.14, -133.84, 7.0, 0.07, 0.07, '#ff2e93');
  G.addBox(7.1, 4.75, -133.84, 6.8, 0.06, 0.06, '#ffd166');
  B.addBox(7.1, 5.5, -134.05, 6.95, 1.9, 0.12, '#151128');

  // Ferris wheel
  const hubY = 11.3, R = 8.2;
  for (const dz of [-2.3, 2.3]) {
    beam(B, new THREE.Vector3(wheelX - 5.4, 0.45, pz + dz), new THREE.Vector3(wheelX - 0.5, hubY, pz + dz), 0.36, '#efe3d3', 0.3);
    beam(B, new THREE.Vector3(wheelX + 5.4, 0.45, pz + dz), new THREE.Vector3(wheelX + 0.5, hubY, pz + dz), 0.36, '#efe3d3', 0.3);
    B.addBox(wheelX - 3.0, hubY * 0.5, pz + dz, 0.2, hubY, 0.2, '#d8c6b3', 0, 1);
  }
  B.addBox(wheelX, 0.58, pz, 11.8, 0.3, 5.3, '#8c654b');
  B.addBox(wheelX, hubY, pz, 1.7, 1.7, 5.0, '#2a2245');
  B.addCylinder(wheelX, 0.7, pz + 3.2, 1.6, 1.7, 0.6, 10, '#1f6b6a');
  B.addCylinder(wheelX, 0.7, pz - 3.2, 1.6, 1.7, 0.6, 10, '#1f6b6a');

  const group = new THREE.Group(); group.position.set(wheelX, hubY, pz); scene.add(group);
  const wheel = new THREE.Group(); group.add(wheel);
  const ringMatPink = new THREE.MeshBasicMaterial({ color: '#ff3d9a', toneMapped: false });
  const ringMatCyan = new THREE.MeshBasicMaterial({ color: '#2ff3ff', toneMapped: false });
  const ringMatWarm = new THREE.MeshBasicMaterial({ color: '#ffe2a6', toneMapped: false });
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.17, 6, 56), ringMatPink));
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(R - 2.65, 0.09, 6, 40), ringMatCyan));
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(R + 0.34, 0.055, 5, 48), ringMatWarm));
  const spokes = new GeoBuilderBasic();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const m = new THREE.Matrix4().makeRotationZ(a);
    const g = new THREE.BoxGeometry(0.075, R * 2, 0.075);
    spokes.addGeometry(g, m, i % 2 ? '#ffe2a6' : '#ffb6dc'); g.dispose();
    const g2 = new THREE.BoxGeometry(0.05, R - 2.65, 0.05);
    const m2 = new THREE.Matrix4().makeRotationZ(a + 0.26).setPosition(Math.cos(a + 0.26) * (R - 2.65) / 2, Math.sin(a + 0.26) * (R - 2.65) / 2, 0);
    spokes.addGeometry(g2, m2, '#2ff3ff'); g2.dispose();
  }
  const spokeMesh = new THREE.Mesh(spokes.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  wheel.add(spokeMesh);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.1, 16), new THREE.MeshBasicMaterial({ color: '#ffd166', toneMapped: false }));
  hub.rotation.x = Math.PI / 2; wheel.add(hub);

  // Gondolas (stay upright)
  const gondolas = [];
  const gCols = ['#ff5aa8', '#2ff3ff', '#ffd166', '#a57bff', '#ff8a5c', '#7dffd4'];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: gCols[i % gCols.length] });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.95, 0.95), bodyMat); box.position.y = -0.15; g.add(box);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 1.08), new THREE.MeshLambertMaterial({ color: '#f6efe4' })); roof.position.y = 0.42; g.add(roof);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1), new THREE.MeshBasicMaterial({ color: '#fff0c2', toneMapped: false })); post.position.y = 0.74; g.add(post);
    const glowMat = new THREE.MeshBasicMaterial({ color: '#fff0bd', toneMapped: false });
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.34, 0.97), glowMat); win.position.y = 0.04; g.add(win);
    g.userData.angle = i / 12 * Math.PI * 2;
    g.userData.radius = R;
    group.add(g); gondolas.push(g);
  }
  // Glow sprites / bulbs around wheel
  const glow = glowSprite('#ff3d9a', 26, 0.34); group.add(glow);
  const bulbs = [];
  const bulbGeo = new THREE.BufferGeometry();
  const arr = new Float32Array(24 * 3);
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    arr[i * 3] = Math.cos(a) * (R + 0.34); arr[i * 3 + 1] = Math.sin(a) * (R + 0.34); arr[i * 3 + 2] = 0.2;
  }
  bulbGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const bulbsPts = new THREE.Points(bulbGeo, new THREE.PointsMaterial({ map: glowTexture(), color: '#ffe2a6', size: 2.4, sizeAttenuation: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  bulbsPts.frustumCulled = false; group.add(bulbsPts);
  return { group, wheel, gondolas, bulbsPts, hubY, R, wheelX, wheelZ: pz };
}

// Tiny GeoBuilder-like helper for basic meshes only
class GeoBuilderBasic {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; this.v = 0; }
  addGeometry(geometry, matrix, color) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.attributes.position, n = g.attributes.normal;
    const v = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(matrix), c = new THREE.Color(color);
    const start = this.v;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      nn.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.pos.push(v.x, v.y, v.z); this.nor.push(nn.x, nn.y, nn.z); this.col.push(c.r, c.g, c.b); this.v++;
    }
    for (let i = 0; i < p.count; i++) this.idx.push(start + i);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx); return g;
  }
}

// ─────────────────────────────────────────────────────────────────
//  BLIMP — slow neon ad drifting across the sunset
// ─────────────────────────────────────────────────────────────────
export function buildBlimp(scene) {
  const g = new THREE.Group();
  const envMat = new THREE.MeshLambertMaterial({ color: '#f3e7e4' });
  const env = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 14), envMat); env.scale.set(6.2, 1.95, 1.95); g.add(env);
  const stripeMat = new THREE.MeshBasicMaterial({ color: '#ff3d9a', toneMapped: false });
  for (const sx of [-1.7, 1.35]) {
    const rr = 1.95 * Math.sqrt(Math.max(0.1, 1 - (sx / 6.2) ** 2)) + 0.035;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.14, 6, 28), stripeMat); ring.rotation.y = Math.PI / 2; ring.position.x = sx; g.add(ring);
  }
  const finMat = new THREE.MeshBasicMaterial({ color: '#ff5aa8', side: THREE.DoubleSide, toneMapped: false });
  const finGeo = new THREE.BufferGeometry();
  const fv = new Float32Array([0, 0, 0, 1.8, 1.2, 0, 1.5, 0, 0, 0, 0, 0, 1.8, -1.2, 0, 1.5, 0, 0, 0, 1.8, 0, 0, 0, 1.8, 1.5, 0, 0, 0, 0, 1.8, 0, 1.5, 0]);
  finGeo.setAttribute('position', new THREE.BufferAttribute(fv, 3)); finGeo.computeVertexNormals();
  const fins = new THREE.Mesh(finGeo, finMat); fins.position.set(-4.4, 0, 0); g.add(fins);
  const fins2 = fins.clone(); fins2.scale.set(1, 1, 1); g.add(fins2);
  // fins2 needs a different plane; add z-plane fins
  for (const side of [-1, 1]) {
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.9), finMat);
    fm.position.set(-4.5, 0, side * 1.45); fm.rotation.y = Math.PI / 2; g.add(fm);
  }
  // gondola
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.7, 0.95), new THREE.MeshLambertMaterial({ color: '#231b3a' })); cab.position.y = -2.1; g.add(cab);
  const cabGlow = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 0.98), new THREE.MeshBasicMaterial({ color: '#ffe2a6', toneMapped: false })); cabGlow.position.y = -2.0; g.add(cabGlow);
  // neon side signs
  const sign = makeSignTexture('VICE CITY', { color: '#ff2e93', fill: '#fff3fa', fontSize: 118, pad: 26, plaque: true, border: false });
  for (const side of [-1, 1]) {
    const sm = makeSignPlane(sign, 7.2); sm.position.set(0.2, 0.1, side * 1.975); sm.rotation.y = side > 0 ? 0 : Math.PI; g.add(sm);
  }
  const beacon = glowSprite('#ff4d5e', 5, 0.8); beacon.position.set(-5.6, 0.9, 0); g.add(beacon);
  g.position.set(20, 62, -35); g.scale.setScalar(1.22);
  scene.add(g);
  return g;
}

// ─────────────────────────────────────────────────────────────────
//  NEON FLAMINGO COLLECTIBLES
// ─────────────────────────────────────────────────────────────────
function makeFlamingoGeometry() {
  const F = new GeoBuilderBasic();
  const place = (geom, x, y, z, sx = 1, sy = 1, sz = 1, color = '#ff4fa3', rotZ = 0) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rotZ)), new THREE.Vector3(sx, sy, sz));
    F.addGeometry(geom, m, color); geom.dispose();
  };
  // body, tail, wings
  place(new THREE.SphereGeometry(1, 12, 8), 0, 1.28, 0, 0.56, 0.36, 0.31, '#ff4fa3');
  place(new THREE.ConeGeometry(0.22, 0.62, 7), -0.62, 1.42, 0, 1, 1, 1, '#ff69b0', Math.PI / 2);
  for (const side of [-1, 1]) place(new THREE.SphereGeometry(1, 10, 6), -0.02, 1.32, side * 0.235, 0.36, 0.21, 0.075, '#ffc1e2');
  // S-curved neck
  const neckPts = [[0.36, 1.42], [0.46, 1.62], [0.4, 1.82], [0.46, 2.02], [0.58, 2.1]];
  neckPts.forEach(([x, y], i) => {
    place(new THREE.CylinderGeometry(0.085 - i * 0.006, 0.095 - i * 0.005, 0.25, 7), x, y, 0, 1, 1, 1, '#ff69b0', i === 1 ? 0.35 : i === 2 ? -0.32 : i === 3 ? 0.55 : 0.1);
    place(new THREE.SphereGeometry(0.095 - i * 0.004, 7, 5), x, y, 0, 1, 1, 1, '#ff79ba');
  });
  // head, beak, eye
  place(new THREE.SphereGeometry(0.16, 10, 7), 0.6, 2.12, 0, 1, 0.95, 0.9, '#ff8ac6');
  place(new THREE.ConeGeometry(0.075, 0.3, 7), 0.82, 2.08, 0, 1, 1, 1, '#fff0f6', -Math.PI / 2 - 0.35);
  place(new THREE.SphereGeometry(0.032, 6, 4), 0.64, 2.17, 0.125, 1, 1, 1, '#1a0a26');
  // legs
  for (const [lx, lz, bend] of [[0.02, 0.11, 0.02], [-0.14, -0.11, -0.06]]) {
    place(new THREE.BoxGeometry(0.055, 1.15, 0.055), lx, 0.66, lz, 1, 1, 1, '#ff7fbd');
    place(new THREE.BoxGeometry(0.07, 0.24, 0.035), lx + bend, 0.12, lz, 1, 1, 1, '#ff9dcd');
  }
  return F.build();
}

export function buildCollectibles(scene) {
  const geo = makeFlamingoGeometry();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const ringGeo = new THREE.TorusGeometry(0.9, 0.05, 6, 30); ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ff4fa3', transparent: true, opacity: 0.85, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
  const items = [];
  COLLECTIBLE_POS.forEach((p, i) => {
    const group = new THREE.Group(); group.position.set(p.x, 0.06, p.z);
    const visual = new THREE.Group(); group.add(visual);
    const mesh = new THREE.Mesh(geo, mat); mesh.scale.setScalar(1.02); visual.add(mesh);
    const ring = new THREE.Mesh(ringGeo, ringMat); group.add(ring);
    const glow = glowSprite('#ff3d9a', 4.6, 0.55); glow.position.y = 1.35; group.add(glow);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.5, 7.5, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#ff4fa3', transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    beam.position.y = 4.0; group.add(beam);
    scene.add(group);
    items.push({ group, visual, ring, glow, x: p.x, z: p.z, phase: i * 1.37, collected: false, idx: i });
  });
  return items;
}

export { beam };
