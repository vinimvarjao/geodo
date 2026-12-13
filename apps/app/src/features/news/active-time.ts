export const ACTIVITY_WINDOW_MS = 2 * 60_000;

/** Accumulates active seconds: page visible and a recent interaction. */
export class ActiveTimer {
  private lastTick: number;
  private lastActivity: number;
  private activeMs = 0;
  private visible = true;

  constructor(start: number) {
    this.lastTick = start;
    this.lastActivity = start;
  }

  activity(at: number): void {
    this.tick(at);
    this.lastActivity = at;
  }

  setVisible(visible: boolean, at: number): void {
    this.tick(at);
    this.visible = visible;
    if (visible) this.lastActivity = at;
  }

  tick(at: number): void {
    if (at <= this.lastTick) return;
    if (this.visible) {
      const activeUntil = Math.min(at, this.lastActivity + ACTIVITY_WINDOW_MS);
      this.activeMs += Math.max(0, activeUntil - this.lastTick);
    }
    this.lastTick = at;
  }

  seconds(at: number): number {
    this.tick(at);
    return Math.round(this.activeMs / 1000);
  }

  /** Whole minutes accumulated and not yet taken (the remainder stays). */
  takeMinutes(at: number): number {
    this.tick(at);
    const minutes = Math.floor(this.activeMs / 60_000);
    this.activeMs -= minutes * 60_000;
    return minutes;
  }

  /** Takes everything left, rounding to the nearest minute (30 s or more counts as one). */
  takeRoundedMinutes(at: number): number {
    this.tick(at);
    const minutes = Math.round(this.activeMs / 60_000);
    this.activeMs = 0;
    return minutes;
  }
}

/** Measures watched seconds from periodic player-time samples; seeks do not count. */
export class WatchTracker {
  private last: number | null = null;
  private watched = 0;
  private taken = 0;

  /** Call about once a second while playing. */
  sample(currentTime: number, playing: boolean): void {
    if (!playing) {
      this.last = null;
      return;
    }
    if (this.last !== null) {
      const delta = currentTime - this.last;
      if (delta > 0 && delta <= 3) this.watched += delta;
    }
    this.last = currentTime;
  }

  pause(): void {
    this.last = null;
  }

  get seconds(): number {
    return this.watched;
  }

  fraction(duration: number): number {
    if (!(duration > 0)) return 0;
    return Math.min(1, Math.max(0, this.watched / duration));
  }

  /** Whole minutes watched and not yet taken; `final` rounds the remainder. */
  takeMinutes(final = false): number {
    const pending = this.watched - this.taken;
    const minutes = final ? Math.round(pending / 60) : Math.floor(pending / 60);
    this.taken += final ? pending : minutes * 60;
    return minutes;
  }
}
