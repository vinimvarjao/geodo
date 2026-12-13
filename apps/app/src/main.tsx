import { createI18n, I18nextProvider } from "@geodo/i18n";
import "@geodo/ui/styles.css";
import { setPdfAssetBase } from "@geodo/reader";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./app.css";
import { removeServiceWorkerOnNative } from "./lib/native-sw";
import { ThemeProvider } from "./lib/theme";

void removeServiceWorkerOnNative().catch(() => undefined);

setPdfAssetBase({
  cMapUrl: new URL(`${import.meta.env.BASE_URL}pdfjs/cmaps/`, window.location.href).href,
  standardFontDataUrl: new URL(`${import.meta.env.BASE_URL}pdfjs/standard_fonts/`, window.location.href).href,
});

const i18n = createI18n();
i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
});
document.documentElement.lang = i18n.language;

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

createRoot(root).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </I18nextProvider>
  </StrictMode>,
);
