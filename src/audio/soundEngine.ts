import type { SkillId } from '../engine/types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private ensureContext(): { ctx: AudioContext; out: GainNode } | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.masterGain) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return { ctx: this.ctx, out: this.masterGain };
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playHoverTick(): void {
    // Only synthesize hover click when AudioContext is already unlocked to prevent browser autoplay warnings
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const out = this.masterGain;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.028);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playUiClick(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.045);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playArmSkill(armed: boolean): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    if (armed) {
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(960, now + 0.14);
    } else {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.1);
    }
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playTick(urgent = false): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = urgent ? 'square' : 'sine';
    osc.frequency.setValueAtTime(urgent ? 1050 : 720, now);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 640 : 420, now + 0.05);
    gain.gain.setValueAtTime(urgent ? 0.16 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playHeartbeat(intensity = 1): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const triggerThump = (offset: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92, now + offset);
      osc.frequency.exponentialRampToValueAtTime(38, now + offset + 0.11);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(peakGain * intensity, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(gain).connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    };

    triggerThump(0, 0.42);
    triggerThump(0.14, 0.28);
  }

  private createSaturationCurve(amount = 28): Float32Array<ArrayBuffer> {
    const samples = 256;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  public playClash(streak: number): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    // Pitch escalates +2 semitones per consecutive clash
    const pitchMult = Math.pow(2, (Math.min(streak, 6) * 2) / 12);

    // Sub-bass clash thump for physical weight
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(115, now);
    subOsc.frequency.exponentialRampToValueAtTime(32, now + 0.24);
    subGain.gain.setValueAtTime(0.55, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    subOsc.connect(subGain).connect(out);
    subOsc.start(now);
    subOsc.stop(now + 0.27);

    // Metallic FM spark ring
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const gain = ctx.createGain();

    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(480 * pitchMult, now);
    carrier.frequency.exponentialRampToValueAtTime(980 * pitchMult, now + 0.22);

    mod.type = 'square';
    mod.frequency.setValueAtTime(310 * pitchMult, now);
    modGain.gain.setValueAtTime(280, now);

    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    mod.connect(modGain).connect(carrier.frequency);
    carrier.connect(gain).connect(out);
    mod.start(now);
    carrier.start(now);
    mod.stop(now + 0.35);
    carrier.stop(now + 0.35);

    this.playNoiseBurst(0.24, 1750 * pitchMult, 0.34);
  }

  public playHit(heavy = false): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const dur = heavy ? 0.36 : 0.25;

    // 1. Deep sub-bass drop with soft saturation punch
    const subOsc = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    const subGain = ctx.createGain();
    shaper.curve = this.createSaturationCurve(heavy ? 36 : 22);
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(heavy ? 135 : 112, now);
    subOsc.frequency.exponentialRampToValueAtTime(heavy ? 24 : 30, now + dur);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(heavy ? 0.85 : 0.65, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    subOsc.connect(shaper).connect(subGain).connect(out);
    subOsc.start(now);
    subOsc.stop(now + dur + 0.02);

    // 2. Low-mid crunch body
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(heavy ? 210 : 170, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    bodyGain.gain.setValueAtTime(heavy ? 0.42 : 0.3, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    bodyOsc.connect(bodyGain).connect(out);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.16);

    // 3. Low-passed punch sweep + crisp white noise burst
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(heavy ? 2400 : 1900, now);
    lp.frequency.exponentialRampToValueAtTime(260, now + dur);
    const lpGain = ctx.createGain();
    lpGain.gain.setValueAtTime(heavy ? 0.58 : 0.4, now);
    lpGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noiseSrc.connect(lp).connect(lpGain).connect(out);
    noiseSrc.start(now);
    noiseSrc.stop(now + dur + 0.02);

    this.playNoiseBurst(heavy ? 0.22 : 0.14, heavy ? 680 : 960, heavy ? 0.42 : 0.28);
  }

  public playBlock(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    [660, 990, 1320].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.02);
      gain.gain.setValueAtTime(0.18, now + idx * 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain).connect(out);
      osc.start(now + idx * 0.02);
      osc.stop(now + 0.36);
    });
  }

  public playLock(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.setValueAtTime(160, now + 0.06);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playSkillSfx(skillId: SkillId): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    switch (skillId) {
      case 'METEOR_FIST': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(95, now);
        osc.frequency.linearRampToValueAtTime(220, now + 0.35);
        osc.frequency.exponentialRampToValueAtTime(32, now + 0.72);
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.linearRampToValueAtTime(0.55, now + 0.45);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
        osc.connect(gain).connect(out);
        osc.start(now);
        osc.stop(now + 0.82);
        this.playNoiseBurst(0.45, 550, 0.35, 0.35);
        break;
      }
      case 'TWIN_BLADES': {
        const slash = (delay: number, startFreq: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(startFreq, now + delay);
          osc.frequency.exponentialRampToValueAtTime(2200, now + delay + 0.14);
          gain.gain.setValueAtTime(0.24, now + delay);
          gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.24);
          osc.connect(gain).connect(out);
          osc.start(now + delay);
          osc.stop(now + delay + 0.25);
          this.playNoiseBurst(0.18, 2800, 0.22, delay);
        };
        slash(0.06, 520);
        slash(0.24, 680);
        break;
      }
      case 'LOTUS_SEAL': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.08);
          gain.gain.setValueAtTime(0.18, now + i * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.55);
          osc.connect(gain).connect(out);
          osc.start(now + i * 0.08);
          osc.stop(now + i * 0.08 + 0.56);
        });
        break;
      }
      case 'TESSERACT_REVERSAL': {
        // Time-stop bass drop + crystalline reverse sweep
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(620, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.55);
        gain.gain.setValueAtTime(0.45, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.connect(gain).connect(out);
        osc.start(now);
        osc.stop(now + 0.66);

        const chime = ctx.createOscillator();
        const chimeGain = ctx.createGain();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(1480, now + 0.05);
        chime.frequency.exponentialRampToValueAtTime(440, now + 0.45);
        chimeGain.gain.setValueAtTime(0.2, now + 0.05);
        chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        chime.connect(chimeGain).connect(out);
        chime.start(now + 0.05);
        chime.stop(now + 0.5);
        break;
      }
    }
  }

  public playMatchEnd(victory: boolean): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const seq = victory ? [440, 554.37, 659.25, 880] : [392, 349.23, 311.13, 261.63];
    seq.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = victory ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.22, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.45);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.46);
    });
  }

  private playNoiseBurst(duration: number, filterFreq: number, volume: number, delay = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }
}
