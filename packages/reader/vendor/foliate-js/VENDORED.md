# foliate-js (vendored)

- Source: https://github.com/johnfactotum/foliate-js (MIT, see LICENSE)
- Commit: 78914aef4466eb960965702401634c2cb348e9b1
- Commit date: 2026-05-01
- Vendored: 2026-12-13

Omitted: tests, UI, rollup config, reader.js, quote-image.js, source maps.

Local modifications:
- `pdf.js`: pdf.js worker and assets are resolved through Vite
  (`?worker&url`-free `new URL(..., import.meta.url)` literals and `?raw` CSS imports)
  instead of top-level `fetch` calls, so bundlers can emit them.
- `pdf.js`: `getCover(width)` renders the first page to a PNG at the given pixel width;
  `destroy()` also revokes cached page blob URLs.
- `pdf.js`, `comic-book.js`: `rendition.spread = 'none'` so PDF/CBZ pages map one-to-one to `page:<n>`.
- `paginator.js`: `setStylesImportant` ignores a missing element (a render racing an iframe reload had `document.body === null`).
- `paginator.js`: touchend only snaps after an actual drag, so a tap-triggered page turn is not undone by the snap; `scrolled`/`columnize` return when the document body is missing.
- `paginator.js`: `#afterScroll` returns when the view document is gone (late debounced scroll after teardown).
- `pdf.js`: pages are rasterised at up to 2x the device pixel ratio and publish `--geodo-pixel-ratio`, so CSS zoom of a page stays sharp.
