// Multi-bus Web Audio Game Engine (following audio-design & ui-sound-design skills)
// Buses: Master (with DynamicsCompressor) <- Music -> MusicDuck, Ambience, SFX
// Uses squared slider-to-gain curves for perceptual volume control + pitch variation + adaptive themes.

import type { AudioSettings } from '../types/game';

type MusicMode = 'none' | 'city' | 'arena';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private musicBus: GainNode | null = null;
  private musicDuck: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;

  private settings: AudioSettings = {
    master: 0.78,
    music: 0.55,
    sfx: 0.85,
    muted: false,
  };

  private musicMode: MusicMode = 'none';
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private ambienceStarted = false;
  private ducked = false;

  public applySettings(next: AudioSettings) {
    this.settings = { ...next };
    this.syncGains();
  }

  public unlock() {
    const ctx = this.ensureGraph();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.startOceanAmbience();
    if (this.musicMode === 'none') {
      this.setMusicMode('city');
    }
  }

  public setDucked(isDucked: boolean) {
    this.ducked = isDucked;
    if (!this.ctx || !this.musicDuck) return;
    const now = this.ctx.currentTime;
    const target = isDucked ? 0.34 : 1.0;
    this.musicDuck.gain.cancelScheduledValues(now);
    this.musicDuck.gain.setTargetAtTime(target, now, 0.14);
  }

  public setMusicMode(mode: MusicMode) {
    if (this.musicMode === mode && this.musicTimer !== null) return;
    this.musicMode = mode;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (mode === 'none') return;
    this.stepIdx = 0;
    const tempoMs = mode === 'city' ? 235 : 162; // Relaxed coastal ~128 eighth / energetic trial ~185 eighth
    this.musicTimer = window.setInterval(() => this.tickMusic(), tempoMs);
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      this.ctx = ctx;

      // Headroom limiter prevents clipping during intense arena action
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.12;
      comp.connect(ctx.destination);
      this.compressor = comp;

      const master = ctx.createGain();
      master.connect(comp);
      this.masterGain = master;

      const musicDuck = ctx.createGain();
      musicDuck.gain.value = this.ducked ? 0.34 : 1.0;
      musicDuck.connect(master);
      this.musicDuck = musicDuck;

      const musicBus = ctx.createGain();
      musicBus.connect(musicDuck);
      this.musicBus = musicBus;

      const ambienceBus = ctx.createGain();
      ambienceBus.connect(musicDuck);
      this.ambienceBus = ambienceBus;

      const sfxBus = ctx.createGain();
      sfxBus.connect(master);
      this.sfxBus = sfxBus;

      this.syncGains();
    }
    return this.ctx;
  }

  private syncGains() {
    if (!this.ctx || !this.masterGain || !this.musicBus || !this.sfxBus || !this.ambienceBus) return;
    const now = this.ctx.currentTime;
    // Perceptual squared slider-to-gain mapping (audio-design skill)
    const m = this.settings.muted ? 0 : this.settings.master * this.settings.master;
    const mus = this.settings.music * this.settings.music;
    const sx = this.settings.sfx * this.settings.sfx;

    this.masterGain.gain.setTargetAtTime(m, now, 0.04);
    this.musicBus.gain.setTargetAtTime(mus * 0.52, now, 0.06);
    this.ambienceBus.gain.setTargetAtTime(mus * 0.24, now, 0.08);
    this.sfxBus.gain.setTargetAtTime(sx * 0.9, now, 0.03);
  }

  // Gentle coastal ocean surf bed (filtered pink-ish noise with slow tide LFO)
  private startOceanAmbience() {
    if (this.ambienceStarted || !this.ctx || !this.ambienceBus) return;
    this.ambienceStarted = true;
    const ctx = this.ctx;

    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.35;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    filter.Q.value = 0.7;

    // Slow wave swell LFO
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.14; // ~7-second gentle ocean wave cycle
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 210;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.28;

    noise.connect(filter);
    filter.connect(bedGain);
    bedGain.connect(this.ambienceBus);

    noise.start();
    lfo.start();
  }

  // Adaptive procedural Wind-Waker-style soundtrack sequencer
  private tickMusic() {
    if (!this.ctx || !this.musicBus || this.ctx.state !== 'running' || this.settings.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const step = this.stepIdx++;

    if (this.musicMode === 'city') {
      // Sunlit Coastal Island Theme (G Major / Mixolydian adventure feel — marimba + ocarina flute + warm bass)
      const melody = [
        392.0, 0, 440.0, 493.88, 587.33, 0, 493.88, 440.0,
        392.0, 0, 329.63, 392.0, 440.0, 0, 0, 0,
        587.33, 0, 659.25, 587.33, 493.88, 0, 440.0, 392.0,
        440.0, 493.88, 392.0, 0, 293.66, 0, 0, 0,
      ];
      const bass = [
        196.0, 0, 0, 0, 146.83, 0, 0, 0,
        164.81, 0, 0, 0, 130.81, 0, 146.83, 0,
        196.0, 0, 0, 0, 146.83, 0, 0, 0,
        130.81, 0, 146.83, 0, 196.0, 0, 0, 0,
      ];
      const chordPluck = [
        293.66, 392.0, 493.88, 392.0, 293.66, 440.0, 587.33, 440.0,
      ];

      const melFreq = melody[step % melody.length];
      if (melFreq > 0) {
        this.playFluteNote(melFreq, now, 0.34, 0.14);
      }
      const bassFreq = bass[step % bass.length];
      if (bassFreq > 0) {
        this.playPluck(bassFreq, now, 0.42, 0.16, 'triangle');
      }
      if (step % 2 === 0) {
        this.playPluck(chordPluck[(step / 2) % chordPluck.length], now, 0.18, 0.06, 'sine');
      }
      if (step % 4 === 2) {
        this.playShaker(now, 0.025);
      }
    } else if (this.musicMode === 'arena') {
      // Energetic 3D Sea-Trial Adventure Theme (D Minor / Dorian heroic rhythm)
      const lead = [
        293.66, 0, 349.23, 440.0, 523.25, 0, 440.0, 392.0,
        349.23, 392.0, 440.0, 0, 329.63, 0, 293.66, 0,
        587.33, 0, 523.25, 440.0, 440.0, 392.0, 349.23, 0,
        392.0, 440.0, 523.25, 587.33, 440.0, 0, 0, 0,
      ];
      const bass = [
        146.83, 0, 146.83, 0, 174.61, 0, 174.61, 0,
        130.81, 0, 130.81, 0, 164.81, 0, 146.83, 0,
      ];
      const lf = lead[step % lead.length];
      if (lf > 0) this.playPluck(lf, now, 0.2, 0.13, 'triangle');
      const bf = bass[step % bass.length];
      if (bf > 0) this.playPluck(bf, now, 0.18, 0.18, 'sawtooth', 520);
      if (step % 2 === 0) this.playShaker(now, step % 4 === 0 ? 0.05 : 0.025);
    }
  }

  private playFluteNote(freq: number, start: number, dur: number, vol: number) {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    // Gentle ocarina vibrato
    const vib = this.ctx.createOscillator();
    const vibG = this.ctx.createGain();
    vib.frequency.value = 5.4;
    vibG.gain.value = 2.6;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    filt.type = 'lowpass';
    filt.frequency.value = 1800;

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.musicBus);
    osc.start(start);
    vib.start(start);
    osc.stop(start + dur + 0.02);
    vib.stop(start + dur + 0.02);
  }

  private playPluck(
    freq: number,
    start: number,
    dur: number,
    vol: number,
    type: OscillatorType = 'triangle',
    cutoff = 1400
  ) {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoff, start);
    filt.frequency.exponentialRampToValueAtTime(280, start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.musicBus);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private playShaker(start: number, vol: number) {
    if (!this.ctx || !this.musicBus) return;
    const len = Math.floor(this.ctx.sampleRate * 0.04);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.04);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicBus);
    src.start(start);
  }

  // ---------- LAYERED TACTILE SFX (with pitch variation per audio-design skill) ----------

  private jitter(base: number, pct = 0.05): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  private sfxOsc(
    freqStart: number,
    freqEnd: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    delay = 0
  ) {
    const ctx = this.ensureGraph();
    if (!ctx || !this.sfxBus) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  /** Warm wooden marimba UI click */
  click() {
    const f = this.jitter(580, 0.06);
    this.sfxOsc(f, f * 0.72, 0.055, 'triangle', 0.14);
    this.sfxOsc(f * 2.1, f * 1.4, 0.03, 'sine', 0.06);
  }

  /** Airy parchment / scroll open whoosh */
  whoosh() {
    const ctx = this.ensureGraph();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(1900, now + 0.14);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
  }

  /** Metallic dull clank for locked episode gates */
  locked() {
    this.sfxOsc(210, 140, 0.12, 'triangle', 0.16);
    this.sfxOsc(168, 120, 0.14, 'sawtooth', 0.07, 0.07);
  }

  /** Springy adventure jump */
  jump() {
    const base = this.jitter(230, 0.05);
    this.sfxOsc(base, base * 2.45, 0.15, 'triangle', 0.16);
    this.sfxOsc(base * 1.5, base * 3.1, 0.11, 'sine', 0.07, 0.02);
  }

  /** Soft cushioned landing thud */
  land() {
    this.sfxOsc(140, 62, 0.08, 'sine', 0.14);
  }

  /** Juicy BPE Shrink Ray zap */
  laser() {
    const f = this.jitter(860, 0.05);
    this.sfxOsc(f, 180, 0.15, 'sawtooth', 0.11);
    this.sfxOsc(f * 0.5, 90, 0.14, 'triangle', 0.14);
  }

  /** Bright Zelda-rupee style pickup / success chime */
  good() {
    const f = this.jitter(587.33, 0.02);
    this.sfxOsc(f, f, 0.14, 'triangle', 0.16, 0);
    this.sfxOsc(f * 1.5, f * 1.5, 0.22, 'sine', 0.15, 0.075);
  }

  /** Punchy mistake / trap buzz */
  warn() {
    this.sfxOsc(190, 115, 0.18, 'sawtooth', 0.12, 0);
    this.sfxOsc(145, 88, 0.22, 'triangle', 0.15, 0.08);
  }

  /** Heroic Wind-Waker treasure chest badge fanfare */
  badgeFanfare() {
    const arp = [392.0, 493.88, 587.33, 739.99, 783.99, 987.77];
    arp.forEach((n, idx) => {
      const delay = idx * 0.085;
      const isFinal = idx === arp.length - 1;
      const dur = isFinal ? 0.85 : 0.26;
      this.sfxOsc(n, n, dur, 'triangle', isFinal ? 0.2 : 0.14, delay);
      this.sfxOsc(n * 0.5, n * 0.5, dur, 'sine', isFinal ? 0.13 : 0.08, delay);
    });
  }
}

export const sfx = new GameAudioEngine();
