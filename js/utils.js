import * as THREE from 'three';

// ── Math helpers ────────────────────────────────────────────────
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export function angleDelta(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
export function dampAngle(cur, target, lambda, dt) { return cur + angleDelta(cur, target) * (1 - Math.exp(-lambda * dt)); }
export function randRange(rng, a, b) { return a + (b - a) * rng(); }
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function formatMoney(n) { return Math.round(n).toLocaleString('en-US'); }

// ── Color cache ─────────────────────────────────────────────────
const COLOR_CACHE = new Map();
export function col(c) {
  if (c instanceof THREE.Color) return c;
  let v = COLOR_CACHE.get(c);
  if (!v) { v = new THREE.Color(c); COLOR_CACHE.set(c, v); }
  return v;
}

// ── Geometry builder: merges many colored primitives into one mesh ──
export class GeoBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; this.v = 0; }

  _vert(x, y, z, nx, ny, nz, c) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz);
    this.col.push(c.r, c.g, c.b);
    return this.v++;
  }

  addQuad(a, b, c, d, n, color) {
    const colr = col(color);
    const i = this.v;
    this._vert(a[0], a[1], a[2], n[0], n[1], n[2], colr);
    this._vert(b[0], b[1], b[2], n[0], n[1], n[2], colr);
    this._vert(c[0], c[1], c[2], n[0], n[1], n[2], colr);
    this._vert(d[0], d[1], d[2], n[0], n[1], n[2], colr);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** Axis-aligned (or Y-rotated) colored box. cy = center Y. */
  addBox(cx, cy, cz, w, h, d, color, rotY = 0, shade = 1, faceShade = true) {
    const base = col(color), cs = Math.cos(rotY), sn = Math.sin(rotY);
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const faces = [
      { n: [0, 0, 1], v: [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]], s: 1.0 },
      { n: [0, 0, -1], v: [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]], s: 0.86 },
      { n: [1, 0, 0], v: [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]], s: 0.95 },
      { n: [-1, 0, 0], v: [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]], s: 0.82 },
      { n: [0, 1, 0], v: [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]], s: 1.07 },
      { n: [0, -1, 0], v: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]], s: 0.62 },
    ];
    const tmp = new THREE.Color();
    for (const f of faces) {
      const s = faceShade ? f.s * shade : shade;
      tmp.copy(base).multiplyScalar(s);
      const fx = f.n[0] * cs + f.n[2] * sn, fz = -f.n[0] * sn + f.n[2] * cs;
      const pts = f.v.map(([x, y, z]) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs]);
      this.addQuad(pts[0], pts[1], pts[2], pts[3], [fx, f.n[1], fz], tmp);
    }
    return this;
  }

  /** Add an arbitrary BufferGeometry transformed by a Matrix4, with one color. */
  addGeometry(geometry, matrix, color, shade = 1) {
    const base = col(color);
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.attributes.position, n = g.attributes.normal;
    const v = new THREE.Vector3(), nn = new THREE.Vector3();
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const start = this.v;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      if (n) nn.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); else nn.set(0, 1, 0);
      this.pos.push(v.x, v.y, v.z); this.nor.push(nn.x, nn.y, nn.z);
      this.col.push(base.r * shade, base.g * shade, base.b * shade);
      this.v++;
    }
    for (let i = 0; i < p.count; i++) this.idx.push(start + i);
    if (g !== geometry) g.dispose();
    return this;
  }

  /** Column / cylinder between two Y heights. */
  addCylinder(cx, cy, cz, rTop, rBot, h, sides, color, rotY = 0, shade = 1, open = false) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, sides, 1, open);
    const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(cx, cy, cz);
    this.addGeometry(g, m, color, shade);
    g.dispose();
    return this;
  }

  addTorus(cx, cy, cz, radius, tube, color, rotX = Math.PI / 2, rotY = 0, rotZ = 0, shade = 1, radial = 6, tubular = 20) {
    const g = new THREE.TorusGeometry(radius, tube, radial, tubular);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ')).setPosition(cx, cy, cz);
    this.addGeometry(g, m, color, shade); g.dispose(); return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// ── Canvas & texture helpers ────────────────────────────────────
export function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
export function canvasTexture(canvas, { repeat = null, flipY = true, aniso = 1 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = flipY;
  tex.anisotropy = aniso;
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
  tex.needsUpdate = true;
  return tex;
}
export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
}

let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = makeCanvas(128, 128), x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.85)');
  g.addColorStop(0.42, 'rgba(255,255,255,.32)'); g.addColorStop(0.72, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c); _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}

