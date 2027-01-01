import * as THREE from 'three';
import { WORLD, OCEAN_HOTELS, COLLINS_HOTELS } from './constants.js';
import {
  col, mulberry32, randRange, makeCanvas, makeSignTexture, makeSignPlane, canvasTexture, clamp,
} from './utils.js';
import { makePosterCanvas } from './sky.js';

const WINDOW_COLORS = ['#ffe9b0', '#ffd27a', '#fff4d6', '#ff9ed4', '#8ff4ff', '#ffc59c', '#ffe2a0'];

function shade(color, k) { return col(color).clone().multiplyScalar(k); }
function tint(color, hex, amount) { return col(color).clone().lerp(new THREE.Color(hex), amount); }

// ─────────────────────────────────────────────────────────────────
//  PALM TREE — merged geometry used with an InstancedMesh
// ─────────────────────────────────────────────────────────────────
export function makePalmGeometry() {
  const pos = [], colr = [], idx = [];
  let v = 0;
  const H = 8.4;
  const trunkColorA = new THREE.Color('#5f4038'), trunkColorB = new THREE.Color('#93705a');
  // Curved ring-built trunk
  const rings = 9, sides = 6;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const cx = 0.95 * t * t, cy = H * t, rad = 0.34 * (1 - 0.56 * t) + 0.05;
    const c = trunkColorA.clone().lerp(trunkColorB, t * 0.85);
    for (let s = 0; s < sides; s++) {
      const a = s / sides * Math.PI * 2;
      pos.push(cx + Math.cos(a) * rad, cy, Math.sin(a) * rad);
      const n = new THREE.Vector3(Math.cos(a), 0.12, Math.sin(a)).normalize();
      pos.push(0); // placeholder guard (never reached)
    }
  }
  // The loop above needs normals + colors in parallel; rebuild cleanly.
  pos.length = 0; colr.length = 0; idx.length = 0; v = 0;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings, cx = 0.95 * t * t, cy = H * t, rad = 0.34 * (1 - 0.56 * t) + 0.05;
    const c = trunkColorA.clone().lerp(trunkColorB, t * 0.85);
    for (let s = 0; s < sides; s++) {
      const a = s / sides * Math.PI * 2;
      pos.push(cx + Math.cos(a) * rad, cy, Math.sin(a) * rad);
      colr.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rings; r++) for (let s = 0; s < sides; s++) {
    const a = r * sides + s, b = r * sides + (s + 1) % sides, c2 = (r + 1) * sides + s, d = (r + 1) * sides + (s + 1) % sides;
    idx.push(a, c2, b, b, c2, d);
  }
  v = (rings + 1) * sides;
  // Crown bulb
  const crownCx = 0.95, crownCy = H, crownRad = 0.45;
  for (let s = 0; s < 7; s++) {
    const a0 = s / 7 * Math.PI * 2, a1 = (s + 1) / 7 * Math.PI * 2;
    // small pyramid knobs
    const yb = H - 0.3, yt = H + 0.65;
    pos.push(crownCx + Math.cos(a0) * crownRad, yb, Math.sin(a0) * crownRad);
    pos.push(crownCx + Math.cos(a1) * crownRad, yb, Math.sin(a1) * crownRad);
    pos.push(crownCx, yt, 0);
    const c = new THREE.Color('#5d7a42'); colr.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r * 1.15, c.g * 1.15, c.b * 1.15);
    idx.push(v, v + 2, v + 1); v += 3;
  }
  // Fronds — V-folded tapering ribbons
  const fronds = 11;
  for (let f = 0; f < fronds; f++) {
    const ang = (f / fronds) * Math.PI * 2 + (f % 2) * 0.22;
    const dirX = Math.cos(ang), dirZ = Math.sin(ang);
    const perpX = -dirZ, perpZ = dirX;
    const len = 3.6 + (f % 3) * 0.38 + (f === 0 ? 0.5 : 0);
    const lift = 0.95 + (f % 2) * 0.25;
    const droop = 2.35 + (f % 4) * 0.18;
    const segs = 6;
    const baseColor = new THREE.Color(f % 3 === 0 ? '#1d7a55' : f % 3 === 1 ? '#2c9866' : '#237c5f');
    const tipColor = new THREE.Color(f % 2 ? '#65b878' : '#3da36f');
    const startIdx = v;
    for (let k = 0; k <= segs; k++) {
      const s = k / segs;
      const R = s * len;
      const y = lift * Math.sin(s * Math.PI * 0.62) - droop * s * s + 0.15;
      const width = 0.58 * (1 - s * 0.86) + 0.04;
      const c = baseColor.clone().lerp(tipColor, s * 0.9);
      const cxp = crownCx + dirX * R, czp = dirZ * R, cyp = crownCy + y;
      // left edge, center spine, right edge
      pos.push(cxp + perpX * width, cyp - 0.09 * width, czp + perpZ * width);
      pos.push(cxp, cyp + 0.12 * (1 - s * 0.5), czp);
      pos.push(cxp - perpX * width, cyp - 0.09 * width, czp - perpZ * width);
      for (let j = 0; j < 3; j++) colr.push(c.r, c.g, c.b);
      if (k > 0) {
        const p = startIdx + (k - 1) * 3, q = startIdx + k * 3;
        idx.push(p, p + 1, q, p + 1, q + 1, q, p + 1, p + 2, q + 1, p + 2, q + 2, q + 1);
      }
    }
    v += (segs + 1) * 3;
  }
  // A few dried hanging fronds (golden brown)
  for (let f = 0; f < 3; f++) {
    const ang = 0.7 + f * 2.1, dirX = Math.cos(ang), dirZ = Math.sin(ang), perpX = -dirZ, perpZ = dirX;
    const len = 2.5, segs = 4, startIdx = v, base = new THREE.Color('#a07a42');
    for (let k = 0; k <= segs; k++) {
      const s = k / segs, R = s * len, y = -0.25 - s * s * 2.7, width = 0.26 * (1 - s * 0.7);
      const cxp = crownCx + dirX * R, czp = dirZ * R, cyp = crownCy + y;
      pos.push(cxp + perpX * width, cyp, czp + perpZ * width);
      pos.push(cxp, cyp + 0.06, czp);
      pos.push(cxp - perpX * width, cyp, czp - perpZ * width);
      for (let j = 0; j < 3; j++) colr.push(base.r * (0.8 + s * 0.3), base.g * (0.8 + s * 0.3), base.b * (0.8 + s * 0.3));
      if (k > 0) { const p = startIdx + (k - 1) * 3, q = startIdx + k * 3; idx.push(p, p + 1, q, p + 1, q + 1, q, p + 1, p + 2, q + 1, p + 2, q + 2, q + 1); }
    }
    v += (segs + 1) * 3;
  }
  // Coconuts
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.5, cx = crownCx + Math.cos(a) * 0.3, cz = Math.sin(a) * 0.3, cy = H - 0.22, r = 0.17;
    const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position, c = new THREE.Color('#4b2f25');
    const base = v;
    for (let j = 0; j < p.count; j++) { pos.push(p.getX(j) + cx, p.getY(j) + cy, p.getZ(j) + cz); colr.push(c.r, c.g, c.b); }
    for (let j = 0; j < p.count; j++) idx.push(base + j);
    v += p.count; g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function makePalmList() {
  const rng = mulberry32(4242);
  const list = [];
  const nearCross = (z, pad) => WORLD.crossZ.some(c => Math.abs(z - c) < pad);
  // Ocean Drive sidewalks
  for (const [x, off] of [[-6.25, 0.0], [6.72, 5.4]]) {
    for (let z = -164 + off; z <= 166; z += 12.6) {
      if (nearCross(z, 7.6)) continue;
      if (x > 0 && Math.abs(z - 65) < 5) continue; // keep hero car area open
      list.push({ x: x + randRange(rng, -0.18, 0.18), z: z + randRange(rng, -0.7, 0.7), scale: 0.9 + rng() * 0.24, rot: rng() * 6.28, beach: false });
    }
  }
  // Collins sidewalks
  for (const [x, off] of [[-45.55, 1.3], [-30.45, 7.7]]) {
    for (let z = -160 + off; z <= 166; z += 13.4) {
      if (nearCross(z, 7.8)) continue;
      list.push({ x: x + randRange(rng, -0.15, 0.15), z: z + randRange(rng, -0.6, 0.6), scale: 0.85 + rng() * 0.25, rot: rng() * 6.28, beach: false });
    }
  }
  // Feature palms near the start and hotels
  const fixed = [
    [10.2, 62.5, 1.08], [11.6, 72.0, 0.95], [10.6, 48.0, 1.0], [12.6, 37.0, 1.12], [10.1, 24.0, 0.96],
    [12.4, 12.0, 1.06], [10.4, -2.0, 0.94], [11.8, -16.0, 1.08], [10.2, -30.0, 0.92], [12.2, -52.0, 1.05],
    [10.4, -78.0, 1.0], [12.0, -112.0, 1.06], [10.6, -122.0, 0.94], [12.8, -132.0, 1.0], [10.3, -156.0, 1.0],
    [19.4, 68.0, 0.9], [20.6, 44.0, 0.94], [19.8, 20.0, 0.88], [20.9, -22.0, 0.92], [19.4, -52.0, 0.9],
    [20.8, -82.0, 0.9], [20.0, -122.0, 0.88], [19.6, 118.0, 0.96], [20.4, -158.0, 0.9], [19.0, 150.0, 0.86],
    [12.4, 132.0, 1.02], [11.2, 108.0, 0.95], [13.0, 158.0, 1.0], [12.2, 88.0, 0.98],
  ];
  for (const [x, z, s] of fixed) list.push({ x: x + randRange(rng, -0.25, 0.25), z: z + randRange(rng, -0.4, 0.4), scale: s, rot: rng() * 6.28, beach: true });
  return list;
}

