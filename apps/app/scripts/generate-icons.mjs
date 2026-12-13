import { mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const assets = join(root, "assets");
const publicDir = join(root, "public");
const res = join(root, "android/app/src/main/res");
const PAPER = "#FBF7F0";

const png = async (svg, size, out) => {
  mkdirSync(dirname(out), { recursive: true });
  await sharp(join(assets, svg), { density: 384 }).resize(size, size).png().toFile(out);
};

const circle = (size) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`);

const round = async (size, out) => {
  const base = await sharp(join(assets, "bolota-maskable.svg"), { density: 384 }).resize(size, size).png().toBuffer();
  await sharp(base).composite([{ input: circle(size), blend: "dest-in" }]).png().toFile(out);
};

const splash = async (w, h, out) => {
  const art = Math.round(Math.min(w, h) * 0.42);
  const icon = await sharp(join(assets, "bolota-foreground.svg"), { density: 384 }).resize(art, art).png().toBuffer();
  mkdirSync(dirname(out), { recursive: true });
  await sharp({ create: { width: w, height: h, channels: 3, background: PAPER } })
    .composite([{ input: icon, gravity: "centre" }])
    .png()
    .toFile(out);
};

// PWA
copyFileSync(join(assets, "bolota-icon.svg"), join(publicDir, "icon.svg"));
await png("bolota-icon.svg", 192, join(publicDir, "icons/icon-192.png"));
await png("bolota-icon.svg", 512, join(publicDir, "icons/icon-512.png"));
await png("bolota-maskable.svg", 512, join(publicDir, "icons/icon-maskable-512.png"));
await png("bolota-maskable.svg", 180, join(publicDir, "apple-touch-icon.png"));
await png("bolota-icon.svg", 32, join(publicDir, "favicon-32.png"));
await png("bolota-icon.svg", 16, join(publicDir, "favicon-16.png"));

// Android launcher
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, k] of Object.entries(densities)) {
  const dir = join(res, `mipmap-${name}`);
  await png("bolota-icon.svg", Math.round(48 * k), join(dir, "ic_launcher.png"));
  await round(Math.round(48 * k), join(dir, "ic_launcher_round.png"));
  await png("bolota-foreground.svg", Math.round(108 * k), join(dir, "ic_launcher_foreground.png"));
}

// Splash
const portrait = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
await splash(480, 320, join(res, "drawable/splash.png"));
for (const [name, [w, h]] of Object.entries(portrait)) {
  await splash(w, h, join(res, `drawable-port-${name}/splash.png`));
  await splash(h, w, join(res, `drawable-land-${name}/splash.png`));
}
