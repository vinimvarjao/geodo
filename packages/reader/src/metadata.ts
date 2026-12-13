/// <reference path="./vendor.d.ts" />
import { applyPdfAssetBase } from "./pdf-assets";
import type { BookFormat, BookMeta } from "./types";

const COVER_WIDTH = 400;

const ascii = (bytes: Uint8Array, start: number, end: number): string => {
  let out = "";
  for (let i = start; i < Math.min(end, bytes.length); i++) out += String.fromCharCode(bytes[i] ?? 0);
  return out;
};

const readBytes = async (file: Blob, start: number, end: number): Promise<Uint8Array> =>
  new Uint8Array(await file.slice(start, end).arrayBuffer());

const extensionOf = (filename?: string): string => {
  const name = (filename ?? "").toLowerCase();
  if (name.endsWith(".fb2.zip")) return "fb2.zip";
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1) : "";
};

const formatFromExtension = (filename?: string): BookFormat | undefined => {
  switch (extensionOf(filename)) {
    case "epub":
      return "epub";
    case "mobi":
    case "prc":
    case "azw":
      return "mobi";
    case "azw3":
    case "kf8":
      return "azw3";
    case "fb2":
    case "fbz":
    case "fb2.zip":
      return "fb2";
    case "cbz":
      return "cbz";
    case "pdf":
      return "pdf";
    default:
      return undefined;
  }
};

