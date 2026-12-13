import type { NewsSignal, NewsSignalType } from "@geodo/client";

export const VISIBLE_RATIO = 0.5;
export const VISIBLE_MS = 1000;

/**
 * Decides when an item counts as an impression: at least half visible for a
 * continuous second, once per item. Pure; the caller feeds it clock readings.
 */
export class ImpressionTracker {
  private since = new Map<string, number>();
  private done = new Set<string>();

  update(id: string, ratio: number, now: number): void {
    if (this.done.has(id)) return;
    if (ratio >= VISIBLE_RATIO) {
      if (!this.since.has(id)) this.since.set(id, now);
    } else {
      this.since.delete(id);
    }
  }

  forget(id: string): void {
    this.since.delete(id);
  }

  /** Items that have now been visible long enough; each is returned once. */
  due(now: number): string[] {
    const out: string[] = [];
    for (const [id, start] of this.since) {
      if (now - start >= VISIBLE_MS) {
        out.push(id);
        this.done.add(id);
      }
    }
    for (const id of out) this.since.delete(id);
    return out;
  }
}

export type SignalSender = (batch: NewsSignal[]) => Promise<boolean>;

/** Collects signals and sends them in batches; failed batches are kept for the next attempt. */
export class SignalQueue {
  private pending: NewsSignal[] = [];
  private inFlight = false;

  constructor(
    private readonly send: SignalSender,
    private readonly maxBatch = 20,
    private readonly maxPending = 200,
  ) {}

  get size(): number {
    return this.pending.length;
  }

  push(type: NewsSignalType, itemId: string, value?: number, at = new Date()): void {
    this.pending.push({ itemId, type, ...(value === undefined ? {} : { value }), at: at.toISOString() });
    if (this.pending.length > this.maxPending) this.pending.splice(0, this.pending.length - this.maxPending);
  }

  /** True when a full batch is waiting. */
  get full(): boolean {
    return this.pending.length >= this.maxBatch;
  }

  async flush(): Promise<void> {
    if (this.inFlight || this.pending.length === 0) return;
    this.inFlight = true;
    try {
      while (this.pending.length > 0) {
        const batch = this.pending.slice(0, this.maxBatch);
        let ok = false;
        try {
          ok = await this.send(batch);
        } catch {
          ok = false;
        }
        if (!ok) return;
        this.pending.splice(0, batch.length);
      }
    } finally {
      this.inFlight = false;
    }
  }
}