export function buildPalms(scene, palmList) {
  const geo = makePalmGeometry();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, palmList.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const color = new THREE.Color();
  palmList.forEach((t, i) => {
    e.set(0, t.rot, 0); q.setFromEuler(e);
    p.set(t.x, 0, t.z); s.set(t.scale, t.scale * (0.94 + (i % 5) * 0.026), t.scale);
    m.compose(p, q, s); mesh.setMatrixAt(i, m);
    const v = 0.82 + ((i * 37) % 17) / 50;
    color.setRGB(v, v * (0.95 + ((i * 13) % 7) / 55), v * 0.94); mesh.setColorAt(i, color);
  });
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.castShadow = false; mesh.receiveShadow = false;
  scene.add(mesh);
  return mesh;
}

// ─────────────────────────────────────────────────────────────────
//  ART-DECO OCEANFRONT HOTEL
// ─────────────────────────────────────────────────────────────────
export function addOceanHotel(ctx, spec, index) {
  const { B, G, signs, colliders } = ctx;
  const rng = mulberry32(1000 + index * 77);
  const z = spec.z, H = spec.h, frontX = -9, depthX = 17.6, cx = frontX - depthX / 2;
  const lenZ = spec.outer ? 16.2 : 21.2;
  const body = spec.body, trim = spec.trim, neon = spec.neon, neon2 = spec.neon2;
  const dark = shade(body, 0.7), deep = shade(body, 0.5);
  const zMin = z - lenZ / 2, zMax = z + lenZ / 2;

  // Core volume
  B.addBox(cx, H / 2, z, depthX, H, lenZ, body, 0, 1);
  colliders.push({ minX: frontX - depthX, maxX: frontX + 0.15, minZ: zMin, maxZ: zMax });
  // Soft corner cylinders for the streamline moderne silhouette
  for (const zz of [zMin + 0.82, zMax - 0.82]) {
    B.addCylinder(frontX - 0.82, H / 2, zz, 0.92, 0.92, H, 10, tint(body, '#ffffff', 0.12), 0, 1);
    B.addCylinder(frontX - 0.82, H + 0.14, zz, 0.99, 0.99, 0.32, 10, trim, 0, 1);
  }
  // Roof slab & parapet
  B.addBox(cx, H + 0.15, z, depthX + 0.55, 0.3, lenZ + 0.55, trim, 0, 1);
  B.addBox(frontX - 0.05, H + 0.42, z, 0.3, 0.34, lenZ + 0.3, spec.accent, 0, 0.9);

  // Podium / awning
  const awningCol = shade(spec.accent, 0.82);
  B.addBox(frontX + 0.62, 3.56, z, 1.65, 0.24, lenZ + 0.35, awningCol, 0, 1);
  G.addBox(frontX + 1.44, 3.43, z, 0.075, 0.075, lenZ + 0.25, neon);
  // valance stripes
  for (let i = 0; i < 9; i++) {
    const vz = z - (lenZ - 1.4) / 2 + i * (lenZ - 1.4) / 8;
    B.addBox(frontX + 1.46, 3.55, vz, 0.06, 0.42, 0.72, i % 2 ? spec.trim : spec.accent, 0, 1);
  }
  // Ground floor storefront glazing
  const storePalette = [spec.floorColor, '#ffe5ad', '#ffd274', '#9af4ff', '#ffb3da', '#ffd9a1'];
  const stores = Math.round(lenZ / 2.55);
  for (let i = 0; i < stores; i++) {
    const sz = z - (lenZ - 2.1) / 2 + i * (lenZ - 2.1) / (stores - 1);
    const lit = rng() < 0.84;
    const color = lit ? storePalette[(rng() * storePalette.length) | 0] : '#171a36';
    const bright = lit ? 0.72 + rng() * 0.28 : 1;
    if (lit) G.addBox(frontX + 0.035, 1.78, sz, 0.09, 2.25, 1.72, shade(color, bright));
    else B.addBox(frontX + 0.035, 1.78, sz, 0.09, 2.25, 1.72, '#14162e');
    // lintels
    B.addBox(frontX + 0.08, 3.08, sz, 0.14, 0.17, 1.9, deep);
    B.addBox(frontX + 0.08, 0.5, sz, 0.14, 0.32, 1.9, trim);
  }
  // Entrance door frame (glowing)
  const doorZ = z + (index % 2 ? -1 : 1) * 2.2;
  B.addBox(frontX + 0.13, 1.85, doorZ, 0.2, 2.8, 2.4, deep);
  G.addBox(frontX + 0.24, 1.75, doorZ, 0.08, 2.25, 1.65, shade('#ffd27a', 0.92));
  G.addBox(frontX + 0.29, 3.18, doorZ, 0.08, 0.12, 2.5, neon);

  // Upper floor eyebrows, neon bands, windows
  const floorH = 3.06, startY = 3.74;
  let fl = 0;
  for (let fy = startY; fy < H - 0.55; fy += floorH, fl++) {
    B.addBox(frontX + 0.32, fy, z, 1.1, 0.17, lenZ + 0.52, trim, 0, 1);
    const nc = fl % 2 ? neon2 : neon;
    G.addBox(frontX + 0.9, fy - 0.085, z, 0.07, 0.085, lenZ + 0.24, shade(nc, 0.92));
    const wy = fy + 1.48;
    if (wy + 0.85 > H - 0.25) continue;
    const ncols = spec.outer ? 6 : 8;
    const span = lenZ - 3.0, zStart = z - span / 2;
    for (let cIdx = 0; cIdx < ncols; cIdx++) {
      const wz = zStart + cIdx * span / (ncols - 1);
      const lit = rng() < 0.67;
      const wc = lit ? shade(WINDOW_COLORS[(rng() * WINDOW_COLORS.length) | 0], 0.68 + rng() * 0.32) : null;
      if (lit) G.addBox(frontX + 0.055, wy, wz, 0.08, 1.62, 1.42, wc);
      else B.addBox(frontX + 0.055, wy, wz, 0.08, 1.62, 1.42, '#182042');
      // tiny sill
      B.addBox(frontX + 0.1, wy - 0.88, wz, 0.18, 0.1, 1.62, deep);
    }
    // side windows (south & north walls)
    for (const side of [-1, 1]) {
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        const wx = frontX - 3.1 - sIdx * 4.1, lit = rng() < 0.55;
        if (lit) {
          const col2 = shade(WINDOW_COLORS[(rng() * WINDOW_COLORS.length) | 0], 0.62 + rng() * 0.27);
          const posZ = z + side * (lenZ / 2 + 0.045);
          G.addBox(wx, wy, posZ, 1.28, 1.5, 0.08, col2);
          B.addBox(wx, wy - 0.84, posZ + side * 0.04, 1.45, 0.1, 0.16, deep);
        }
      }
    }
  }

  // Vertical neon fin, off-centre
  const side = index % 2 ? -1 : 1;
  const finZ = z + side * lenZ * 0.385;
  const finH = H + 2.3;
  B.addBox(frontX + 0.34, finH / 2, finZ, 0.62, finH, 0.86, trim, 0, 1);
  G.addBox(frontX + 0.67, finH / 2, finZ - 0.38, 0.085, finH - 0.2, 0.085, neon);
  G.addBox(frontX + 0.67, finH / 2, finZ + 0.38, 0.085, finH - 0.2, 0.085, neon);
  G.addBox(frontX + 0.36, finH + 0.05, finZ, 0.86, 0.17, 1.14, neon);
  B.addBox(frontX + 0.34, finH + 0.42, finZ, 0.42, 0.75, 0.52, trim, 0, 1);
  G.addBox(frontX + 0.34, finH + 0.85, finZ, 0.16, 0.16, 0.16, neon2);

  // Vertical blade sign on fin
  const vSign = makeSignTexture(spec.vertical, { color: neon, fill: '#fff6fb', vertical: true, fontSize: 108, pad: 30, border: true });
  const vMesh = makeSignPlane(vSign, 1.62, { opacity: 1 });
  vMesh.rotation.y = Math.PI / 2;
  vMesh.position.set(frontX + 0.73, Math.min(9.5, H * 0.52), finZ);
  ctx.scene.add(vMesh); signs.push(vMesh);

  // Rooftop sign (facing Ocean Drive)
  const signZ = z - side * 2.1;
  let topY = H + 0.3;
  if (spec.billboard) {
    // Roof billboard for key art
    const bw = 13.2, bh = 6.6;
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), ctx.billboardMat);
    bm.rotation.y = Math.PI / 2; bm.position.set(frontX - 1.6, H + 0.45 + bh / 2, z);
    ctx.scene.add(bm); signs.push(bm);
    for (const dz of [-bw * 0.34, bw * 0.34]) B.addBox(frontX - 2.05, H + 3.5, z + dz, 0.16, 6.2, 0.16, '#1c1830');
    B.addBox(frontX - 2.05, H + 1.2, z, 0.14, 0.14, bw * 0.8, '#1c1830');
    G.addBox(frontX - 1.25, H + 7.34, z, 0.1, 0.1, bw + 0.4, neon);
    topY = H + 7.9;
  } else {
    const roofSign = makeSignTexture(spec.name, { color: neon, fill: '#fff8fd', fontSize: 120, pad: 34, sub: index % 3 === 0 ? 'VICE CITY · LEONIDA' : null });
    let sw = Math.min(11.4, lenZ * 0.57);
    let sh = sw / roofSign.aspect;
    if (sh > 4.3) { sh = 4.3; sw = sh * roofSign.aspect; }
    const sMesh = makeSignPlane(roofSign, sw, { opacity: 1 });
    sMesh.rotation.y = Math.PI / 2;
    sMesh.position.set(frontX - 1.7, H + 0.42 + sh / 2, signZ);
    ctx.scene.add(sMesh); signs.push(sMesh);
    for (const dz of [-sw * 0.32, sw * 0.32]) B.addBox(frontX - 2.2, H + 0.35 + sh * 0.42, signZ + dz, 0.13, sh * 0.85, 0.13, '#1b1730');
    G.addBox(frontX - 3.05, H + 0.13, signZ, 0.1, 0.1, sw * 0.92, neon2);
    topY = H + 0.5 + sh;
  }

  // Roof clutter: AC units, stairwell, water tank
  B.addBox(cx - 2.6, H + 1.0, z - lenZ * 0.18, 3.0, 1.5, 3.2, dark, 0, 1);
  B.addBox(cx - 2.6, H + 1.82, z - lenZ * 0.18, 3.3, 0.16, 3.5, trim, 0, 1);
  B.addCylinder(cx + 1.8, H + 1.5, z + lenZ * 0.16, 0.9, 0.9, 2.4, 10, dark, 0, 0.9);
  B.addCylinder(cx + 1.8, H + 2.76, z + lenZ * 0.16, 1.0, 0.15, 0.5, 10, deep, 0, 1);
  G.addBox(frontX - 12.5, H + 0.55, z + lenZ * 0.28, 0.9, 0.18, 0.18, '#ff5c7a');

  // Vintage travel poster on the south wall for a few hotels
  if (index % 3 === 0) {
    const posterMat = new THREE.MeshBasicMaterial({ map: ctx.posterTextures[(index / 3) % ctx.posterTextures.length | 0], transparent: false, toneMapped: false });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 4.15), posterMat);
    pm.position.set(frontX - 4.2, 7.7, z + lenZ / 2 + 0.075);
    ctx.scene.add(pm); signs.push(pm);
  }
  return { topY, collider: colliders[colliders.length - 1] };
}

