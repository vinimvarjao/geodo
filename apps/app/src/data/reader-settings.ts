import { DEFAULT_READER_SETTINGS, type ReaderSettings } from "@geodo/reader";

const KEY = "geodo.readerSettings";

export function loadReaderSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_READER_SETTINGS, ...(JSON.parse(raw) as Partial<ReaderSettings>) };
  } catch {
    // fall through to defaults
  }
  return DEFAULT_READER_SETTINGS;
}

export function saveReaderSettings(settings: ReaderSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
}
