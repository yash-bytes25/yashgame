/**
 * Procedural Web Audio API Boxing Sound Engine (zero external audio dependencies / zero 404s)
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdSource: AudioBufferSourceNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterVol = 0.75;
  private crowdVol = 0.5;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVol;
      this.masterGain.connect(this.ctx.destination);

      // Generate reusable 2s white noise buffer for punch snaps, whooshes, crowd, and canvas scuffs
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.startCrowdBed();
      this.unlocked = true;
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  private startCrowdBed(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.crowdSource) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.55;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.045 * this.crowdVol;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.crowdSource = src;
    this.crowdGain = gain;
  }

  setVolumes(master: number, crowd: number): void {
    this.masterVol = Math.max(0, Math.min(1, master));
    this.crowdVol = Math.max(0, Math.min(1, crowd));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVol, this.ctx.currentTime, 0.05);
    }
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(0.045 * this.crowdVol, this.ctx.currentTime, 0.1);
    }
  }

  swellCrowd(intensity = 1.0, duration = 1.6): void {
    if (!this.ctx || !this.crowdGain) return;
    const now = this.ctx.currentTime;
    const base = 0.045 * this.crowdVol;
    const peak = Math.min(0.28, (0.14 + intensity * 0.14) * this.crowdVol);
    this.crowdGain.gain.cancelScheduledValues(now);
    this.crowdGain.gain.setValueAtTime(base, now);
    this.crowdGain.gain.linearRampToValueAtTime(peak, now + 0.18);
    this.crowdGain.gain.exponentialRampToValueAtTime(Math.max(0.002, base), now + duration);
  }

  playWhoosh(heavy = false): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 320 : 540, now);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 120 : 210, now + (heavy ? 0.18 : 0.11));
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(heavy ? 0.13 : 0.08, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.2 : 0.13));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  playPunchImpact(strength: number, blocked: boolean, isBody: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.3, Math.min(1.5, strength));

    // Low thump oscillator
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const startFreq = blocked ? 130 : isBody ? 105 : 155;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + (blocked ? 0.08 : 0.14));

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime((blocked ? 0.2 : 0.42) * s, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + (blocked ? 0.1 : 0.18));

    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);

    // Leather slap transient
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = blocked ? 'lowpass' : 'bandpass';
    filter.frequency.value = blocked ? 620 : isBody ? 480 : 1250;
    filter.Q.value = blocked ? 0.8 : 1.1;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime((blocked ? 0.16 : 0.34) * s, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (blocked ? 0.065 : 0.095));

    nSrc.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    nSrc.start(now);
    nSrc.stop(now + 0.12);
  }

  playBell(strikes = 1): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const partials = [840, 1485, 2210, 3120];
    for (let k = 0; k < strikes; k++) {
      const t0 = now + k * 0.28;
      for (const freq of partials) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(freq === 840 ? 0.22 : 0.08, t0);
        gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 1.55);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t0);
        osc.stop(t0 + 1.6);
      }
    }
  }

  playFootstep(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 320;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.032, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(f);
    f.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.07);
  }

  playKnockdownThud(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.34);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.42);
    this.swellCrowd(1.0, 2.8);
  }

  playRefCountTick(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(510, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playVictoryFanfare(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((n, i) => {
      const t = now + i * 0.11;
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.95);
    });
    this.swellCrowd(1.2, 3.2);
  }

  dispose(): void {
    try {
      this.crowdSource?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.crowdSource = null;
    this.unlocked = false;
  }
}
