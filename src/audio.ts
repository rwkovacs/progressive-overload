import type { SfxName } from './game';

interface Tone {
  type: OscillatorType;
  from: number;
  to: number;
  duration: number;
  volume: number;
}

/** Every sound is synthesized on the fly — no audio files to load. */
const TONES: Record<SfxName, Tone> = {
  shoot: { type: 'triangle', from: 520, to: 260, duration: 0.06, volume: 0.04 },
  hit: { type: 'square', from: 180, to: 120, duration: 0.04, volume: 0.025 },
  pop: { type: 'sine', from: 300, to: 80, duration: 0.12, volume: 0.07 },
  pickup: { type: 'sine', from: 880, to: 1320, duration: 0.07, volume: 0.035 },
  hurt: { type: 'sawtooth', from: 220, to: 60, duration: 0.25, volume: 0.1 },
  levelup: { type: 'triangle', from: 440, to: 1320, duration: 0.35, volume: 0.1 },
  boss: { type: 'sawtooth', from: 90, to: 45, duration: 0.9, volume: 0.12 },
  slam: { type: 'sine', from: 140, to: 40, duration: 0.3, volume: 0.16 },
  gameover: { type: 'triangle', from: 440, to: 55, duration: 1.0, volume: 0.12 },
};

/** Minimum seconds between repeats, so a 40-enemy pileup doesn't become noise. */
const MIN_GAP: Partial<Record<SfxName, number>> = { shoot: 0.05, hit: 0.03, pop: 0.03, pickup: 0.025 };

export class Sfx {
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly lastPlayed = new Map<SfxName, number>();

  /** Browsers only allow audio after a user gesture; call this from one. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  play(name: SfxName): void {
    const { ctx, master } = this;
    if (!ctx || !master || this.muted) return;
    const now = ctx.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -Infinity) < (MIN_GAP[name] ?? 0)) return;
    this.lastPlayed.set(name, now);

    const tone = TONES[name];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tone.type;
    osc.frequency.setValueAtTime(tone.from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, tone.to), now + tone.duration);
    gain.gain.setValueAtTime(tone.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + tone.duration + 0.02);
  }
}
