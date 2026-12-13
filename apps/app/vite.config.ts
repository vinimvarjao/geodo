import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { cpSync, existsSync, readFileSync, statSync, createReadStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const PDFJS_DIRS = ["cmaps", "standard_fonts"];
const pdfjsSource = fileURLToPath(new URL("../../packages/reader/vendor/foliate-js/vendor/pdfjs", import.meta.url));

/** Serves pdf.js CMaps and standard fonts at /pdfjs/ (dev) and copies them into the build output. */
function pdfjsAssets(): Plugin {
  let outDir = "dist";
  return {
    name: "geodo-pdfjs-assets",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "").split("?")[0] ?? "";
        const m = /^\/pdfjs\/((?:cmaps|standard_fonts)\/[\w.-]+)$/.exec(url);
        const file = m?.[1] ? join(pdfjsSource, m[1]) : undefined;
        if (file && existsSync(file) && statSync(file).isFile()) createReadStream(file).pipe(res);
        else next();
      });
    },
    closeBundle() {
      for (const dir of PDFJS_DIRS) cpSync(join(pdfjsSource, dir), join(outDir, "pdfjs", dir), { recursive: true });
    },
  };
}

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    pdfjsAssets(),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icon.svg", "apple-touch-icon.png", "favicon-16.png", "favicon-32.png"],
      manifest: {
        name: "Geodo",
        short_name: "Geodo",
        description: "Read, learn, crystallize.",
        theme_color: "#FBF7F0",
        background_color: "#FBF7F0",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff,woff2}"],
        navigateFallback: "/index.html",
      },
    }),
  ],
});
