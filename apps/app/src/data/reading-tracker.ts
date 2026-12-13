export const ACTIVITY_WINDOW_MS = 2 * 60_000;

/** Accumulates active reading time: page visible and recent interaction. */
export class ReadingTracker {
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

  /** Whole minutes accumulated and not yet taken. */
  takeMinutes(at: number): number {
    this.tick(at);
    const minutes = Math.floor(this.activeMs / 60_000);
    this.activeMs -= minutes * 60_000;
    return minutes;
  }
}
