import { ArenaEventKind, RuneType } from './types';

class SanctumAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playCast(rune: RuneType, charge = 0): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.22 + charge * 0.12, now);
    master.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    master.connect(ctx.destination);

    if (rune === 'ignis') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900 + charge * 500, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.35);
      filter.Q.value = 1.6;
      noise.connect(filter).connect(master);
      noise.start(now);
      noise.stop(now + 0.38);

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190 + charge * 60, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.25);
      osc.connect(master);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (rune === 'glacies') {
      const osc1 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(1180 + charge * 300, now);
      osc1.frequency.exponentialRampToValueAtTime(640, now + 0.28);
      osc1.connect(master);
      osc1.start(now);
      osc1.stop(now + 0.3);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1780, now);
      osc2.frequency.exponentialRampToValueAtTime(2400, now + 0.16);
      osc2.connect(master);
      osc2.start(now);
      osc2.stop(now + 0.18);
    } else if (rune === 'fulgur') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.16);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      noise.connect(hp).connect(master);
      noise.start(now);
      noise.stop(now + 0.15);
    } else if (rune === 'umbra') {
      // Deep resonant void sweep + ghostly harmonic
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420 + charge * 120, now);
      osc.frequency.exponentialRampToValueAtTime(76, now + 0.36);
      osc.connect(master);
      osc.start(now);
      osc.stop(now + 0.38);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(210, now);
      osc2.frequency.exponentialRampToValueAtTime(340, now + 0.26);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.14, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc2.connect(g2).connect(ctx.destination);
      osc2.start(now);
      osc2.stop(now + 0.32);
    } else {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.36);
      osc.connect(master);
      osc.start(now);
      osc.stop(now + 0.38);

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(380, now);
      noise.connect(lp).connect(master);
      noise.start(now);
      noise.stop(now + 0.32);
    }
  }

  public playImpact(heavy: boolean, shatter: boolean): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(shatter ? 0.34 : heavy ? 0.24 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (shatter ? 0.55 : 0.25));
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(shatter ? 110 : 150, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + (shatter ? 0.4 : 0.18));
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.42);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = shatter ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(shatter ? 1400 : 750, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.45);
    noise.connect(filter).connect(gain);
    noise.start(now);
    noise.stop(now + (shatter ? 0.52 : 0.22));
  }

  public playWardRaise(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.2);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playPerfectParry(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    const freqs = [523.25, 783.99, 1046.5, 1567.98];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.04, now + 0.48);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.54);
    });
  }

  public playBlink(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    g.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.18);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playSkillVolley(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [660, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.28, start + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(g).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  public playSkillBulwark(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const rumble = ctx.createOscillator();
    rumble.type = 'triangle';
    rumble.frequency.setValueAtTime(115, now);
    rumble.frequency.exponentialRampToValueAtTime(52, now + 0.36);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.24, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    rumble.connect(g1).connect(ctx.destination);
    rumble.start(now);
    rumble.stop(now + 0.4);

    const chime = ctx.createOscillator();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(440, now + 0.05);
    chime.frequency.exponentialRampToValueAtTime(880, now + 0.32);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.14, now + 0.05);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    chime.connect(g2).connect(ctx.destination);
    chime.start(now + 0.05);
    chime.stop(now + 0.38);
  }

  public playPickup(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 1046.5];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.065);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, now + idx * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.28);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.3);
    });
  }

  public playArenaEvent(kind: ArenaEventKind): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    const chord =
      kind === 'meteor_storm'
        ? [146.83, 220, 293.66]
        : kind === 'low_gravity'
        ? [261.63, 392, 587.33]
        : kind === 'mana_overcharge'
        ? [329.63, 493.88, 659.25]
        : [110, 130.81, 164.81];

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(
        kind === 'low_gravity' ? freq * 1.12 : freq * 0.96,
        now + 0.72
      );
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  public playHitConfirm(isSelfDamage: boolean): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    g.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = isSelfDamage ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isSelfDamage ? 140 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(isSelfDamage ? 65 : 1320, now + 0.14);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playRoundEnd(won: boolean): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = won ? [392, 493.88, 587.33, 783.99] : [349.23, 311.13, 261.63, 196];
    notes.forEach((n, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, now + i * 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.45);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.48);
    });
  }
}

export const sanctumAudio = new SanctumAudio();
