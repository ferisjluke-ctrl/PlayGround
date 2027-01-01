// ─────────────────────────────────────────────────────────────────
//  SYNTH AUDIO — all music and sound effects are generated live with
//  the Web Audio API (no audio files required).
// ─────────────────────────────────────────────────────────────────

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

const STATIONS = [
  { // 98.6 FLAMINGO FM — sun-drenched synthwave
    bpm: 104, root: 45, mode: 'minor',
    prog: [0, 8, 3, 10],
    chord: { minor: [0, 3, 7, 10], major: [0, 4, 7, 11] },
    kick: [0, 8, 10], snare: [4, 12], hats: [2, 6, 10, 14, 15],
    bass: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 2, 0, 1, 1, 0, 2],
    arp: [0, 2, 1, 3, 2, 4, 3, 2, 0, 2, 1, 3, 4, 3, 2, 1],
    lead: [[0, 3], [6, 2], [8, 4], [12, 1]],
    leadWave: 'sawtooth', arpWave: 'square', padCut: 1200, delay: 0.36,
  },
  { // 103.2 WAVE FM — breezy yacht-rock groove
    bpm: 94, root: 48, mode: 'major',
    prog: [0, 5, 7, 5],
    chord: { minor: [0, 3, 7, 10], major: [0, 4, 7, 11] },
    kick: [0, 7, 8], snare: [4, 12], hats: [1, 3, 5, 7, 9, 11, 13, 15],
    bass: [1, 0, 2, 0, 1, 0, 2, 1, 1, 0, 2, 0, 1, 1, 2, 0],
    arp: [0, 1, 2, 3, 2, 1, 0, 2, 1, 3, 4, 3, 2, 1, 0, 1],
    lead: [[2, 1], [6, 3], [10, 2], [14, 4]],
    leadWave: 'triangle', arpWave: 'triangle', padCut: 1600, delay: 0.3,
  },
  { // 88.8 NIGHTDRIVE — brooding darkwave
    bpm: 86, root: 43, mode: 'minor',
    prog: [0, 0, 8, 10],
    chord: { minor: [0, 3, 7, 10], major: [0, 4, 7, 11] },
    kick: [0, 8], snare: [4, 12], hats: [2, 6, 10, 14],
    bass: [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 2, 0, 0],
    arp: [0, -1, 2, -1, 1, -1, 3, -1, 0, -1, 2, -1, 4, 3, 2, -1],
    lead: [[0, 4], [8, 2]],
    leadWave: 'sawtooth', arpWave: 'triangle', padCut: 800, delay: 0.44,
  },
];

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicSend = null;
    this.musicOn = true;
    this.soundOn = true;
    this.station = 0;
    this._timer = null;
    this._step = 0;
    this._nextTime = 0;
    this._noise = null;
  }

  init() {
    if (this.ctx) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain(); this.master.gain.value = this.soundOn ? 0.55 : 0;
      this.master.connect(ctx.destination);
      this.sfxGain = ctx.createGain(); this.sfxGain.gain.value = 0.85; this.sfxGain.connect(this.master);
      this.musicGain = ctx.createGain(); this.musicGain.gain.value = 0; this.musicGain.connect(this.master);

      // noise buffer
      const len = ctx.sampleRate * 1.2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._noise = buf;

      this._buildEngine();
      this._buildSiren();
      this._buildMusicBus();

      this._step = 0;
      this._nextTime = ctx.currentTime + 0.1;
      this.musicGain.gain.setTargetAtTime(this.musicOn ? 0.5 : 0, ctx.currentTime, 0.25);
      this._timer = setInterval(() => this._schedule(), 45);
    } catch (e) {
      console.warn('Audio init failed', e);
      this.ctx = null;
    }
  }

  resume() { try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) { /* ignore */ } }
  suspend() { try { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); } catch (e) { /* ignore */ } }

  setSoundOn(on) {
    this.soundOn = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.04);
  }
  setMusicOn(on) {
    this.musicOn = on;
    if (this.ctx) this.musicGain.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.15);
  }
  setStation(i) {
    this.station = ((i % STATIONS.length) + STATIONS.length) % STATIONS.length;
    this._step = 0;
    if (this.ctx) this._nextTime = this.ctx.currentTime + 0.08;
  }
  nextStation() { this.setStation(this.station + 1); return this.station; }
  getStationInfo() { return STATIONS[this.station]; }

  // ── music bus with feedback delay ─────────────────────────────
  _buildMusicBus() {
    const ctx = this.ctx;
    const delay = ctx.createDelay(1.0);
    const fb = ctx.createGain(); fb.gain.value = 0.33;
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(this.musicGain);
    this.delayNode = delay; this._send = ctx.createGain(); this._send.gain.value = 1; this._send.connect(delay);
    // gentle tone shaping on the music bus
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
    lp.connect(this.musicGain);
    this.musicBus = lp;
  }

  _buildEngine() {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = 0;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420; filt.Q.value = 1.4;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 70;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 104; o2.detune.value = 7;
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    o1.connect(filt); o2.connect(g2); g2.connect(filt); filt.connect(g); g.connect(this.sfxGain);
    o1.start(); o2.start();
    this.engine = { g, filt, o1, o2 };
  }
  setEngine(active, speedPct = 0, throttle = 0, boost = 0, offroad = 0) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime, e = this.engine;
    const rpm = Math.min(1, Math.abs(speedPct));
    const freq = 52 + rpm * 168 + boost * 45 + throttle * 14;
    e.o1.frequency.setTargetAtTime(freq, t, 0.06);
    e.o2.frequency.setTargetAtTime(freq * 1.51, t, 0.06);
    e.filt.frequency.setTargetAtTime(320 + rpm * 900 + throttle * 420 + boost * 700 + offroad * 260, t, 0.08);
    const vol = active ? (0.035 + throttle * 0.045 + rpm * 0.035 + boost * 0.03) : 0;
    e.g.gain.setTargetAtTime(vol, t, 0.09);
  }

  _buildSiren() {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = 0;
    const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 900; filt.Q.value = 0.7;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 680;
    const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 0.95;
    const depth = ctx.createGain(); depth.gain.value = 170;
    lfo.connect(depth); depth.connect(o.frequency);
    o.connect(filt); filt.connect(g); g.connect(this.sfxGain);
    o.start(); lfo.start();
    this.siren = { g, filt, o, lfo };
  }
  setSiren(level = 0) {
    if (!this.ctx || !this.siren) return;
    const t = this.ctx.currentTime;
    this.siren.g.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * 0.06, t, 0.12);
    this.siren.lfo.frequency.setTargetAtTime(level > 0.55 ? 1.45 : 0.85, t, 0.2);
  }

  setSkid(level = 0) {
    if (!this.ctx) return;
    if (!this._skid) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource(); src.buffer = this._noise; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 2.4;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(this.sfxGain); src.start();
      this._skid = { g, bp };
    }
    this._skid.g.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * 0.12, this.ctx.currentTime, 0.06);
  }

  // ── sequencer ─────────────────────────────────────────────────
  _schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const st = STATIONS[this.station];
    const stepDur = 60 / st.bpm / 4;
    if (this._nextTime < ctx.currentTime - 0.25) this._nextTime = ctx.currentTime + 0.05;
    let guard = 0;
    while (this._nextTime < ctx.currentTime + 0.14 && guard++ < 16) {
      this._playStep(this._step, this._nextTime, st, stepDur);
      this._nextTime += stepDur;
      this._step = (this._step + 1) % 64;
    }
  }

  _playStep(step, t, st, stepDur) {
    const s = step % 16, bar = (step / 16) | 0;
    const chordRoot = st.root + st.prog[bar];
    const quality = st.mode === 'major' ? 'major' : 'minor';
    let tones = st.chord[quality];
    // bars 2 & 4 in minor progressions borrow a brighter quality where the root is major-ish
    if (st.mode === 'minor' && (bar === 1 || bar === 3)) tones = st.chord.major;
    const bassOn = st.bass[s];
    if (bassOn) {
      const note = chordRoot - 12 + (bassOn === 2 ? 7 : 0);
      this._bass(note, t, stepDur * 1.7);
    }
    // pad at the top of each bar
    if (s === 0) for (const iv of tones.slice(0, 3)) this._pad(chordRoot + iv, t, stepDur * 15, st.padCut);
    // arp
    const ai = st.arp[s];
    if (ai >= 0) {
      const oct = ai === 4 ? 24 : 12 + (Math.floor(ai / 2) % 2) * 12;
      this._pluck(chordRoot + 12 + tones[ai % tones.length] + (ai === 4 ? 12 : 0), t, st.arpWave, 0.038);
    }
    // lead melody (deterministic, sits an octave above the arp)
    for (const [ls, deg] of st.lead) {
      if (s === ls) {
        const notes = st.mode === 'major' ? [0, 2, 4, 7, 9, 12] : [0, 3, 5, 7, 10, 12];
        this._lead(chordRoot + 24 + notes[deg % notes.length], t, stepDur * 6, st.leadWave);
      }
    }
    // drums
    if (st.kick.includes(s)) this._kick(t);
    if (st.snare.includes(s)) this._snare(t);
    if (st.hats.includes(s)) this._hat(t, s % 4 === 0 ? 0.05 : 0.026);
  }

  _env(g, t, a, peak, d, sustain = 0) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t + a + d);
  }

  _kick(t) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    this._env(g, t, 0.004, 0.62, 0.22);
    o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.32);
  }
  _snare(t) {
    const ctx = this.ctx, src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this._noise; src.loop = true; bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.8;
    this._env(g, t, 0.002, 0.16, 0.16);
    src.connect(bp); bp.connect(g); g.connect(this.musicBus); g.connect(this._send);
    src.start(t); src.stop(t + 0.24);
  }
  _hat(t, v) {
    const ctx = this.ctx, src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this._noise; src.loop = true; hp.type = 'highpass'; hp.frequency.value = 7200;
    this._env(g, t, 0.001, v, 0.045);
    src.connect(hp); hp.connect(g); g.connect(this.musicBus); src.start(t); src.stop(t + 0.08);
  }
  _bass(midi, t, dur) {
    const ctx = this.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = mtof(midi);
    o2.type = 'square'; o2.frequency.value = mtof(midi - 12);
    lp.type = 'lowpass'; lp.Q.value = 3.5; lp.frequency.setValueAtTime(680, t); lp.frequency.exponentialRampToValueAtTime(190, t + dur);
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    this._env(g, t, 0.006, 0.2, dur);
    o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(this.musicBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  _pad(midi, t, dur, cutoff) {
    const ctx = this.ctx, lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.036, t + 0.55);
    g.gain.setValueAtTime(0.036, t + dur - 0.5);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.35);
    for (const det of [-7, 6]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(midi); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.4);
    }
    lp.connect(g); g.connect(this.musicBus);
  }
  _pluck(midi, t, wave, vol) {
    const ctx = this.ctx, o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = wave; o.frequency.value = mtof(midi);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(3400, t); lp.frequency.exponentialRampToValueAtTime(900, t + 0.22);
    this._env(g, t, 0.004, vol, 0.24);
    o.connect(lp); lp.connect(g); g.connect(this.musicBus); g.connect(this._send);
    o.start(t); o.stop(t + 0.32);
  }
  _lead(midi, t, dur, wave) {
    const ctx = this.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = wave; o.frequency.value = mtof(midi);
    o2.type = 'triangle'; o2.frequency.value = mtof(midi + 12) * 1.003;
    lp.type = 'lowpass'; lp.frequency.value = 2600;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.048, t + 0.03);
    g.gain.setValueAtTime(0.04, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.musicBus); g.connect(this._send);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  // ── sound effects ─────────────────────────────────────────────
  _tone(freq, t, dur, wave = 'sine', vol = 0.15, slideTo = null, dest = null) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = wave; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxGain); o.start(t); o.stop(t + dur + 0.03);
  }
  _noiseBurst(t, dur, vol, type = 'lowpass', freq = 800, q = 1, dest = null) {
    const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this._noise; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfxGain); src.start(t, Math.random()); src.stop(t + dur + 0.02);
  }
  play(name, arg = 1) {
    const ctx = this.ctx; if (!ctx || !this.soundOn) return;
    const t = ctx.currentTime + 0.01;
    try {
      switch (name) {
        case 'click': this._tone(880, t, 0.06, 'square', 0.05, 1320); break;
        case 'shot':
          this._tone(220, t, 0.12, 'square', 0.22, 55);
          this._noiseBurst(t, 0.14, 0.3, 'highpass', 1100, 0.8);
          break;
        case 'hit':
          this._noiseBurst(t, 0.2, 0.35, 'lowpass', 480, 1.2);
          this._tone(120, t, 0.18, 'sine', 0.3, 48);
          break;
        case 'crash':
          this._noiseBurst(t, 0.32, 0.28 * Math.min(1.6, arg), 'bandpass', 1300, 0.7);
          this._noiseBurst(t, 0.24, 0.3 * Math.min(1.6, arg), 'lowpass', 260, 1);
          this._tone(180, t, 0.25, 'sawtooth', 0.08 * Math.min(1.6, arg), 70);
          break;
        case 'collect':
          [1047, 1319, 1568, 2093].forEach((f, i) => this._tone(f, t + i * 0.07, 0.26, 'triangle', 0.12));
          break;
        case 'cash':
          [1319, 1760].forEach((f, i) => this._tone(f, t + i * 0.08, 0.22, 'square', 0.06));
          break;
        case 'success':
          [523, 659, 784, 1047, 1319].forEach((f, i) => this._tone(f, t + i * 0.11, 0.42, 'triangle', 0.13));
          break;
        case 'fail':
          [392, 330, 262, 196].forEach((f, i) => this._tone(f, t + i * 0.14, 0.38, 'sawtooth', 0.09));
          break;
        case 'horn':
          this._tone(392, t, 0.42, 'square', 0.09); this._tone(494, t, 0.42, 'square', 0.07);
          break;
        case 'sirenBlip':
          this._tone(700, t, 0.18, 'sawtooth', 0.06, 980);
          break;
        case 'step':
          this._noiseBurst(t, 0.05, 0.05, 'lowpass', 320, 0.8);
          break;
        case 'glass':
          this._noiseBurst(t, 0.18, 0.2, 'highpass', 3200, 1.5);
          break;
        default: break;
      }
    } catch (e) { /* audio must never break gameplay */ }
  }
}

export const RADIO_TRACKS = STATIONS.map((s, i) => ({
  freq: ['98.6', '103.2', '88.8'][i],
  name: ['FLAMINGO FM', 'WAVE FM', 'NIGHTDRIVE'][i],
  track: ['Midnight Drive — Neon Arcadia', 'Coral Coast — Palmetto Heat', 'Afterglow — Vice City Allstars'][i],
}));