// ─────────────────────────────────────────────────────────────────
//  COLLINS AVENUE TOWER
// ─────────────────────────────────────────────────────────────────
export function addCollinsTower(ctx, spec, index) {
  const { B, G, signs, colliders } = ctx;
  const rng = mulberry32(5000 + index * 97);
  const z = spec.z, H = spec.h, frontX = -49, depthX = 20, cx = frontX - depthX / 2;
  const lenZ = spec.outer ? 16.2 : 21.2, zMin = z - lenZ / 2, zMax = z + lenZ / 2;
  const body = spec.body, trim = spec.trim, neon = spec.neon, neon2 = spec.neon2;
  const dark = shade(body, 0.66), deep = shade(body, 0.45), lite = tint(body, '#ffffff', 0.16);

  B.addBox(cx, H / 2, z, depthX, H, lenZ, body, 0, 1);
  colliders.push({ minX: frontX - depthX, maxX: frontX + 0.12, minZ: zMin, maxZ: zMax });
  // Podium
  B.addBox(frontX + 0.3, 2.15, z, 1.1, 4.3, lenZ + 0.45, dark, 0, 1);
  B.addBox(frontX + 0.45, 4.28, z, 1.55, 0.24, lenZ + 0.6, trim, 0, 1);
  if (index % 2 === 0) B.addBox(frontX + 0.85, 3.6, z, 2.3, 0.18, lenZ + 0.8, trim, 0, 1);
  G.addBox(frontX + 1.25, 4.13, z, 0.075, 0.085, lenZ + 0.4, neon);
  // Lobby glazing
  const lobbyN = Math.round(lenZ / 2.45);
  for (let i = 0; i < lobbyN; i++) {
    const sz = z - (lenZ - 2.0) / 2 + i * (lenZ - 2.0) / (lobbyN - 1);
    const lit = rng() < 0.85;
    if (lit) G.addBox(frontX + 0.87, 2.0, sz, 0.09, 2.7, 1.72, shade(i % 3 === 0 ? '#ffd88a' : i % 3 === 1 ? spec.floorColor : '#b8f6ff', 0.62 + rng() * 0.3));
    else B.addBox(frontX + 0.87, 2.0, sz, 0.09, 2.7, 1.72, '#12162e');
    B.addBox(frontX + 0.9, 0.75, sz, 0.15, 0.6, 1.95, dark);
  }

  // Vertical neon corner fins
  for (const zz of [zMin + 0.55, zMax - 0.55]) {
    B.addBox(frontX + 0.12, H / 2, zz, 0.5, H, 0.64, lite, 0, 1);
    G.addBox(frontX + 0.4, 4.3 + (H - 4.3) / 2, zz, 0.085, H - 4.6, 0.085, neon);
  }
  // Central spine neon
  if (index % 2 === 0) G.addBox(frontX + 0.07, 4.4 + (H - 4.4) / 2, z, 0.08, H - 5.0, 0.12, neon2);

  // Window grid + balcony bands
  const floorH = 2.82, ncols = Math.max(4, Math.round((lenZ - 3.0) / 3.4)), span = lenZ - 4.6;
  let fl = 0;
  for (let fy = 6.2; fy < H - 2.3; fy += floorH, fl++) {
    for (let cIdx = 0; cIdx < ncols; cIdx++) {
      const wz = z - span / 2 + cIdx * span / (ncols - 1);
      const lit = rng() < 0.6;
      if (lit) G.addBox(frontX + 0.055, fy, wz, 0.08, 1.6, 1.86, shade(WINDOW_COLORS[(rng() * WINDOW_COLORS.length) | 0], 0.5 + rng() * 0.42));
      else B.addBox(frontX + 0.055, fy, wz, 0.08, 1.6, 1.86, '#141c3b');
      // side wall windows (south/north)
    }
    if (fl % 2 === 0) {
      B.addBox(frontX + 0.32, fy - 1.32, z, 0.95, 0.16, lenZ + 0.3, trim, 0, 1);
      G.addBox(frontX + 0.84, fy - 1.4, z, 0.07, 0.07, lenZ + 0.1, shade(neon, 0.85));
    }
    for (const side of [-1, 1]) {
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        if (rng() < 0.42) continue;
        const wx = frontX - 3.0 - sIdx * 4.4;
        G.addBox(wx, fy, z + side * (lenZ / 2 + 0.055), 1.45, 1.45, 0.08, shade(WINDOW_COLORS[(rng() * WINDOW_COLORS.length) | 0], 0.45 + rng() * 0.35));
      }
    }
  }
  // Crown
  B.addBox(cx, H + 0.36, z, depthX + 0.9, 0.7, lenZ + 0.9, trim, 0, 1);
  B.addBox(cx, H + 0.9, z, depthX - 3.5, 0.45, lenZ - 3.5, dark, 0, 1);
  G.addBox(frontX + 0.46, H + 0.2, z, 0.09, 0.12, lenZ + 0.7, neon2);
  G.addBox(frontX + 0.1, H + 0.76, z + (zMax - z) - 0.4, 0.1, 0.1, lenZ + 0.9, neon);
  // Rooftop antennae
  B.addBox(cx - 3.2, H + 2.8, z + lenZ * 0.18, 0.18, 4.3, 0.18, '#c9c3dc');
  G.addBox(cx - 3.2, H + 4.98, z + lenZ * 0.18, 0.2, 0.2, 0.2, '#ff4d5e');

  // Rooftop sign
  let signTop = H + 0.95;
  if (spec.billboard) {
    const bw = 14.4, bh = 7.2;
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), ctx.billboardMat);
    bm.rotation.y = Math.PI / 2; bm.position.set(frontX - 1.5, H + 1.0 + bh / 2, z);
    ctx.scene.add(bm); signs.push(bm);
    for (const dz of [-bw * 0.35, 0, bw * 0.35]) B.addBox(frontX - 2.0, H + 4.2, z + dz, 0.18, 8.2, 0.18, '#171329');
    B.addBox(frontX - 2.0, H + 2.8, z, 0.15, 0.15, bw * 0.82, '#171329');
    B.addBox(frontX - 2.0, H + 6.0, z, 0.15, 0.15, bw * 0.82, '#171329');
    for (let i = 0; i < 4; i++) G.addBox(frontX - 1.2, H + 8.25, z - bw * 0.3 + i * bw * 0.2, 0.18, 0.12, 0.35, '#fff3d6');
    signTop = H + 8.8;
  } else {
    const roofSign = makeSignTexture(spec.name, { color: neon, fill: '#fff8fd', fontSize: 122, pad: 34, sub: index % 3 === 1 ? 'COLLINS AVE · VICE CITY' : null });
    let sw = Math.min(14.5, lenZ * 0.72), sh = sw / roofSign.aspect;
    if (sh > 4.6) { sh = 4.6; sw = sh * roofSign.aspect; }
    const sMesh = makeSignPlane(roofSign, sw, { opacity: 1 });
    sMesh.rotation.y = Math.PI / 2;
    sMesh.position.set(frontX - 1.5, H + 1.25 + sh / 2, z);
    ctx.scene.add(sMesh); signs.push(sMesh);
    for (const dz of [-sw * 0.3, sw * 0.3]) {
      B.addBox(frontX - 2.0, H + 1.2 + sh * 0.42, z + dz, 0.14, sh * 0.86, 0.14, '#15122a');
      B.addBox(frontX - 2.0, H + 0.72, z + dz, 0.3, 0.16, 0.3, deep);
    }
    G.addBox(frontX - 2.75, H + 0.92, z, 0.1, 0.1, sw * 1.02, neon);
    signTop = H + 1.4 + sh;
  }

  // Street-facing wall billboard
  if (spec.wallBillboard) {
    const bw = 13.4, bh = 6.7;
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), ctx.billboardMat);
    bm.position.set(cx + 1.2, Math.min(H * 0.62, 30), z + lenZ / 2 + 0.09);
    ctx.scene.add(bm); signs.push(bm);
    B.addBox(cx + 1.2, Math.min(H * 0.62, 30) + bh / 2 + 0.25, z + lenZ / 2 + 0.16, bw + 0.9, 0.3, 0.2, '#15122a');
    B.addBox(cx + 1.2, Math.min(H * 0.62, 30) - bh / 2 - 0.25, z + lenZ / 2 + 0.16, bw + 0.9, 0.3, 0.2, '#15122a');
  }
  // Wall posters
  if (index % 3 === 1) {
    const posterMat = new THREE.MeshBasicMaterial({ map: ctx.posterTextures[(index + 1) % ctx.posterTextures.length], toneMapped: false });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 4.15), posterMat);
    pm.position.set(frontX - 5.0, 8.0, z + lenZ / 2 + 0.08);
    ctx.scene.add(pm); signs.push(pm);
  }
  return { signTop };
}

