import { WORLD, OCEAN_HOTELS, COLLINS_HOTELS, COLLECTIBLE_POS, LANDMARKS, M2_CHECKPOINTS, M2_FINISH, STUNTS } from './constants.js';
import { glowTexture } from './utils.js';

const CROSS_NAMES = { 140: 'SUNSET BLVD', 84: 'CORAL WAY', 28: 'VICE BLVD', '-28': 'FLAMINGO LN', '-84': 'PIER EXIT', '-140': 'PIER DISTRICT' };

function glowDot(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, color); g.addColorStop(0.3, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, 6.2832); ctx.fill(); ctx.restore();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
}

// ═════════════════════════════════════════════════════════════════
//  ROTATING MINIMAP (player-forward is always up)
// ═════════════════════════════════════════════════════════════════
export function drawMinimap(canvas, st) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, C = W / 2, R = C - 4;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#0d4566'; ctx.fillRect(0, 0, W, H);

  const S = 2.35; // pixels per metre
  const cosY = Math.cos(st.yaw), sinY = Math.sin(st.yaw), px = st.px, pz = st.pz;
  const M = (x, z) => {
    const dx = x - px, dz = z - pz;
    return [C + (-dx * cosY + dz * sinY) * S, C - (dx * sinY + dz * cosY) * S];
  };
  const poly = (pts, fill, stroke = null, lw = 1) => {
    ctx.beginPath();
    pts.forEach(([x, z], i) => { const p = M(x, z); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };
  const rect = (x0, z0, x1, z1, fill, stroke = null, lw = 1) => poly([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], fill, stroke, lw);

  // land, beach & blocks
  rect(-90, -230, 8.2, 230, '#221a3d');
  rect(8.2, -230, 25.5, 230, '#e6b983');
  rect(25.5, -230, 120, 230, '#0d4566');
  // sand / shore shimmer
  poly([[25.5, -230], [29.5, -230], [29.5, 230], [25.5, 230]].concat([[25.5, 230]]), 'rgba(255,255,255,.16)');
  // sidewalks
  rect(-9, -230, -5, 230, '#5b4b78'); rect(5, -230, 8.2, 230, '#5b4b78');
  rect(-49, -230, -43, 230, '#51446d'); rect(-33, -230, -27, 230, '#51446d');
  for (const cz of WORLD.crossZ) { rect(-90, cz - 6.2, 8.2, cz - 4.5, '#51446d'); rect(-90, cz + 4.5, 8.2, cz + 6.2, '#51446d'); }
  // roads
  const road = '#3c3558';
  rect(-5, -230, 5, 230, road); rect(-43, -230, -33, 230, road);
  for (const cz of WORLD.crossZ) rect(-90, cz - 4.5, 8.2, cz + 4.5, road);
  // lane centre hints
  ctx.strokeStyle = 'rgba(255,209,102,.5)'; ctx.lineWidth = 1.2; ctx.setLineDash([6, 7]);
  for (const rx of [0, -38]) { const a = M(rx, -230), b = M(rx, 230); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
  for (const cz of WORLD.crossZ) { const a = M(-90, cz), b = M(8.2, cz); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
  ctx.setLineDash([]);

  // pier
  rect(8.4, WORLD.pier.z - 3.2, 61, WORLD.pier.z + 3.2, '#8a6047');
  // beach ramp / stunt
  rect(STUNTS.ramp.x - STUNTS.ramp.w / 2, STUNTS.ramp.z - STUNTS.ramp.l / 2, STUNTS.ramp.x + STUNTS.ramp.w / 2, STUNTS.ramp.z + STUNTS.ramp.l / 2, '#ff4fa3');

  // buildings
  for (const h of OCEAN_HOTELS) {
    const lz = h.outer ? 16.2 : 21.2, nn = h.name === 'FLAMINGO' ? h.name : null;
    rect(-26.6, h.z - lz / 2, -8.85, h.z + lz / 2, '#5a3d86', 'rgba(255,255,255,.16)', 1);
    if (nn && Math.hypot(px + 17, pz - h.z) < 150) {
      const p = M(-17.5, h.z); ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(st.yaw);
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '700 16px "Bebas Neue",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('FLAMINGO', 0, 0); ctx.restore();
    }
  }
  for (const h of COLLINS_HOTELS) {
    const lz = h.outer ? 16.2 : 21.2;
    rect(-69, h.z - lz / 2, -49, h.z + lz / 2, '#43336f', 'rgba(255,255,255,.13)', 1);
  }
  // ferris wheel icon
  { const c = M(WORLD.pier.x, WORLD.pier.z); ctx.strokeStyle = '#ff7ac2'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(c[0], c[1], 8.2 * S, 0, 6.2832); ctx.stroke(); }
  // outside-zone wash
  const o = M(px, pz);

  // ── markers ────────────────────────────────────────────────
  // traffic (tiny cream dots)
  if (st.traffic) {
    ctx.fillStyle = 'rgba(255,246,232,.78)';
    for (const c of st.traffic) { const p = M(c.x, c.z); if (Math.hypot(p[0] - C, p[1] - C) < R - 6) { ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, 6.2832); ctx.fill(); } }
  }
  // flamingos
  for (let i = 0; i < COLLECTIBLE_POS.length; i++) {
    const f = COLLECTIBLE_POS[i], p = M(f.x, f.z);
    if (Math.hypot(p[0] - C, p[1] - C) > R - 10) continue;
    if (st.collected && st.collected[i]) {
      ctx.strokeStyle = 'rgba(255,120,180,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, 6.2832); ctx.stroke();
    } else {
      glowDot(ctx, p[0], p[1], 3.4, '#ff5fb0');
    }
  }
  // cops (flashing red / blue)
  if (st.cops) {
    const phase = (st.time * 4) % 1;
    for (const c of st.cops) {
      const p = M(c.x, c.z);
      if (Math.hypot(p[0] - C, p[1] - C) > R + 16) continue;
      glowDot(ctx, p[0], p[1], 4.4, phase < 0.5 ? '#ff3b5c' : '#3b8dff');
    }
  }
  // mission route + objective
  if (st.route && st.route.length) {
    ctx.strokeStyle = 'rgba(255,209,102,.85)'; ctx.lineWidth = 3.2; ctx.setLineDash([8, 7]); ctx.lineDashOffset = -st.time * 22;
    ctx.beginPath();
    const start = M(st.px, st.pz);
    ctx.moveTo(start[0], start[1]);
    for (const q of st.route) { const p = M(q.x, q.z); ctx.lineTo(p[0], p[1]); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (st.target) {
    const p = M(st.target.x, st.target.z);
    // clamp to the edge of the dial if off-screen
    let dx = p[0] - C, dy = p[1] - C, d = Math.hypot(dx, dy);
    const lim = R - 16; if (d > lim) { dx = dx / d * lim; dy = dy / d * lim; d = lim; }
    const gx = C + dx, gy = C + dy;
    const pulse = 1 + 0.16 * Math.sin(st.time * 5);
    ctx.save(); ctx.translate(gx, gy);
    ctx.strokeStyle = 'rgba(255,209,102,.6)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 11 * pulse, 0, 6.2832); ctx.stroke();
    ctx.rotate(Math.PI / 4); ctx.fillStyle = '#ffd166'; ctx.fillRect(-6, -6, 12, 12);
    ctx.strokeStyle = '#341b08'; ctx.lineWidth = 2; ctx.strokeRect(-6, -6, 12, 12);
    ctx.restore();
  }
  // hideout / landmarks small
  if (st.landmarks) {
    for (const lm of LANDMARKS) {
      const p = M(lm.x, lm.z);
      if (Math.hypot(p[0] - C, p[1] - C) > R - 8) continue;
      ctx.fillStyle = 'rgba(47,243,255,.9)'; ctx.beginPath(); ctx.arc(p[0], p[1], 2.8, 0, 6.2832); ctx.fill();
    }
  }

  // vignette + player arrow
  ctx.restore();
  const grd = ctx.createRadialGradient(C, C, R * 0.58, C, C, R);
  grd.addColorStop(0, 'rgba(8,4,22,0)'); grd.addColorStop(1, 'rgba(8,4,22,.55)');
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(C, C, R, 0, 6.2832); ctx.fill();

  ctx.save(); ctx.translate(C, C);
  // view cone
  const cone = ctx.createLinearGradient(0, 0, 0, -70);
  cone.addColorStop(0, 'rgba(255,255,255,.26)'); cone.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-42, -64); ctx.lineTo(42, -64); ctx.closePath(); ctx.fill();
  ctx.fillStyle = st.mode === 'car' ? '#ffffff' : '#7dffd4';
  ctx.strokeStyle = '#1a0b2c'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(11, 12); ctx.lineTo(0, 5.5); ctx.lineTo(-11, 12); ctx.closePath();
  ctx.stroke(); ctx.fill();
  ctx.restore();
}

// ═════════════════════════════════════════════════════════════════
//  FULL-SCREEN LEONIDA MAP (north up, city strip on the left coast)
// ═════════════════════════════════════════════════════════════════
export function drawBigMap(canvas, st) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const SC = (H - 56) / 350; // px per metre so the whole city fits vertically
  const OX = 300, OY = H / 2;
  const X = (x) => OX + x * SC, Z = (z) => OY + z * SC;
  const rect = (x0, z0, x1, z1, fill, stroke = null, lw = 1) => {
    ctx.beginPath(); ctx.rect(X(x0), Z(z0), (x1 - x0) * SC, (z1 - z0) * SC);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };

  // ── ocean backdrop ─────────────────────────────────────────
  const sea = ctx.createLinearGradient(X(24), 0, W, H);
  sea.addColorStop(0, '#124b76'); sea.addColorStop(0.35, '#0e3560'); sea.addColorStop(0.75, '#141c4a'); sea.addColorStop(1, '#190f38');
  ctx.fillStyle = sea; ctx.fillRect(0, 0, W, H);
  // stylised sea texture
  ctx.save(); ctx.strokeStyle = 'rgba(120,220,255,.08)'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 16; i++) {
    const sx = X(26) + i * 54 + 24;
    ctx.beginPath();
    for (let y = -20; y <= H + 20; y += 26) {
      const wave = Math.sin(y * 0.045 + i * 1.3) * 7;
      y === -20 ? ctx.moveTo(sx + wave, y) : ctx.lineTo(sx + wave, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  // sun reflection column
  const sun = ctx.createLinearGradient(0, 120, 0, 700);
  sun.addColorStop(0, 'rgba(255,170,90,0)'); sun.addColorStop(0.35, 'rgba(255,150,95,.2)'); sun.addColorStop(1, 'rgba(255,80,160,.12)');
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = sun;
  for (let i = 0; i < 16; i++) {
    const yy = 150 + i * 38, w = 60 + i * 22 + Math.sin(i * 1.7) * 26;
    ctx.globalAlpha = 0.24 - i * 0.008;
    ctx.beginPath(); ctx.ellipse(X(24) + 150 + i * 30, yy, w * 0.55, 5 + i * 0.35, 0, 0, 6.283); ctx.fill();
  }
  ctx.restore();

  // ── land mass (everything west of the shoreline) ───────────
  const shoreX = X(25.5);
  const land = ctx.createLinearGradient(0, 0, shoreX, 0);
  land.addColorStop(0, '#150e2c'); land.addColorStop(0.55, '#1d1638'); land.addColorStop(1, '#2a1f45');
  ctx.fillStyle = land; ctx.fillRect(0, 0, shoreX, H);
  // glow along coast
  ctx.fillStyle = 'rgba(255,120,170,.10)'; ctx.fillRect(X(8.2), 0, shoreX - X(8.2), H);
  // faint inland grid
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.035)'; ctx.lineWidth = 1;
  for (let gx = 0; gx < shoreX; gx += 38) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
  for (let gy = 0; gy < H; gy += 38) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(shoreX, gy); ctx.stroke(); }
  ctx.restore();

  // beach sand
  const sand = ctx.createLinearGradient(X(8.2), 0, X(26), 0);
  sand.addColorStop(0, '#c99c6c'); sand.addColorStop(0.55, '#ecc48e'); sand.addColorStop(1, '#f6dcae');
  ctx.fillStyle = sand; ctx.fillRect(X(8.2), Z(-176), (25.5 - 8.2) * SC, 352 * SC);
  // surf line
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let z = -176; z <= 176; z += 4) {
    const wobble = Math.sin(z * 0.19) * 4 + Math.sin(z * 0.07) * 3;
    z === -176 ? ctx.moveTo(X(25.5) + 8 + wobble, Z(z)) : ctx.lineTo(X(25.5) + 8 + wobble, Z(z));
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160,235,255,.35)'; ctx.lineWidth = 2; ctx.beginPath();
  for (let z = -176; z <= 176; z += 4) { const wobble = Math.sin(z * 0.15 + 2) * 5; z === -176 ? ctx.moveTo(X(25.5) + 24 + wobble, Z(z)) : ctx.lineTo(X(25.5) + 24 + wobble, Z(z)); }
  ctx.stroke(); ctx.restore();

  // ── roads ──────────────────────────────────────────────────
  // sidewalks
  ctx.fillStyle = '#4c3f68';
  ctx.fillRect(X(-9), Z(-174), 4 * SC, 348 * SC); ctx.fillRect(X(5), Z(-174), 3.2 * SC, 348 * SC);
  ctx.fillRect(X(-49), Z(-174), 6 * SC, 348 * SC); ctx.fillRect(X(-33), Z(-174), 6 * SC, 348 * SC);
  for (const cz of WORLD.crossZ) { ctx.fillRect(X(-76), Z(cz - 6.2), (84.2) * SC, 1.7 * SC); ctx.fillRect(X(-76), Z(cz + 4.5), (84.2) * SC, 1.7 * SC); }
  // asphalt
  const asphalt = '#352f52';
  ctx.fillStyle = asphalt;
  ctx.fillRect(X(-5), Z(-176), 10 * SC, 352 * SC); ctx.fillRect(X(-43), Z(-176), 10 * SC, 352 * SC);
  for (const cz of WORLD.crossZ) ctx.fillRect(X(-76), Z(cz - 4.5), 84 * SC, 9 * SC);
  // road centre lines
  ctx.save(); ctx.setLineDash([10, 9]); ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(255,209,102,.72)';
  for (const rx of [0, -38]) { ctx.beginPath(); ctx.moveTo(X(rx), Z(-176)); ctx.lineTo(X(rx), Z(176)); ctx.stroke(); }
  for (const cz of WORLD.crossZ) { ctx.beginPath(); ctx.moveTo(X(-76), Z(cz)); ctx.lineTo(X(8), Z(cz)); ctx.stroke(); }
  ctx.setLineDash([]);
  // edge lines
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5;
  for (const rx of [-5, 5, -43, -33]) { ctx.beginPath(); ctx.moveTo(X(rx), Z(-176)); ctx.lineTo(X(rx), Z(176)); ctx.stroke(); }
  for (const cz of WORLD.crossZ) { ctx.beginPath(); ctx.moveTo(X(-76), Z(cz - 4.5)); ctx.lineTo(X(8), Z(cz - 4.5)); ctx.moveTo(X(-76), Z(cz + 4.5)); ctx.lineTo(X(8), Z(cz + 4.5)); ctx.stroke(); }
  ctx.restore();

  // ── buildings ──────────────────────────────────────────────
  const bColors = ['#6a4a9c', '#5d4190', '#7a4d98', '#56428d', '#6d4c99'];
  OCEAN_HOTELS.forEach((h, i) => {
    const lz = h.outer ? 16.2 : 21.2;
    rect(-26.6, h.z - lz / 2, -8.85, h.z + lz / 2, bColors[i % bColors.length], 'rgba(255,170,220,.35)', 1.4);
    ctx.fillStyle = 'rgba(255,255,255,.09)'; ctx.fillRect(X(-26.6), Z(h.z - lz / 2), (17.75) * SC, 2.2);
  });
  COLLINS_HOTELS.forEach((h, i) => {
    const lz = h.outer ? 16.2 : 21.2;
    rect(-69, h.z - lz / 2, -49, h.z + lz / 2, i % 2 ? '#483a7c' : '#513a85', 'rgba(150,230,255,.28)', 1.4);
    // tower core
    rect(-64, h.z - lz * 0.26, -54, h.z + lz * 0.26, 'rgba(20,12,44,.4)');
  });
  // distant skyline blocks
  ctx.save(); ctx.fillStyle = 'rgba(70,58,120,.55)';
  for (let z = -156; z <= 158; z += 24.5) ctx.fillRect(X(-100), Z(z - 9), 12 * SC, 19 * SC);
  ctx.restore();

  // pier + ferris wheel
  ctx.fillStyle = '#9b6d4f'; ctx.fillRect(X(8.4), Z(WORLD.pier.z - 3.2), (61 - 8.4) * SC, 6.4 * SC);
  ctx.strokeStyle = 'rgba(255,225,190,.35)'; ctx.lineWidth = 1;
  for (let x = 10; x < 61; x += 3) { ctx.beginPath(); ctx.moveTo(X(x), Z(WORLD.pier.z - 3.2)); ctx.lineTo(X(x), Z(WORLD.pier.z + 3.2)); ctx.stroke(); }
  {
    const cx = X(WORLD.pier.x), cy = Z(WORLD.pier.z), r = 8.2 * SC;
    ctx.strokeStyle = '#ff7ac2'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = 'rgba(47,243,255,.7)'; ctx.lineWidth = 1.6;
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke(); }
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, 6.2832); ctx.fill();
  }
  // stunt ramp
  rect(STUNTS.ramp.x - 3.2, STUNTS.ramp.z - 3.7, STUNTS.ramp.x + 3.2, STUNTS.ramp.z + 3.7, 'rgba(255,79,163,.8)');

  // ── labels ─────────────────────────────────────────────────
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // ocean title
  ctx.fillStyle = 'rgba(170,235,255,.5)'; ctx.font = '400 44px "Bebas Neue", sans-serif';
  ctx.save(); ctx.translate(X(60) + 460, H * 0.42); ctx.rotate(0); ctx.fillText('A T L A N T I C   O C E A N', 0, 0); ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.font = '600 13px "Inter", sans-serif';
  ctx.fillText('SUNSET COAST · LEONIDA', X(60) + 460, H * 0.42 + 34);
  // street labels
  const streetLabel = (text, x, z, rot = -Math.PI / 2, color = 'rgba(255,238,214,.85)', size = 17) => {
    ctx.save(); ctx.translate(X(x), Z(z)); ctx.rotate(rot); ctx.fillStyle = color; ctx.font = `400 ${size}px "Bebas Neue", sans-serif`;
    ctx.fillText(text, 0, 0); ctx.restore();
  };
  streetLabel('OCEAN DRIVE', 0, 56);
  streetLabel('OCEAN DRIVE', 0, -52);
  streetLabel('COLLINS AVENUE', -38, 60);
  streetLabel('COLLINS AVENUE', -38, -40);
  streetLabel('VICE BEACH', 17, 4, -Math.PI / 2, 'rgba(56,30,40,.72)', 16);
  for (const cz of WORLD.crossZ) streetLabel(CROSS_NAMES[String(cz)], -62, cz - 6.4, 0, 'rgba(255,238,214,.55)', 12);
  // landmarks
  for (const lm of LANDMARKS) {
    const lx = X(lm.x), ly = Z(lm.z);
    glowDotArt(ctx, lx, ly, 4, '#2ff3ff');
    ctx.fillStyle = 'rgba(220,252,255,.9)'; ctx.font = '400 15px "Bebas Neue", sans-serif';
    ctx.textAlign = lm.x > 0 && lm.icon === 'pier' ? 'left' : 'center';
    const off = lm.icon === 'pier' ? 12 : 0;
    ctx.fillText(lm.label, lx + off, ly + (lm.icon === 'pier' ? 24 : 24));
    ctx.textAlign = 'center';
  }
  ctx.restore();

  // ── mission route ──────────────────────────────────────────
  if (st.route && st.route.length) {
    ctx.save(); ctx.strokeStyle = 'rgba(255,209,102,.9)'; ctx.lineWidth = 4; ctx.setLineDash([13, 10]); ctx.lineDashOffset = -st.time * 26; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(X(st.px), Z(st.pz));
    for (const q of st.route) ctx.lineTo(X(q.x), Z(q.z));
    ctx.stroke(); ctx.restore();
    st.route.forEach((q, i) => {
      const last = i === st.route.length - 1;
      ctx.fillStyle = last ? '#ffd166' : 'rgba(255,209,102,.85)';
      ctx.beginPath(); ctx.arc(X(q.x), Z(q.z), last ? 7 : 5, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,10,.8)'; ctx.lineWidth = 2; ctx.stroke();
    });
  }

  // ── flamingos ──────────────────────────────────────────────
  COLLECTIBLE_POS.forEach((f, i) => {
    const fx = X(f.x), fy = Z(f.z);
    if (st.collected && st.collected[i]) {
      ctx.strokeStyle = 'rgba(255,120,180,.55)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(fx, fy, 6, 0, 6.2832); ctx.stroke();
    } else {
      glowDotArt(ctx, fx, fy, 5, '#ff5fb0');
      ctx.strokeStyle = 'rgba(20,6,30,.85)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
  });

  // ── cops ───────────────────────────────────────────────────
  if (st.cops) {
    const phase = (st.time * 4) % 1;
    for (const c of st.cops) glowDotArt(ctx, X(c.x), Z(c.z), 5.5, phase < 0.5 ? '#ff3b5c' : '#3b8dff');
  }

  // ── objective ──────────────────────────────────────────────
  if (st.target) {
    const tx = X(st.target.x), ty = Z(st.target.z);
    const pulse = 1 + 0.2 * Math.sin(st.time * 5);
    ctx.save(); ctx.translate(tx, ty);
    ctx.strokeStyle = 'rgba(255,209,102,.65)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 19 * pulse, 0, 6.2832); ctx.stroke();
    ctx.rotate(Math.PI / 4); ctx.fillStyle = '#ffd166'; ctx.fillRect(-9, -9, 18, 18);
    ctx.strokeStyle = '#2a1508'; ctx.lineWidth = 2.5; ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    if (st.target.label) {
      ctx.font = '400 18px "Bebas Neue", sans-serif'; ctx.textAlign = 'center';
      const tw = ctx.measureText(st.target.label).width + 18;
      ctx.fillStyle = 'rgba(10,5,24,.82)'; ctx.fillRect(tx - tw / 2, ty - 52, tw, 24);
      ctx.strokeStyle = 'rgba(255,209,102,.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(tx - tw / 2, ty - 52, tw, 24);
      ctx.fillStyle = '#ffe8ad'; ctx.fillText(st.target.label, tx, ty - 34);
    }
  }

  // ── player marker ──────────────────────────────────────────
  {
    const pxm = X(st.px), pym = Z(st.pz);
    const halo = ctx.createRadialGradient(pxm, pym, 0, pxm, pym, 44);
    halo.addColorStop(0, 'rgba(255,255,255,.34)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(pxm, pym, 44, 0, 6.2832); ctx.fill();
    ctx.save(); ctx.translate(pxm, pym); ctx.rotate(Math.PI - st.yaw);
    ctx.fillStyle = st.mode === 'car' ? '#ffffff' : '#7dffd4';
    ctx.strokeStyle = '#150a28'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(11, 12); ctx.lineTo(0, 5); ctx.lineTo(-11, 12); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.restore();
  }

  // ── chrome: frame, compass, scale bar ──────────────────────
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; ctx.strokeRect(7, 7, W - 14, H - 14);
  // compass rose
  const crx = W - 92, cry = 100;
  ctx.translate(crx, cry);
  ctx.fillStyle = 'rgba(8,4,22,.6)'; ctx.beginPath(); ctx.arc(0, 0, 54, 0, 6.2832); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 54, 0, 6.2832); ctx.stroke();
  ctx.fillStyle = '#ff4fa3'; ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(9, 0); ctx.lineTo(0, -6); ctx.lineTo(-9, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.moveTo(0, 40); ctx.lineTo(9, 0); ctx.lineTo(0, 6); ctx.lineTo(-9, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(0, 8); ctx.lineTo(6, 0); ctx.lineTo(0, -8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-40, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0); ctx.lineTo(0, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '400 22px "Bebas Neue", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', 0, -66);
  ctx.restore();
  // scale bar
  ctx.save(); ctx.fillStyle = 'rgba(8,4,22,.62)'; ctx.fillRect(W - 210, H - 62, 184, 38);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath();
  const sbx = W - 192, sby = H - 32, sbw = 25 * SC;
  ctx.moveTo(sbx, sby - 7); ctx.lineTo(sbx, sby); ctx.lineTo(sbx + sbw, sby); ctx.lineTo(sbx + sbw, sby - 7); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '500 11px "Inter", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('0', sbx - 3, sby - 11); ctx.fillText('25 m', sbx + sbw - 10, sby - 11);
  ctx.restore();
}

function glowDotArt(ctx, x, y, r, color) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
  g.addColorStop(0, color); g.addColorStop(0.35, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.4; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, 6.2832); ctx.fill();
  ctx.restore();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
}
