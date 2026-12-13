import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";

export const SHA256_RE = /^[a-f0-9]{64}$/;

export function assertSha256(sha: string): void {
  if (!SHA256_RE.test(sha)) throw new Error("invalid sha256");
}

export function storageKey(sha: string): string {
  assertSha256(sha);
  return `${sha.slice(0, 2)}/${sha}`;
}

export interface FileStorage {
  size(sha: string): Promise<number | null>;
  open(sha: string, range?: { start: number; end: number }): Readable;
  tempSize(sha: string): Promise<number>;
  writeTemp(sha: string, data: Readable, append: boolean): Promise<void>;
  openTemp(sha: string): Readable;
  commit(sha: string): Promise<void>;
  discardTemp(sha: string): Promise<void>;
}

export class LocalFileStorage implements FileStorage {
  constructor(private readonly root: string) {}

  private finalPath(sha: string): string {
    return join(this.root, storageKey(sha));
  }

  private tempPath(sha: string): string {
    assertSha256(sha);
    return join(this.root, ".tmp", `${sha}.part`);
  }

  private async sizeOf(path: string): Promise<number | null> {
    try {
      const s = await stat(path);
      return s.isFile() ? s.size : null;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  size(sha: string): Promise<number | null> {
    return this.sizeOf(this.finalPath(sha));
  }

  open(sha: string, range?: { start: number; end: number }): Readable {
    return createReadStream(this.finalPath(sha), range);
  }

  async tempSize(sha: string): Promise<number> {
    return (await this.sizeOf(this.tempPath(sha))) ?? 0;
  }

  async writeTemp(sha: string, data: Readable, append: boolean): Promise<void> {
    const path = this.tempPath(sha);
    await mkdir(dirname(path), { recursive: true });
    await pipeline(data, createWriteStream(path, { flags: append ? "a" : "w", mode: 0o600 }));
  }

  openTemp(sha: string): Readable {
    return createReadStream(this.tempPath(sha));
  }

  async commit(sha: string): Promise<void> {
    const target = this.finalPath(sha);
    await mkdir(dirname(target), { recursive: true });
    await rename(this.tempPath(sha), target);
  }

  async discardTemp(sha: string): Promise<void> {
    await rm(this.tempPath(sha), { force: true });
  }
}