// ─────────────────────────────────────────────────────────────────
//  DISTANT SKYLINE — back-row towers, no collision
// ─────────────────────────────────────────────────────────────────
export function addSkylineTower(ctx, x, z, w, d, h, color, neon, rng, index) {
  const { B, G, signs } = ctx;
  const dark = shade(color, 0.62), trim = tint(color, '#c6c0ff', 0.3), lite = tint(color, '#ffffff', 0.12);
  B.addBox(x, h / 2, z, w, h, d, color, 0, 1);
  B.addBox(x, h + 0.35, z, w + 0.8, 0.7, d + 0.8, trim, 0, 1);
  B.addBox(x, 1.6, z, w + 0.5, 3.2, d + 0.5, dark, 0, 1);
  // vertical strips
  for (const sx of [-w / 2 + 0.2, w / 2 - 0.2]) B.addBox(x + sx, h / 2, z + d / 2 + 0.05, 0.5, h * 0.94, 0.2, lite, 0, 1);
  // Window grids on the east face (+x) and south/north faces (+z)
  const rows = Math.floor((h - 7) / 2.7), cols = Math.max(4, Math.round((d - 2.5) / 2.35));
  for (let r = 0; r < rows; r++) {
    const wy = 5.2 + r * 2.7;
    if (wy > h - 1.4) break;
    for (let c = 0; c < cols; c++) {
      const wz = z - (d - 2.8) / 2 + c * (d - 2.8) / (cols - 1);
      if (rng() < 0.48) G.addBox(x + w / 2 + 0.05, wy, wz, 0.08, 1.35, 1.38, shade(WINDOW_COLORS[(rng() * WINDOW_COLORS.length) | 0], 0.34 + rng() * 0.42));
      else B.addBox(x + w / 2 + 0.05, wy, wz, 0.08, 1.35, 1.38, '#121730');
    }
    const colsZ = Math.max(3, Math.round((w - 2.5) / 2.6));
    for (let c = 0; c < colsZ; c++) {
      const wx = x - (w - 2.8) / 2 + c * (w - 2.8) / (colsZ - 1);
      for (const side of [-1, 1]) {
        if (rng() < 0.5) G.addBox(wx, wy, z + side * (d / 2 + 0.05), 1.42, 1.35, 0.08, shade(WINDOW_COLORS[(rng() * WINDOW_COLORS.length) | 0], 0.3 + rng() * 0.38));
      }
    }
  }
  // Vertical neon accent + crown light
  G.addBox(x + w / 2 + 0.13, h * 0.55 + 1.5, z - d / 2 + 0.75, 0.11, h * 0.8, 0.11, shade(neon, 0.9));
  if (index % 2 === 0) G.addBox(x + w / 2 + 0.13, h * 0.55 + 1.5, z + d / 2 - 0.75, 0.11, h * 0.8, 0.11, shade(neon, 0.72));
  G.addBox(x + w / 2 + 0.05, h + 0.45, z, 0.09, 0.14, d * 0.86, shade(neon, 0.9));
  // Antenna with beacon
  if (index % 3 === 0) {
    B.addBox(x - w * 0.15, h + 3.2, z + d * 0.16, 0.2, 5.0, 0.2, '#d4cde8');
    G.addBox(x - w * 0.15, h + 5.8, z + d * 0.16, 0.26, 0.26, 0.26, '#ff4d5e');
  }
  // Occasional huge roof sign
  if (index === 2 || index === 6 || index === 9) {
    const text = index === 2 ? 'LEONIDA' : index === 6 ? 'VICE CITY' : 'NIGHT LIFE';
    const rs = makeSignTexture(text, { color: index === 6 ? '#ff2e93' : '#2ff3ff', fill: '#fff8fd', fontSize: 122, pad: 34 });
    const sw = Math.min(w + 5, 18), sh = Math.min(5.4, sw / rs.aspect);
    const sm = makeSignPlane(rs, Math.min(sw, sh * rs.aspect), { opacity: 0.96 });
    sm.rotation.y = Math.PI / 2; sm.position.set(x + w / 2 + 1.6, h + 1.0 + sh / 2, z);
    ctx.scene.add(sm); signs.push(sm);
    B.addBox(x + w / 2 + 1.0, h + 1.0 + sh * 0.42, z - 2.8, 0.16, sh * 0.84, 0.16, '#17142c');
    B.addBox(x + w / 2 + 1.0, h + 1.0 + sh * 0.42, z + 2.8, 0.16, sh * 0.84, 0.16, '#17142c');
  }
}

