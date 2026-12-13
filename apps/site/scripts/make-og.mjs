// Renders public/og-en.png and public/og-pt-br.png (1200x630) from inline SVG.
// Run: node apps/site/scripts/make-og.mjs   (uses the sharp that Astro already depends on)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(createRequire(join(here, "../package.json")).resolve("astro/package.json"))("sharp");

const copy = {
  en: { sub: "Plain rock outside, crystal inside.", line: "Read. Crystallize. Review.", tag: "Free and open source reading companion" },
  "pt-br": { sub: "Por fora, pedra comum. Por dentro, cristal.", line: "Ler. Cristalizar. Revisar.", tag: "Companheiro de leitura gratuito e de código aberto" },
};
for (const [loc, c] of Object.entries(copy)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#FBF7F0"/><rect y="560" width="1200" height="70" fill="#F2EBDD"/>
<g transform="translate(90 120)"><path d="M120 0 230 110 190 290H50L10 110Z" fill="#0FA3A3"/><path d="M120 0 85 110h70Z M85 110 50 290h140l-35-180Z" fill="#fff" opacity=".28"/><path d="M230 150 290 290H200Z" fill="#FFB020"/></g>
<text x="440" y="250" font-family="Georgia, serif" font-size="120" font-weight="700" fill="#2A2620">Geodo</text>
<text x="440" y="330" font-family="Georgia, serif" font-size="40" fill="#0B7B7B">${c.sub}</text>
<text x="440" y="400" font-family="Arial, sans-serif" font-size="34" fill="#5F5748">${c.line}</text>
<text x="440" y="470" font-family="Arial, sans-serif" font-size="28" fill="#5F5748">${c.tag}</text>
<text x="90" y="605" font-family="Arial, sans-serif" font-size="26" fill="#5F5748">geodo.forjacorp.com</text></svg>`;
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(join(here, `../public/og-${loc}.png`));
}
