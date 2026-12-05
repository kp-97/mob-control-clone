import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastGateSound = 0;
  private lastHitSound = 0;
  private lastShootSound = 0;
  private isNative = Capacitor.isNativePlatform();

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  shoot(): void {
    const now = performance.now();
    if (now - this.lastShootSound < 70) return;
    this.lastShootSound = now;
    this.tone(240, 110, 0.06, 'triangle', 0.05);
  }

  gateMultiply(positive: boolean): void {
    const now = performance.now();
    if (now - this.lastGateSound < 55) return;
    this.lastGateSound = now;
    if (positive) {
      this.tone(520 + Math.random() * 160, 880, 0.08, 'sine', 0.06);
    } else {
      this.tone(220, 120, 0.09, 'sawtooth', 0.05);
    }
  }

  clash(): void {
    const now = performance.now();
    if (now - this.lastHitSound < 65) return;
    this.lastHitSound = now;
    this.tone(170 + Math.random() * 50, 75, 0.05, 'square', 0.03);
  }

  towerHit(): void {
    const now = performance.now();
    if (now - this.lastHitSound < 50) return;
    this.lastHitSound = now;
    this.tone(150, 65, 0.07, 'triangle', 0.07);
    this.haptic(ImpactStyle.Light);
  }

  champion(): void {
    this.tone(180, 420, 0.22, 'sawtooth', 0.1);
    setTimeout(() => this.tone(420, 660, 0.18, 'triangle', 0.09), 90);
    this.haptic(ImpactStyle.Heavy);
  }

  victory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, n * 1.02, 0.2, 'triangle', 0.09), idx * 95);
    });
    this.haptic(ImpactStyle.Medium);
  }

  defeat(): void {
    const notes = [340, 270, 210, 150];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, n * 0.9, 0.22, 'sawtooth', 0.07), idx * 110);
    });
    this.haptic(ImpactStyle.Heavy);
  }

  upgrade(): void {
    this.tone(440, 880, 0.14, 'sine', 0.08);
    this.haptic(ImpactStyle.Light);
  }

  haptic(style: ImpactStyle): void {
    if (!this.isNative) return;
    void Haptics.impact({ style }).catch(() => {});
  }
}

export const sfx = new SoundFX();