export function buildArchitecture(ctx) {
  OCEAN_HOTELS.forEach((spec, i) => addOceanHotel(ctx, spec, i));
  COLLINS_HOTELS.forEach((spec, i) => {
    const o = addCollinsTower(ctx, spec, i);
    if (i === 2 || i === 7) COLLINS_HOTELS[i]._z = spec.z; // no-op, keeps spec references stable
    return o;
  });

  // Background skyline: two staggered rows of tall towers west of Collins
  const rng = mulberry32(8088);
  const colors = ['#1c2148', '#252652', '#322550', '#1c2f4a', '#2b2440', '#3a2a58', '#1f2852'];
  const neons = ['#ff2e93', '#2ff3ff', '#ffd166', '#b06bff', '#ff7a59'];
  let bi = 0;
  for (let z = -154; z <= 158; z += 24.5) {
    const h = 44 + rng() * 34 + (bi % 3 === 0 ? 10 : 0);
    const x = -91 + (rng() - 0.5) * 6;
    addSkylineTower(ctx, x, z + (rng() - 0.5) * 3, 15, 19.5, h, colors[bi % colors.length], neons[bi % neons.length], rng, bi);
    bi++;
  }
  // Second, farther row peeking through gaps
  for (let z = -140; z <= 150; z += 34) {
    const h = 62 + rng() * 34;
    addSkylineTower(ctx, -111 - rng() * 6, z + rng() * 5, 17, 22, h, colors[(bi + 2) % colors.length], neons[(bi + 1) % neons.length], rng, bi + 20);
    bi++;
  }
}

export function makePosterTextures() {
  return [0, 1, 2, 3].map(k => {
    const t = new THREE.CanvasTexture(makePosterCanvas(k % 3)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  });
}
