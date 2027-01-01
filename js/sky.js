import * as THREE from 'three';
import { SUN_DIR, WORLD } from './constants.js';
import { makeCanvas, canvasTexture, mulberry32, clamp } from './utils.js';

// ─────────────────────────────────────────────────────────────────
//  SKY DOME — painted sunset shader
// ─────────────────────────────────────────────────────────────────
export function buildSky(scene) {
  const geo = new THREE.SphereGeometry(880, 48, 28);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSunDir: { value: SUN_DIR.clone() }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform vec3 uSunDir; uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p){
        float f = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { f += a * noise(p); p = p * 2.03 + vec2(17.1, 3.7); a *= 0.5; }
        return f;
      }
      void main(){
        vec3 d = normalize(vDir);
        float y = max(d.y, 0.0);
        float sd = max(dot(d, uSunDir), 0.0);
        // layered horizon → zenith gradient
        vec3 col = mix(vec3(1.0, 0.52, 0.36), vec3(0.98, 0.34, 0.5), smoothstep(0.0, 0.13, y));
        col = mix(col, vec3(0.52, 0.23, 0.55), smoothstep(0.08, 0.3, y));
        col = mix(col, vec3(0.17, 0.13, 0.42), smoothstep(0.22, 0.56, y));
        col = mix(col, vec3(0.035, 0.045, 0.19), smoothstep(0.45, 0.95, y));
        // warm scattering around sun
        col = mix(col, vec3(1.0, 0.67, 0.34), pow(sd, 5.0) * 0.5 * (1.0 - smoothstep(0.0, 0.5, y)));
        col += vec3(1.0, 0.43, 0.25) * pow(sd, 26.0) * 0.42;
        // low horizon haze
        col = mix(col, vec3(1.0, 0.58, 0.44), exp(-y * 17.0) * 0.3);
        // huge setting sun
        float disc = smoothstep(0.9978, 0.99905, dot(d, uSunDir));
        vec3 sunTop = vec3(1.0, 0.88, 0.55);
        vec3 sunBot = vec3(1.0, 0.3, 0.48);
        vec3 sunCol = mix(sunBot, sunTop, smoothstep(-0.02, 0.12, d.y - uSunDir.y + 0.08));
        col = mix(col, sunCol, disc);
        col += vec3(1.0, 0.45, 0.3) * smoothstep(0.986, 0.998, dot(d, uSunDir)) * (1.0 - disc) * 0.35;
        // rolling lit clouds
        vec2 cuv = d.xz / (y + 0.16) * 1.12;
        cuv.x += uTime * 0.0045;
        float n = fbm(cuv * vec2(0.82, 1.28) + vec2(0.0, uTime * 0.003));
        float n2 = fbm(cuv * 2.45 + vec2(4.1, 1.7));
        float cloud = smoothstep(0.45, 0.7, n + n2 * 0.16 - y * 0.12);
        cloud *= smoothstep(0.0, 0.055, y) * (1.0 - smoothstep(0.52, 0.86, y));
        float lit = pow(sd, 2.4);
        vec3 cShadow = vec3(0.25, 0.13, 0.39);
        vec3 cLight = mix(vec3(1.0, 0.5, 0.63), vec3(1.0, 0.78, 0.5), lit);
        vec3 cCol = mix(cShadow, cLight, smoothstep(0.38, 0.84, n2 * 0.42 + lit * 0.55 + 0.22));
        cCol += vec3(1.0, 0.5, 0.36) * cloud * pow(sd, 7.0) * 0.4;
        cCol *= 0.72 + 0.4 * smoothstep(0.5, 0.82, n);
        col = mix(col, cCol, cloud * 0.9);
        // thin high cirrus
        float cirrus = smoothstep(0.56, 0.82, fbm(vec2(cuv.x * 0.5 + 11.0, cuv.y * 2.2))) * smoothstep(0.22, 0.42, y) * 0.2;
        col = mix(col, vec3(1.0, 0.62, 0.7), cirrus);
        // below horizon fill
        col = mix(col, vec3(0.22, 0.1, 0.27), smoothstep(0.0, -0.1, d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = -20;
  scene.add(mesh);
  return { mesh, mat };
}

// ─────────────────────────────────────────────────────────────────
//  OCEAN — animated turquoise water with foam & sun glitter
// ─────────────────────────────────────────────────────────────────
export function buildOcean(scene) {
  const geo = new THREE.PlaneGeometry(520, 720, 90, 130);
  geo.rotateX(-Math.PI / 2);
  geo.translate(WORLD.waterEdge + 260, 0.03, 0);
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: { uTime: { value: 0 }, uSunDir: { value: SUN_DIR.clone() } },
    vertexShader: /* glsl */`
      uniform float uTime;
      varying vec3 vW; varying float vWave;
      void main(){
        vec3 p = position;
        float shore = smoothstep(24.5, 42.0, p.x);
        float w1 = sin(p.x * 0.42 + uTime * 1.2) * 0.5;
        float w2 = sin(p.z * 0.2 - uTime * 0.82 + p.x * 0.16) * 0.34;
        float w3 = sin((p.x + p.z) * 0.6 + uTime * 1.85) * 0.16;
        float amp = mix(0.018, 0.2, shore);
        p.y += (w1 + w2 + w3) * amp;
        vWave = w1 + w2 + w3; vW = p;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform float uTime; uniform vec3 uSunDir;
      varying vec3 vW; varying float vWave;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      void main(){
        float dx = vW.x - 24.0;
        float dist = clamp(dx / 250.0, 0.0, 1.0);
        vec3 shallow = vec3(0.06, 0.72, 0.72);
        vec3 mid = vec3(0.035, 0.44, 0.62);
        vec3 deep = vec3(0.035, 0.12, 0.35);
        vec3 water = mix(shallow, mid, smoothstep(0.0, 0.16, dist));
        water = mix(water, deep, smoothstep(0.12, 0.68, dist));
        water = mix(water, vec3(0.12, 0.25, 0.55), smoothstep(0.4, 1.0, dist) * 0.7);
        // drifting ripple detail
        float t = uTime;
        float r1 = noise(vec2(vW.x * 0.85 - t * 0.42, vW.z * 0.26 + t * 0.14));
        float r2 = noise(vec2(vW.x * 2.1 + t * 0.27, vW.z * 1.05 - t * 0.2));
        float r3 = noise(vec2(vW.z * 3.1 + t * 0.22, vW.x * 3.6 + t * 0.5));
        vec3 n = normalize(vec3((r1 - 0.5) * 0.42 + (r3 - 0.5) * 0.22, 1.0, (r2 - 0.5) * 0.55));
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, n);
        float sd = max(dot(R, uSunDir), 0.0);
        // bright glitter path toward sun
        float spec = pow(sd, 70.0);
        float specWide = pow(sd, 11.0);
        float sparkle = smoothstep(0.72, 0.95, r3) * pow(sd, 7.0);
        water += vec3(1.0, 0.58, 0.32) * (spec * 2.6 + specWide * 0.34);
        water += vec3(1.0, 0.82, 0.62) * sparkle * 0.85 * (1.0 - smoothstep(0.3, 0.8, dist));
        // sky reflection tint
        float fres = pow(1.0 - max(dot(V, vec3(0.0, 1.0, 0.0)), 0.0), 3.0);
        water = mix(water, vec3(0.97, 0.44, 0.55), fres * 0.34);
        // dark troughs bring out wave motion
        water += vec3(0.05, 0.18, 0.2) * smoothstep(0.1, 0.9, vWave) * 0.28;
        // shoreline foam bands
        float wav = sin(vW.z * 0.24 + t * 0.7) * 0.8 + sin(vW.z * 0.11 - t * 0.45) * 0.65;
        float line1 = 25.8 + wav + (r1 - 0.5) * 0.8;
        float foam = smoothstep(1.15, 0.0, abs(vW.x - line1));
        float line2 = 29.6 + wav * 0.6 + sin(t * 0.55) * 0.9 + (r2 - 0.5) * 0.8;
        float foam2 = smoothstep(0.48, 0.0, abs(vW.x - line2)) * 0.6;
        float lace = smoothstep(0.52, 0.75, noise(vec2(vW.x * 2.2 + t * 0.15, vW.z * 0.7))) * smoothstep(31.0, 26.0, vW.x) * 0.55;
        float f = clamp(foam * 0.92 + foam2 + lace, 0.0, 1.0);
        water = mix(water, vec3(1.0, 0.96, 0.93), f);
        gl_FragColor = vec4(water, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = -2;
  scene.add(mesh);
  return { mesh, mat };
}

// ─────────────────────────────────────────────────────────────────
//  GROUND CANVAS — entire city painted into one crisp texture
// ─────────────────────────────────────────────────────────────────
export function buildGround(scene, palmList, lampList, renderer) {
  const W = 1024, H = 2048;
  const X0 = -140, X1 = 30, Z0 = -180, Z1 = 180;
  const gx = x => (x - X0) / (X1 - X0) * W;
  const gz = z => (z - Z0) / (Z1 - Z0) * H;
  const c = makeCanvas(W, H), x = c.getContext('2d');
  const rng = mulberry32(1337);
  const sx = W / (X1 - X0), sz = H / (Z1 - Z0);
  const rect = (x0, z0, x1, z1, fill) => { x.fillStyle = fill; x.fillRect(gx(x0), gz(z0), (x1 - x0) * sx, (z1 - z0) * sz); };
  const line = (x0, z0, x1, z1, w, stroke, dash = null) => {
    x.save(); x.strokeStyle = stroke; x.lineWidth = w; x.lineCap = 'butt';
    if (dash) x.setLineDash(dash); x.beginPath(); x.moveTo(gx(x0), gz(z0)); x.lineTo(gx(x1), gz(z1)); x.stroke(); x.restore();
  };
  const speckle = (x0, z0, x1, z1, n, colors, minR = 0.4, maxR = 1.8) => {
    for (let i = 0; i < n; i++) {
      const px = gx(x0 + rng() * (x1 - x0)), pz = gz(z0 + rng() * (z1 - z0));
      x.fillStyle = colors[(rng() * colors.length) | 0]; x.globalAlpha = 0.1 + rng() * 0.3;
      x.beginPath(); x.arc(px, pz, minR + rng() * (maxR - minR), 0, 6.283); x.fill();
    }
    x.globalAlpha = 1;
  };
  const isNearCross = (z, pad) => WORLD.crossZ.some(c => Math.abs(z - c) < WORLD.crossHalf + pad);

  // 1) Base inland earth
  const inland = x.createLinearGradient(gx(-140), 0, gx(8), 0);
  inland.addColorStop(0, '#17142b'); inland.addColorStop(0.55, '#221b36'); inland.addColorStop(1, '#2d2442');
  x.fillStyle = inland; x.fillRect(0, 0, gx(8), H);

  // 2) Beach sand from x=8 to 30
  const sand = x.createLinearGradient(gx(8), 0, gx(30), 0);
  sand.addColorStop(0, '#e8bd90'); sand.addColorStop(0.25, '#f0c99a'); sand.addColorStop(0.55, '#e3b082');
  sand.addColorStop(0.72, '#c98d6d'); sand.addColorStop(0.82, '#a66b62'); sand.addColorStop(1, '#7c515c');
  x.fillStyle = sand; x.fillRect(gx(8), 0, gx(30) - gx(8), H);
  speckle(8.5, -178, 24, 178, 1700, ['#fff1d4', '#c58e68', '#8c5a58'], 0.4, 1.4);
  // sand ripples / rake lines
  for (let i = 0; i < 42; i++) {
    const z = -176 + rng() * 352, px = 9 + rng() * 13, len = 2 + rng() * 5;
    x.strokeStyle = 'rgba(120,72,62,.16)'; x.lineWidth = 1.2; x.beginPath();
    x.moveTo(gx(px), gz(z)); x.bezierCurveTo(gx(px + len * 0.35), gz(z - 0.7), gx(px + len * 0.7), gz(z + 0.7), gx(px + len), gz(z)); x.stroke();
  }
  // footprint speckles & seashell highlights
  for (let i = 0; i < 90; i++) {
    const z = -170 + rng() * 340, px = 9.5 + rng() * 12;
    x.fillStyle = 'rgba(255,235,215,.25)'; x.beginPath(); x.ellipse(gx(px), gz(z), 2.2, 1.0, rng() * 3, 0, 6.28); x.fill();
  }
  // damp shoreline
  const damp = x.createLinearGradient(gx(21.5), 0, gx(25), 0);
  damp.addColorStop(0, 'rgba(100,62,70,0)'); damp.addColorStop(1, 'rgba(72,50,76,.55)');
  x.fillStyle = damp; x.fillRect(gx(21.5), 0, gx(25) - gx(21.5), H);

  // 3) Sidewalk plazas
  const sidewalkCol = '#cbb8c5', sidewalkCol2 = '#b9a6bd';
  // Ocean Drive sidewalks
  rect(-9, -180, -5, 180, sidewalkCol); rect(5, -180, 8, 180, sidewalkCol);
  // Collins sidewalks
  rect(-49, -180, -43, 180, sidewalkCol2); rect(-33, -180, -27, 180, sidewalkCol2);
  // Cross street sidewalks
  for (const cz of WORLD.crossZ) {
    rect(-76, cz - 6.2, 8, cz - 4.5, sidewalkCol2); rect(-76, cz + 4.5, 8, cz + 6.2, sidewalkCol2);
  }
  // sidewalk tile seams
  x.strokeStyle = 'rgba(74,52,84,.16)'; x.lineWidth = 1;
  for (let z = -178; z <= 178; z += 2.2) {
    for (const [a, b] of [[-9, -5], [5, 8], [-49, -43], [-33, -27]]) {
      x.beginPath(); x.moveTo(gx(a), gz(z)); x.lineTo(gx(b), gz(z)); x.stroke();
    }
  }
  for (const [a, b] of [[-9, -7], [-7, -5], [5, 6.5], [6.5, 8], [-49, -46], [-46, -43], [-33, -30], [-30, -27]]) line(a, -180, a, 180, 1, 'rgba(74,52,84,.12)');
  for (const cz of WORLD.crossZ) {
    for (let xx = -74; xx <= 6; xx += 2.4) {
      line(xx, cz - 6.2, xx, cz - 4.5, 1, 'rgba(74,52,84,.15)'); line(xx, cz + 4.5, xx, cz + 6.2, 1, 'rgba(74,52,84,.15)');
    }
  }
  // subtly darker behind buildings (alleys)
  x.fillStyle = 'rgba(20,12,40,.28)';
  x.fillRect(gx(-33), 0, gx(-27) - gx(-33), H); x.fillRect(gx(-49), 0, gx(-43) - gx(-49), H);

  // 4) Asphalt roads
  const asphalt = (x0, z0, x1, z1) => {
    rect(x0, z0, x1, z1, '#282235');
    const gr = x.createLinearGradient(gx(x0), gz(z0), gx(x1), gz(z1));
    gr.addColorStop(0, 'rgba(255,255,255,.045)'); gr.addColorStop(0.45, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.12)');
    x.fillStyle = gr; x.fillRect(gx(x0), gz(z0), (x1 - x0) * sx, (z1 - z0) * sz);
  };
  asphalt(-5, -180, 5, 180);
  asphalt(-43, -180, -33, 180);
  for (const cz of WORLD.crossZ) asphalt(-76, cz - 4.5, 8, cz + 4.5);
  // asphalt texture speckle
  speckle(-5, -180, 5, 180, 1500, ['#5b536d', '#161322', '#6e6479'], 0.3, 1.1);
  speckle(-43, -180, -33, 180, 1500, ['#5b536d', '#161322', '#6e6479'], 0.3, 1.1);
  for (const cz of WORLD.crossZ) speckle(-76, cz - 4.5, 8, cz + 4.5, 650, ['#5b536d', '#161322', '#6e6479'], 0.3, 1.1);
  // subtle tire wear bands
  x.fillStyle = 'rgba(12,9,24,.16)';
  for (const lx of [-3.6, -1.3, 1.3, 3.6, -41.6, -39.3, -36.7, -34.4]) x.fillRect(gx(lx - 0.28), 0, 0.56 * sx, H);

  // 5) Curbs
  const curb = '#6f5f7d';
  for (const [a, b] of [[-5, -4.86], [4.86, 5], [-43, -42.86], [-32.86, -33 + 0.0001]]) line(a, -180, a, 180, 2, curb);
  line(4.9, -180, 4.9, 180, 2.2, '#d3b089'); line(5.1, -180, 5.1, 180, 1.4, 'rgba(90,64,48,.45)');
  for (const cz of WORLD.crossZ) {
    line(-76, cz - 4.5, 8, cz - 4.5, 2, curb); line(-76, cz + 4.5, 8, cz + 4.5, 2, curb);
  }

  // 6) Lane markings
  const yellow = 'rgba(255,206,102,.86)', white = 'rgba(255,244,228,.66)';
  // segments between intersections for vertical roads
  const vSegs = [[-180, -146.2], [-133.8, -90.2], [-77.8, -34.2], [-21.8, 21.8], [34.2, 77.8], [90.2, 133.8], [146.2, 180]];
  for (const [za, zb] of vSegs) {
    for (const rx of [0, -38]) {
      line(rx - 0.14, za, rx - 0.14, zb, 1.8, yellow); line(rx + 0.14, za, rx + 0.14, zb, 1.8, yellow);
      for (const off of [-2.5, 2.5]) line(rx + off, za, rx + off, zb, 1.8, white, [10, 10]);
    }
  }
  // horizontal cross streets between Ocean & Collins and west of Collins
  for (const cz of WORLD.crossZ) {
    for (const [xa, xb] of [[-76, -48.2], [-27.8, -10.2], [10.2, 8.2]]) {
      if (xa >= xb) continue;
      line(xa, cz - 0.14, xb, cz - 0.14, 1.7, yellow); line(xa, cz + 0.14, xb, cz + 0.14, 1.7, yellow);
      for (const off of [-2.25, 2.25]) line(xa, cz + off, xb, cz + off, 1.7, white, [9, 9]);
    }
    // east-most piece from Ocean to beach edge (no lane center because it's a short ramp)
    line(10.2, cz - 2.25, 7.6, cz - 2.25, 1.7, white, [9, 9]); line(10.2, cz + 2.25, 7.6, cz + 2.25, 1.7, white, [9, 9]);
  }
  // West edge dashed lane on outer part
  for (const cz of WORLD.crossZ) line(-48.2, cz - 2.25, -27.8, cz - 2.25, 1.7, white, [9, 9]);
  // Race start / stop lines near intersections
  for (const cz of WORLD.crossZ) {
    for (const off of [-6.7, 6.7]) { rect(-4.5, cz + off - 0.25, -0.2, cz + off + 0.25, 'rgba(255,244,228,.72)'); rect(0.2, cz - off - 0.25, 4.5, cz - off + 0.25, 'rgba(255,244,228,.72)'); }
  }

  // 7) Crosswalk zebras
  const zebraAcrossV = (roadX, zc, width) => {
    for (let px = roadX - width / 2 + 0.55; px < roadX + width / 2 - 0.35; px += 0.92) {
      rect(px, zc - 1.15, px + 0.46, zc + 1.15, 'rgba(255,245,230,.62)');
    }
  };
  const zebraAcrossH = (roadZ, xc, width) => {
    for (let pz = roadZ - width / 2 + 0.55; pz < roadZ + width / 2 - 0.35; pz += 0.92) {
      rect(xc - 1.15, pz, xc + 1.15, pz + 0.46, 'rgba(255,245,230,.62)');
    }
  };
  for (const cz of WORLD.crossZ) {
    for (const dz of [-6.6, 6.6]) { zebraAcrossV(0, cz + dz, 10); zebraAcrossV(-38, cz + dz, 10); }
    for (const dx of [6.7, -7.4, -30.2, -45.8]) zebraAcrossH(cz, dx, 9);
  }

  // 8) Warm lamp pools + palm shadows
  x.save(); x.globalCompositeOperation = 'lighter';
  for (const l of lampList) {
    const r = 7.5 * sx;
    const gr = x.createRadialGradient(gx(l.x), gz(l.z), 0, gx(l.x), gz(l.z), r);
    gr.addColorStop(0, 'rgba(255,170,120,.22)'); gr.addColorStop(0.45, 'rgba(255,100,150,.09)'); gr.addColorStop(1, 'rgba(255,80,160,0)');
    x.fillStyle = gr; x.beginPath(); x.ellipse(gx(l.x), gz(l.z), 6.8 * sx, 8.5 * sz, 0, 0, 6.283); x.fill();
  }
  x.restore();

  const sun2 = { x: -SUN_DIR.x, z: -SUN_DIR.z };
  const sl = Math.hypot(sun2.x, sun2.z); sun2.x /= sl; sun2.z /= sl;
  const shAngle = Math.atan2(sun2.z, sun2.x);
  for (const p of palmList) {
    const sc = p.scale || 1, height = 8.6 * sc, shadowLen = height * 0.78;
    x.save(); x.translate(gx(p.x), gz(p.z)); x.rotate(shAngle);
    // trunk shadow
    x.strokeStyle = 'rgba(18,8,38,.25)'; x.lineWidth = 3.2 * sc; x.lineCap = 'round';
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(shadowLen * 0.5, 3, shadowLen, 0); x.stroke();
    // frond shadows
    const tx = shadowLen, ty = 0;
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.36, len = (2.8 + (i % 2) * 0.9) * sc * 1.35;
      x.strokeStyle = 'rgba(18,8,38,.2)'; x.lineWidth = 4.6 * sc; x.beginPath(); x.moveTo(tx, ty);
      x.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, ty + Math.sin(a) * len * 0.55, tx + Math.cos(a) * len, ty + Math.sin(a) * len); x.stroke();
    }
    x.restore();
  }

  // 9) Neon reflections bleeding onto road at hotel fronts
  x.save(); x.globalCompositeOperation = 'lighter';
  for (const z of WORLD.blocks) {
    for (const dz of [-11.5, 11.5]) {
      const gr = x.createRadialGradient(gx(-7.6), gz(z + dz), 0, gx(-7.6), gz(z + dz), 5 * sx);
      gr.addColorStop(0, 'rgba(255,80,170,.16)'); gr.addColorStop(1, 'rgba(255,80,170,0)');
      x.fillStyle = gr; x.beginPath(); x.ellipse(gx(-4), gz(z + dz), 6.5 * sx, 5.5 * sz, 0, 0, 6.283); x.fill();
    }
  }
  x.restore();

  // small details: manhole covers, drains, road stains
  for (let i = 0; i < 14; i++) {
    const mx = (rng() < 0.5 ? 0 : -38) + (rng() - 0.5) * 5, mz = -160 + rng() * 320;
    if (isNearCross(mz, 2)) continue;
    x.fillStyle = 'rgba(12,8,22,.55)'; x.beginPath(); x.ellipse(gx(mx), gz(mz), 0.36 * sx, 0.36 * sx, 0, 0, 6.28); x.fill();
    x.strokeStyle = 'rgba(120,100,130,.35)'; x.lineWidth = 1; x.stroke();
  }
  for (let i = 0; i < 22; i++) {
    const mx = (rng() < 0.5 ? 0 : -38) + (rng() - 0.5) * 6, mz = -160 + rng() * 320;
    if (isNearCross(mz, 2)) continue;
    x.fillStyle = 'rgba(10,7,18,.18)'; x.beginPath(); x.ellipse(gx(mx), gz(mz), (0.5 + rng()) * sx, (1.2 + rng() * 2.4) * sz, rng() * 1.2, 0, 6.28); x.fill();
  }

  const tex = canvasTexture(c, { aniso: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate((X0 + X1) / 2, 0, 0);
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -4;
  scene.add(mesh);
  return mesh;
}

// ─────────────────────────────────────────────────────────────────
//  SIMPLE POSTERS drawn procedurally for hotel walls
// ─────────────────────────────────────────────────────────────────
export function makePosterCanvas(kind = 0) {
  const c = makeCanvas(384, 512), x = c.getContext('2d');
  const rng = mulberry32(900 + kind);
  if (kind === 0) {
    // Flamingo Nights
    const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#2a1655'); g.addColorStop(0.45, '#ff5f8f'); g.addColorStop(0.72, '#ffb45c'); g.addColorStop(1, '#0d6879');
    x.fillStyle = g; x.fillRect(0, 0, 384, 512);
    x.fillStyle = '#ffe27a'; x.beginPath(); x.arc(192, 280, 110, 0, 6.283); x.fill();
    x.fillStyle = '#ff4fa0'; x.beginPath(); x.ellipse(196, 352, 68, 42, -0.15, 0, 6.283); x.fill();
    x.strokeStyle = '#ff4fa0'; x.lineWidth = 15; x.lineCap = 'round'; x.beginPath(); x.moveTo(148, 340); x.bezierCurveTo(100, 310, 152, 238, 132, 212); x.bezierCurveTo(122, 198, 142, 180, 160, 196); x.stroke();
    x.fillStyle = '#ff77bb'; x.beginPath(); x.arc(158, 194, 15, 0, 6.283); x.fill();
    x.fillStyle = '#1c1030'; x.beginPath(); x.moveTo(170, 194); x.lineTo(206, 204); x.lineTo(170, 204); x.fill();
    x.fillStyle = 'rgba(10,5,28,.95)'; x.fillRect(0, 0, 384, 96); x.fillRect(0, 420, 384, 92);
    x.textAlign = 'center'; x.fillStyle = '#ffe9b0'; x.font = 'italic 400 50px "Anton", sans-serif'; x.fillText('FLAMINGO', 192, 68);
    x.fillStyle = '#2ff3ff'; x.font = '400 26px "Bebas Neue", sans-serif'; x.fillText('NIGHTS AT THE TIDES', 192, 462);
  } else if (kind === 1) {
    // Neon Palms
    x.fillStyle = '#120a33'; x.fillRect(0, 0, 384, 512);
    const g = x.createLinearGradient(0, 150, 0, 512); g.addColorStop(0, '#ff3d9a'); g.addColorStop(.45, '#ff8b4d'); g.addColorStop(1, '#2ff3ff');
    x.fillStyle = g; x.beginPath(); x.arc(192, 260, 150, Math.PI, 0); x.fill();
    x.fillStyle = '#120a33'; for (let i = 0; i < 6; i++) x.fillRect(30, 262 + i * 22, 324, 5 + i * 2);
    x.strokeStyle = '#120a33'; x.lineWidth = 15; x.lineCap = 'round';
    for (const [bx, tilt] of [[128, -16], [256, 18]]) {
      x.beginPath(); x.moveTo(bx, 450); x.quadraticCurveTo(bx + tilt, 350, bx + tilt * 0.4, 260); x.stroke();
      for (let i = 0; i < 7; i++) { const a = -1.3 + i * 0.43; x.lineWidth = 8; x.beginPath(); x.moveTo(bx + tilt * .4, 260); x.quadraticCurveTo(bx + tilt * .4 + Math.cos(a) * 45, 238 + Math.sin(a) * 30, bx + tilt * .4 + Math.cos(a) * 86, 260 + Math.sin(a) * 62); x.stroke(); }
    }
    x.fillStyle = '#120a33'; x.fillRect(0, 0, 384, 104); x.fillRect(0, 438, 384, 74);
    x.textAlign = 'center'; x.fillStyle = '#ff8cc8'; x.font = '400 58px "Bebas Neue", sans-serif'; x.fillText('NEON PALMS', 192, 68);
    x.fillStyle = '#fff1b8'; x.font = '400 27px "Bebas Neue", sans-serif'; x.fillText('VICE CITY · EVERY NIGHT', 192, 476);
  } else {
    // Ocean Drive
    const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#171046'); g.addColorStop(0.55, '#ff6d8d'); g.addColorStop(0.56, '#1fb4b8'); g.addColorStop(1, '#0d3152');
    x.fillStyle = g; x.fillRect(0, 0, 384, 512);
    x.fillStyle = '#ffd27a'; x.beginPath(); x.arc(192, 286, 82, 0, 6.283); x.fill();
    x.fillStyle = '#1b0d3e';
    for (const [bx, bw, bh] of [[30, 58, 120], [94, 46, 168], [150, 62, 88], [222, 48, 160], [280, 72, 104]]) { x.fillRect(bx, 512 - bh - 120, bw, bh); for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(255,220,240,.5)'; for (let j = 0; j < 3; j++) x.fillRect(bx + 8 + j * (bw / 3), 512 - bh - 108 + i * 22, 6, 8); x.fillStyle = '#1b0d3e'; } }
    x.fillStyle = 'rgba(10,5,28,.94)'; x.fillRect(0, 0, 384, 112); x.fillRect(0, 420, 384, 92);
    x.textAlign = 'center'; x.fillStyle = '#fff'; x.shadowColor = '#ff2e93'; x.shadowBlur = 16; x.font = 'italic 400 46px "Anton", sans-serif'; x.fillText('OCEAN DRIVE', 192, 75); x.shadowBlur = 0;
    x.fillStyle = '#2ff3ff'; x.font = '400 27px "Bebas Neue", sans-serif'; x.fillText('WHERE THE SUN NEVER SETS', 192, 462);
  }
  x.strokeStyle = 'rgba(255,255,255,.65)'; x.lineWidth = 8; x.strokeRect(4, 4, 376, 504);
  return c;
}
export function makePosterTexture(kind = 0) {
  const t = new THREE.CanvasTexture(makePosterCanvas(kind)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
