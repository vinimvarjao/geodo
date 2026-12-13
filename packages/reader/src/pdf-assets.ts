export interface PdfAssetBase {
  /** Directory URL (with trailing slash) holding the pdf.js CMap files. */
  cMapUrl?: string;
  /** Directory URL (with trailing slash) holding the pdf.js standard font files. */
  standardFontDataUrl?: string;
}

let configured: PdfAssetBase | undefined;

/**
 * Tells pdf.js where the host serves `cmaps/` and `standard_fonts/`
 * (copied from `vendor/foliate-js/vendor/pdfjs/`). Call once at startup.
 */
export function setPdfAssetBase(base: PdfAssetBase): void {
  configured = { ...configured, ...base };
}

/** Pushes the configured base into the vendored pdf.js before a PDF is opened. */
export async function applyPdfAssetBase(): Promise<void> {
  if (!configured) return;
  const mod = await import("../vendor/foliate-js/pdf.js");
  mod.setPdfAssetBase(configured);
}