/** Lists entry names from the zip central directory (no decompression). */
const zipEntryNames = async (file: Blob): Promise<string[]> => {
  const tailSize = Math.min(file.size, 65557);
  const tail = await readBytes(file, file.size - tailSize, file.size);
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return [];
  const total = view.getUint16(eocd + 10, true);
  const size = view.getUint32(eocd + 12, true);
  const offset = view.getUint32(eocd + 16, true);
  if (offset === 0xffffffff || offset + size > file.size) return [];
  const dir = await readBytes(file, offset, offset + size);
  const dv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const decoder = new TextDecoder();
  const names: string[] = [];
  let pos = 0;
  for (let n = 0; n < total && pos + 46 <= dir.length; n++) {
    if (dv.getUint32(pos, true) !== 0x02014b50) break;
    const nameLen = dv.getUint16(pos + 28, true);
    const extraLen = dv.getUint16(pos + 30, true);
    const commentLen = dv.getUint16(pos + 32, true);
    names.push(decoder.decode(dir.subarray(pos + 46, pos + 46 + nameLen)));
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return names;
};

const IMAGE_EXT = /\.(jpe?g|png|gif|bmp|webp|svg|jxl|avif)$/i;

const detectZip = async (file: Blob, filename?: string): Promise<BookFormat> => {
  const head = ascii(await readBytes(file, 0, 120), 0, 120);
  if (head.includes("application/epub+zip")) return "epub";
  const names = await zipEntryNames(file);
  if (names.includes("META-INF/container.xml") || names.includes("mimetype")) return "epub";
  if (names.some((n) => n.toLowerCase().endsWith(".fb2"))) return "fb2";
  const images = names.filter((n) => IMAGE_EXT.test(n)).length;
  if (names.length > 0 && images / names.length >= 0.5) return "cbz";
  return formatFromExtension(filename) ?? "epub";
};

const MOBI_MAGIC_OFFSET = 60;

/** Distinguishes plain MOBI from KF8 (AZW3), including combined MOBI/KF8 files. */
const detectMobi = async (file: Blob, filename?: string): Promise<BookFormat> => {
  const ext = extensionOf(filename);
  try {
    const head = await readBytes(file, 0, 78 + 8);
    const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
    const recordCount = hv.getUint16(76, false);
    if (recordCount > 0) {
      const rec0 = hv.getUint32(78, false);
      const header = await readBytes(file, rec0, rec0 + 16 + 232 + 4096);
      const dv = new DataView(header.buffer, header.byteOffset, header.byteLength);
      if (ascii(header, 16, 20) === "MOBI") {
        const headerLength = dv.getUint32(20, false);
        const version = dv.getUint32(36, false);
        if (version >= 8) return "azw3";
        const exthStart = 16 + headerLength;
        if (ascii(header, exthStart, exthStart + 4) === "EXTH") {
          const count = dv.getUint32(exthStart + 8, false);
          let pos = exthStart + 12;
          for (let i = 0; i < count && pos + 8 <= header.length; i++) {
            const type = dv.getUint32(pos, false);
            const len = dv.getUint32(pos + 4, false);
            if (type === 121) return "azw3";
            if (len < 8) break;
            pos += len;
          }
        }
        return ext === "azw3" ? "azw3" : "mobi";
      }
    }
  } catch {
    // fall through to the extension
  }
  return ext === "azw3" || ext === "kf8" ? "azw3" : "mobi";
};

const isFictionBook = (text: string): boolean => {
  const trimmed = text.replace(/^﻿/, "").trimStart();
  return trimmed.startsWith("<") && /<FictionBook[\s>]/.test(trimmed);
};

/** Detects the format from magic bytes, falling back to the file name. */
export async function detectFormat(file: Blob, filename?: string): Promise<BookFormat> {
  const head = await readBytes(file, 0, 4096);
  if (ascii(head, 0, 4) === "%PDF") return "pdf";
  if (head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04)
    return detectZip(file, filename);
  if (ascii(head, MOBI_MAGIC_OFFSET, MOBI_MAGIC_OFFSET + 8) === "BOOKMOBI")
    return detectMobi(file, filename);
  if (isFictionBook(new TextDecoder().decode(head))) return "fb2";
  const byExtension = formatFromExtension(filename);
  if (byExtension) return byExtension;
  throw new Error("Unsupported or unrecognized book format");
}

const FILE_NAME: Record<BookFormat, string> = {
  epub: "book.epub",
  mobi: "book.mobi",
  azw3: "book.azw3",
  fb2: "book.fb2",
  cbz: "book.cbz",
  pdf: "book.pdf",
};

/** Foliate keys its parsers off `File.name`/`type`, so give anonymous blobs a name. */
export const asBookFile = (file: Blob, format: BookFormat): File =>
  new File([file], FILE_NAME[format], { type: file.type });

type Loose = Record<string, unknown> | string | undefined | null;

const text = (value: unknown): string | undefined => {
  if (typeof value === "string") return value.trim() || undefined;
  if (Array.isArray(value)) {
    const parts = value.map(text).filter((v): v is string => !!v);
    return parts.length ? parts.join(", ") : undefined;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("name" in record) return text(record.name);
    const first = Object.values(record)[0];
    return text(first);
  }
  return undefined;
};

const firstText = (value: unknown): string | undefined =>
  Array.isArray(value) ? text(value[0]) : text(value);

/** Extracts title, author, language and cover without rendering the book. */
export async function readMetadata(file: Blob, filename?: string): Promise<BookMeta> {
  const format = await detectFormat(file, filename);
  if (format === "pdf") await applyPdfAssetBase();
  const { makeBook } = await import("../vendor/foliate-js/view.js");
  const book = await makeBook(asBookFile(file, format));
  try {
    const metadata = (book.metadata ?? {}) as Record<string, Loose>;
    const fallbackTitle = filename?.replace(/\.[^.]+$/, "") || "Untitled";
    const meta: BookMeta = {
      title: text(metadata.title) ?? fallbackTitle,
      format,
    };
    const author = text(metadata.author);
    if (author) meta.author = author;
    const language = firstText(metadata.language);
    if (language) meta.language = language;
    try {
      const cover = await book.getCover?.(format === "pdf" ? COVER_WIDTH : undefined);
      if (cover) meta.cover = cover;
    } catch {
      // a missing or broken cover is not fatal
    }
    return meta;
  } finally {
    try {
      await book.destroy?.();
    } catch {
      // ignore teardown failures
    }
  }
}
