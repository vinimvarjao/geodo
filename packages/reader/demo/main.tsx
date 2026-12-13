import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  DEFAULT_READER_SETTINGS,
  Reader,
  detectFormat,
  readMetadata,
  type BookFormat,
  type BookMeta,
  type Highlight,
  type ReaderHandle,
  type ReaderLocation,
  type ReaderSettings,
  type TextSelection,
  type TocItem,
} from "../src";

function Toc({ items, onGo }: { items: TocItem[]; onGo: (href: string) => void }) {
  return (
    <>
      {items.map((item, i) => (
        <div key={i} style={{ paddingLeft: 8 }}>
          <button onClick={() => onGo(item.href)}>{item.label}</button>
          {item.children && <Toc items={item.children} onGo={onGo} />}
        </div>
      ))}
    </>
  );
}

function App() {
  const [book, setBook] = useState<{ file: File; format: BookFormat } | null>(null);
  const [meta, setMeta] = useState<BookMeta | null>(null);
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [location, setLocation] = useState<ReaderLocation | null>(null);
  const [selection, setSelection] = useState<TextSelection | null>(null);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [status, setStatus] = useState("");
  const handle = useRef<ReaderHandle>(null);
  const set = <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) => setSettings((s) => ({ ...s, [k]: v }));

  const onFile = async (file: File) => {
    setToc([]);
    setLocation(null);
    setHighlights([]);
    const format = await detectFormat(file, file.name);
    setMeta(await readMetadata(file, file.name));
    setBook({ file, format });
  };

  return (
    <>
      <div className="bar">
        <input type="file" id="file" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
        <select value={settings.theme} onChange={(e) => set("theme", e.target.value as ReaderSettings["theme"])}>
          <option>light</option><option>dark</option><option>sepia</option>
        </select>
        <select value={settings.fontFamily} onChange={(e) => set("fontFamily", e.target.value as ReaderSettings["fontFamily"])}>
          <option>serif</option><option>sans</option>
        </select>
        <select value={settings.flow} onChange={(e) => set("flow", e.target.value as ReaderSettings["flow"])}>
          <option>paginated</option><option>scrolled</option>
        </select>
        <label>size <input type="range" min={12} max={32} value={settings.fontSize} onChange={(e) => set("fontSize", +e.target.value)} /></label>
        <label>margin <input type="range" min={0} max={0.25} step={0.01} value={settings.margin} onChange={(e) => set("margin", +e.target.value)} /></label>
        <button onClick={() => void handle.current?.prev()}>prev</button>
        <button onClick={() => void handle.current?.next()}>next</button>
        <button onClick={() => void handle.current?.goTo(0.5)}>50%</button>
        <button
          disabled={!selection}
          onClick={() =>
            selection &&
            setHighlights((h) => [...h, { id: String(h.length + 1), cfiRange: selection.cfiRange, color: "yellow", text: selection.text }])
          }
        >
          highlight selection
        </button>
        <span id="status">
          {meta && `${meta.format} | ${meta.title} | ${meta.author ?? "-"} | ${meta.language ?? "-"} | cover ${meta.cover ? meta.cover.size : "none"}`}
          {location && ` | ${(location.progress * 100).toFixed(1)}% ${location.chapter ?? ""} ${location.cfi}`}
          {status && ` | ${status}`}
        </span>
      </div>
      <div className="main">
        <div className="stage">
          {book && (
            <Reader
              ref={handle}
              file={book.file}
              format={book.format}
              settings={settings}
              highlights={highlights}
              onRelocate={setLocation}
              onSelection={setSelection}
              onHighlightClick={(id) => setStatus(`highlight ${id} clicked`)}
              onReady={setToc}
              onError={(e) => setStatus(`error: ${e.message}`)}
            />
          )}
        </div>
        <aside>
          <Toc items={toc} onGo={(href) => void handle.current?.goTo(href)} />
        </aside>
      </div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