let _shadowTex = null;
export function shadowTexture() {
  if (_shadowTex) return _shadowTex;
  const c = makeCanvas(128, 128), x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(4,2,14,.78)'); g.addColorStop(0.5, 'rgba(4,2,14,.52)'); g.addColorStop(1, 'rgba(4,2,14,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  _shadowTex = new THREE.CanvasTexture(c);
  return _shadowTex;
}

/** Neon display sign texture (horizontal or stacked vertical). */
export function makeSignTexture(text, {
  color = '#ff2e93', sub = null, fill = '#fff5fb', vertical = false,
  font = 'Bebas Neue', weight = 400, plaque = true, fontSize = 118, pad = 38,
  border = true, italic = false, width = null, height = null, underline = false,
  stroke = false,
} = {}) {
  const c = makeCanvas(16, 16), x = c.getContext('2d');
  const fpx = fontSize;
  const style = `${italic ? 'italic ' : ''}${weight} ${fpx}px "${font}", sans-serif`;
  x.font = style;
  let cw, ch;
  if (vertical) {
    const chars = [...text];
    cw = width || Math.ceil(fpx * 1.15 + pad * 2);
    ch = height || Math.ceil(chars.length * fpx * 0.9 + pad * 2 + (sub ? fpx * 0.4 : 0));
  } else {
    const lines = sub ? 2 : 1;
    const tw = Math.ceil(x.measureText(text).width);
    cw = width || Math.max(64, tw + pad * 2);
    ch = height || Math.ceil(fpx * (sub ? 1.95 : 1.08) + pad * 2);
    if (lines === 1) ch = height || Math.ceil(fpx * 1.06 + pad * 2);
  }
  c.width = cw; c.height = ch;
  // Resize resets context
  if (plaque) {
    x.fillStyle = 'rgba(8,4,24,.84)';
    roundRect(x, 3, 3, cw - 6, ch - 6, vertical ? 22 : 18); x.fill();
    const bg = x.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, 'rgba(255,255,255,.07)'); bg.addColorStop(0.45, 'rgba(255,255,255,0)'); bg.addColorStop(1, 'rgba(0,0,0,.25)');
    x.fillStyle = bg; roundRect(x, 3, 3, cw - 6, ch - 6, vertical ? 22 : 18); x.fill();
    if (border) {
      x.save(); x.strokeStyle = color; x.lineWidth = Math.max(3, cw * 0.008); x.shadowColor = color; x.shadowBlur = 18;
      roundRect(x, 8, 8, cw - 16, ch - 16, vertical ? 18 : 13); x.stroke(); x.restore();
    }
  }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = style;
  x.lineJoin = 'round';
  const glow = Math.max(10, fpx * 0.16);
  if (vertical) {
    const chars = [...text];
    const step = fpx * 0.9;
    let y = (ch - (chars.length - 1) * step) / 2 + (sub ? -fpx * 0.12 : 0);
    for (const chr of chars) {
      x.save();
      x.shadowColor = color; x.shadowBlur = glow * 1.4;
      x.fillStyle = color; x.fillText(chr, cw / 2, y);
      x.shadowBlur = glow * 0.55; x.fillText(chr, cw / 2, y);
      x.shadowBlur = 0; x.fillStyle = fill; x.fillText(chr, cw / 2, y);
      if (stroke) { x.strokeStyle = color; x.lineWidth = 2; x.strokeText(chr, cw / 2, y); }
      x.restore();
      y += step;
    }
    if (sub) { x.font = `700 ${Math.round(fpx * 0.24)}px "Inter", sans-serif`; x.fillStyle = fill; x.fillText(sub, cw / 2, ch - pad * 0.9); }
  } else {
    const ty = sub ? pad + fpx * 0.46 : ch * 0.5 - fpx * 0.02;
    x.save();
    x.shadowColor = color; x.shadowBlur = glow * 1.5; x.fillStyle = color; x.fillText(text, cw / 2, ty);
    x.shadowBlur = glow * 0.6; x.fillText(text, cw / 2, ty);
    x.shadowBlur = 0;
    const grad = x.createLinearGradient(0, ty - fpx * 0.5, 0, ty + fpx * 0.5);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.55, fill); grad.addColorStop(1, color);
    x.fillStyle = grad; x.fillText(text, cw / 2, ty);
    if (stroke) { x.strokeStyle = color; x.lineWidth = Math.max(2, fpx * 0.03); x.strokeText(text, cw / 2, ty); }
    x.restore();
    if (underGlow(x, cw, ty + fpx * 0.4, fpx, color, underline)) { /* noop */ }
    if (sub) {
      x.font = `700 ${Math.round(fpx * 0.22)}px "Inter", sans-serif`;
      x.fillStyle = color; x.shadowColor = color; x.shadowBlur = 8;
      x.fillText(sub, cw / 2, ch - pad - fpx * 0.14);
      x.shadowBlur = 0;
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  return { texture: t, aspect: cw / ch, canvas: c };
}
function underGlow() { return false; }

/** Plane mesh holding an additive/transparent sign texture. */
export function makeSignPlane(sign, width, { opacity = 1, additive = false, depthWrite = false } = {}) {
  const mat = new THREE.MeshBasicMaterial({
    map: sign.texture, transparent: true, opacity, depthWrite,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide, toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / sign.aspect), mat);
  mesh.userData.isSign = true;
  return mesh;
}

/** Simple glow sprite using additive blending (camera facing). */
export function glowSprite(color, size = 4, opacity = 0.85) {
  const mat = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const s = new THREE.Sprite(mat); s.scale.set(size, size, 1); return s;
}

/** Roadside / building billboard texture based on key art. */
export function makeBillboardCanvas(img) {
  const c = makeCanvas(1024, 512), x = c.getContext('2d');
  if (img) {
    const ar = img.width / img.height, car = c.width / c.height;
    let sw, sh, sx, sy;
    if (ar > car) { sh = img.height; sw = sh * car; sx = (img.width - sw) * 0.5; sy = 0; }
    else { sw = img.width; sh = sw / car; sx = 0; sy = (img.height - sh) * 0.4; }
    x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  } else {
    const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#ffb35c'); g.addColorStop(0.55, '#ff4f8e'); g.addColorStop(1, '#2a1757');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  }
  const gr = x.createLinearGradient(0, 0, 700, 0);
  gr.addColorStop(0, 'rgba(8,4,24,.93)'); gr.addColorStop(0.52, 'rgba(8,4,24,.68)'); gr.addColorStop(1, 'rgba(8,4,24,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 1024, 512);
  const gr2 = x.createLinearGradient(0, 360, 0, 512); gr2.addColorStop(0, 'rgba(8,4,24,0)'); gr2.addColorStop(1, 'rgba(8,4,24,.82)');
  x.fillStyle = gr2; x.fillRect(0, 0, 1024, 512);
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  x.fillStyle = '#2ff3ff'; x.font = '700 22px "Bebas Neue", sans-serif';
  x.fillText('ZEPHYR MOTORS · VICE CITY', 46, 78);
  x.fillStyle = '#fff'; x.shadowColor = '#ff2e93'; x.shadowBlur = 26; x.font = 'italic 400 132px "Anton", sans-serif';
  x.fillText('ZEPHYR GT', 38, 208); x.shadowBlur = 0;
  x.fillStyle = '#ffd166'; x.font = '400 54px "Bebas Neue", sans-serif'; x.fillText('OWN THE NIGHT.', 44, 278);
  x.fillStyle = 'rgba(255,255,255,.78)'; x.font = '500 21px "Inter", sans-serif';
  x.fillText('0–60 in 2.9s  ·  Twin-turbo V8  ·  Nitro ready', 46, 318);
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 8; x.strokeRect(8, 8, 1008, 496);
  x.strokeStyle = '#ff2e93'; x.lineWidth = 5; x.shadowColor = '#ff2e93'; x.shadowBlur = 16; x.strokeRect(14, 14, 996, 484); x.shadowBlur = 0;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function disposeObject(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) { if (m.map && m.map !== _glowTex && m.map !== _shadowTex) m.map.dispose?.(); m.dispose?.(); } }
  });
}
