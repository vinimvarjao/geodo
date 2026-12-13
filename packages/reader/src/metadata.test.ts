import { describe, expect, it } from "vitest";
import { detectFormat } from "./metadata";

const enc = new TextEncoder();

const blob = (bytes: Uint8Array | string) => new Blob([(typeof bytes === "string" ? enc.encode(bytes) : bytes) as BlobPart]);

/** Builds a minimal stored (uncompressed) zip with the given entries. */
function zip(entries: [string, string][]): Blob {
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const n = enc.encode(name);
    const d = enc.encode(data);
    const local = new Uint8Array(30 + n.length + d.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(22, d.length, true);
    lv.setUint16(26, n.length, true);
    local.set(n, 30);
    local.set(d, 30 + n.length);
    const cd = new Uint8Array(46 + n.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(20, d.length, true);
    cv.setUint32(24, d.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, offset, true);
    cd.set(n, 46);
    chunks.push(local);
    central.push(cd);
    offset += local.length;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end] as BlobPart[]);
}

/** Builds a PalmDB header with a MOBI record 0 of the given version (and optional EXTH 121). */
function mobi(version: number, kf8Exth = false): Blob {
  const rec0Offset = 100;
  const exth = kf8Exth ? new Uint8Array([69, 88, 84, 72, 0, 0, 0, 20, 0, 0, 0, 1, 0, 0, 0, 121, 0, 0, 0, 8]) : new Uint8Array(0);
  const rec0 = new Uint8Array(16 + 232 + exth.length);
  const v = new DataView(rec0.buffer);
  rec0.set(enc.encode("MOBI"), 16);
  v.setUint32(20, 232, false);
  v.setUint32(36, version, false);
  rec0.set(exth, 16 + 232);
  const out = new Uint8Array(rec0Offset + rec0.length);
  const ov = new DataView(out.buffer);
  out.set(enc.encode("BOOKMOBI"), 60);
  ov.setUint16(76, 1, false);
  ov.setUint32(78, rec0Offset, false);
  out.set(rec0, rec0Offset);
  return new Blob([out]);
}

describe("detectFormat", () => {
  it("detects PDF by magic", async () => {
    expect(await detectFormat(blob("%PDF-1.7\n"), "x.bin")).toBe("pdf");
  });

  it("detects EPUB by mimetype entry", async () => {
    const f = zip([["mimetype", "application/epub+zip"], ["META-INF/container.xml", "<c/>"]]);
    expect(await detectFormat(f, "book.zip")).toBe("epub");
  });

  it("detects CBZ by image entries", async () => {
    const f = zip([["01.jpg", "a"], ["02.png", "b"]]);
    expect(await detectFormat(f)).toBe("cbz");
  });

  it("detects zipped FictionBook", async () => {
    const f = zip([["story.fb2", "<FictionBook/>"]]);
    expect(await detectFormat(f)).toBe("fb2");
  });

  it("detects MOBI vs AZW3 (KF8 header and EXTH 121)", async () => {
    expect(await detectFormat(mobi(6), "a.mobi")).toBe("mobi");
    expect(await detectFormat(mobi(8), "a.mobi")).toBe("azw3");
    expect(await detectFormat(mobi(6, true), "a.mobi")).toBe("azw3");
  });

  it("detects plain XML FictionBook", async () => {
    expect(await detectFormat(blob('<?xml version="1.0"?>\n<FictionBook xmlns="x"></FictionBook>'))).toBe("fb2");
  });

  it("falls back to the extension", async () => {
    expect(await detectFormat(blob("???"), "My.Book.EPUB")).toBe("epub");
    expect(await detectFormat(blob("???"), "x.azw3")).toBe("azw3");
  });

  it("rejects unknown data", async () => {
    await expect(detectFormat(blob("hello"), "notes.txt")).rejects.toThrow();
  });
});
