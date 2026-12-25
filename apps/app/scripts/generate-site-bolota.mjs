// Writes the website's Bolota (self-contained animated SVG files) from the app's drawing.
// Run: pnpm --filter @geodo/app site-bolota
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drawBolota } from "../src/components/bolota-rig.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "../site/public/bolota");
const css = readFileSync(join(root, "src/components/bolota.css"), "utf8").replace(/\s+/g, " ");

mkdirSync(out, { recursive: true });
for (const [name, state, size] of [["hero", "shining", 160], ["head", "open", 48]]) {
  // An <img> clips at its edges, so the hero gets room for its stars and jump.
  const svg = drawBolota(state, size)
    .replace('viewBox="0 0 400 400"', name === "hero" ? 'viewBox="-30 -40 460 460"' : 'viewBox="0 0 400 400"')
    .replace("<defs>", `<style>${css.replaceAll("<", "&lt;")}</style><defs>`);
  writeFileSync(join(out, `${name}.svg`), `${svg}\n`);
}
