// Bolota's drawing: one SVG rig, posed by data attributes and animated in bolota.css.
// data-s = state, data-p = body (quad, up, ball), data-e = eyes, data-m = mouth, --k = crystal shine.
export type BolotaState = "curled" | "open" | "shining" | "worried" | "sleeping";
export type BolotaPose = BolotaState | "hello" | "listen" | "write" | "lying";
export type Eyes = "open" | "shut" | "joy" | "dizzy" | "wide" | "sly";
export type Mouth = "smile" | "open" | "sad" | "o" | "yawn";
type Crystal = readonly [x: number, y: number, r: number, w: number, h: number, c: "mid" | "deep" | "warm"];
type Shades = readonly [string, string, string];
type Line = readonly [string, string, string];

export const SHINE: Record<BolotaPose, number> = {
  curled: 0,
  open: 0.65,
  shining: 1,
  worried: 0.15,
  sleeping: 0.25,
  hello: 0.65,
  listen: 0.65,
  write: 0.65,
  lying: 0.4,
};
/** Body, eyes and mouth of each pose; scenes may override the face on their own. */
export const POSE: Record<BolotaPose, readonly ["quad" | "up" | "ball", Eyes, Mouth]> = {
  open: ["quad", "open", "smile"],
  worried: ["quad", "open", "sad"],
  lying: ["quad", "shut", "smile"],
  curled: ["ball", "open", "smile"],
  sleeping: ["ball", "shut", "smile"],
  shining: ["up", "joy", "open"],
  hello: ["up", "open", "open"],
  listen: ["up", "open", "o"],
  write: ["up", "open", "smile"],
};
/** Tiny sizes show only the head (or the ball), so standing up makes no sense there. */
export const isBust = (size: number): boolean => size < 60;
const BANDS = [0, 1, 2] as const;
const L = "#5f3d33",
  L2 = "#a86f55";
const DOME = "M36 288C28 188 84 112 166 112C246 112 294 174 292 262C292 284 284 294 270 297Q160 313 52 301Q37 300 36 288Z";
const EDGE = [118, 152, 186, 220] as const,
  edge = (x: number) => `M${x - 6} 90Q${x + 22} 200 ${x - 4} 330`,
  wedge = (a: number, c: number) => `M${a - 6} 90Q${a + 22} 200 ${a - 4} 330H${c - 4}Q${c + 22} 200 ${c - 6} 90Z`;
const PAL: Record<Crystal[5], Shades> = {
    mid: ["#d6fbf5", "#56d9d3", "#1fb0b0"],
    deep: ["#9cebe6", "#17a9a9", "#0b7780"],
    warm: ["#fff0b8", "#ffbe3d", "#ee8d12"],
  },
  DULL: Shades = ["#c3cbc6", "#9eaaa6", "#7f8d8b"];
const crystal = ([x, y, r, w, h, c]: Crystal, i: number) => {
  const a = w / 2,
    s = -h * 0.68,
    p = w * 0.17,
    face = ([l, m, d]: Shades) =>
      `<path d="M${-a} 24V${s}L${-p} ${s + 9}V24Z" fill="${l}"/><path d="M${-p} 24V${s + 9}H${p * 1.6}V24Z" fill="${m}"/><path d="M${p * 1.6} 24V${s + 9}L${a} ${s}V24Z" fill="${d}"/><path d="M${-a} ${s}L0 ${-h}L${-p} ${s + 9}Z" fill="${m}"/><path d="M${-p} ${s + 9}L0 ${-h}L${p * 1.6} ${s + 9}Z" fill="${l}"/><path d="M${p * 1.6} ${s + 9}L0 ${-h}L${a} ${s}Z" fill="${m}"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${r})"><g class="cry">${face(DULL)}<g class="viv">${face(PAL[c])}<path class="glint" style="animation-delay:${i * -0.7}s" d="M${-a + 5} ${s + 14}V-14" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g></g></g>`;
};
const CR: Crystal[] = [
  [84, 152, -38, 30, 54, "mid"],
  [246, 150, 38, 30, 52, "deep"],
  [122, 126, -19, 40, 76, "deep"],
  [211, 123, 18, 42, 78, "warm"],
  [166, 114, 0, 50, 90, "mid"],
];
const star = (x: number, y: number, r: number, d: number) =>
  `<path class="spark" style="animation-delay:${d}s" d="M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="#ffb020"/>`;
const at = (list: readonly number[], i: number) => list[i] ?? 0;
const mix = (a: number, b: number, q: number) => a + (b - a) * q,
  num = /-?\d+(?:\.\d+)?/g;
const mixPath = (a: string, b: string, q: number) => {
  const B = b.match(num) ?? [];
  let i = 0;
  return a.replace(num, (x) => mix(+x, +(B[i++] ?? x), q).toFixed(2));
};
const DOMEC = "M36 288 C28 188 84 112 166 112 C246 112 294 174 292 262 C292 284 284 294 270 297 C197 308 124 309 52 301 C42 300 37 296 36 288 Z";
const RING = (() => {
  const A = [155, 262, 370, 412, 490, 515] as const,
    p = (d: number, k = 0) => {
      const a = (d * Math.PI) / 180;
      return [200 + 110 * (Math.cos(a) - k * Math.sin(a)), 238 + 110 * (Math.sin(a) + k * Math.cos(a))].map((v) => v.toFixed(2)).join(" ");
    };
  let s = "M" + p(A[0]);
  A.slice(1).forEach((to, i) => {
    const from = A[i] ?? to,
      k = (4 / 3) * Math.tan(((to - from) * Math.PI) / 720);
    s += ` C${p(from, k)} ${p(to, -k)} ${p(to)}`;
  });
  return s + " Z";
})();
const spin = (x: number, y: number) => {
  const a = (-9 * Math.PI) / 180,
    X = x - 200,
    Y = y - 238;
  return `${(200 + X * Math.cos(a) - Y * Math.sin(a)).toFixed(2)} ${(238 + X * Math.sin(a) + Y * Math.cos(a)).toFixed(2)}`;
};
const line0 = (x: number): Line => [`${x - 6} 90`, `${x + 22} 200`, `${x - 4} 330`],
  line1 = (b: number): Line => [spin(182 + b * 0.72, 116), spin(182 + b * 1.3, 238), spin(182 + b * 0.72, 360)];
const open_ = (l: Line) => `M${l[0]} Q${l[1]} ${l[2]}`,
  band_ = (l: Line, m: Line) => `M${l[0]} Q${l[1]} ${l[2]} L${m[2]} Q${m[1]} ${m[0]} Z`;
const MER = [-74, -41, -8, 25] as const;
const tail = (g: number): [string, string] => {
  const bez = (t: number, a: number, b: number, c: number, d: number) =>
      (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d,
    at = (t: number): [number, number] => [bez(t, 90, 92, 160, 226), bez(t, 274, 338, 345, 340)],
    A: string[] = [],
    B: string[] = [],
    R: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const w = i / 24,
      t = w * g,
      [x, y] = at(t),
      [X, Y] = at(t + 0.01),
      d = Math.hypot(X - x, Y - y),
      h = g * (1 + 10 * Math.min(1, w / 0.45)) * (1 - 0.3 * w),
      nx = (-(Y - y) / d) * h,
      ny = ((X - x) / d) * h,
      a = `${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`,
      b = `${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}`;
    A.push(a);
    B.unshift(b);
    if (i == 10 || i == 15 || i == 20) R.push(`M${a}L${b}`);
  }
  const [ex, ey] = at(g),
    [fx, fy] = at(g - 0.02),
    e = Math.hypot(ex - fx, ey - fy) || 1,
    o = g * 13;
  return ["M" + A.join("L") + `Q${(ex + ((ex - fx) / e) * o).toFixed(1)} ${(ey + ((ey - fy) / e) * o).toFixed(1)} ` + B.join("L") + "Z", R.join("")];
};
let n = 0;
/** SVG markup for one mascot. Everything in it is generated here, never from user input. */
export function drawBolota(s: BolotaPose, size: number, k: number = SHINE[s]): string {
  const bust = isBust(size),
    [P, E, M] = POSE[s];
  const u = `bolota${n++}-`,
    url = (x: string) => `url(#${u}${x})`;
  const leg = (x: number, cls: string, far = false) =>
    `<g transform="translate(${x} 296)"><g class="t leg ${cls}"><g class="${cls && "wave"}"><path d="M-19-14L-18 26C-21 42-14 50 0 50H16C27 50 28 39 21 32L18-14Z" fill="${far ? "#c58f70" : url("skin")}" stroke="${L}" stroke-width="3.5" stroke-linejoin="round"/><path class="fine" d="M8 49v-7M17 48v-7" stroke="${far ? "#e9c7a8" : "#fff6e6"}" stroke-width="5" stroke-linecap="round"/></g></g></g>`;
  const ear = (x: number, y: number, r: number, far = false) =>
    `<g transform="translate(${x} ${y}) rotate(${r})"><g class="t ear"><g class="twitch"><path d="M-10 8C-20-8-19-36-7-45Q0-50 7-45C19-36 20-8 10 8Z" fill="${far ? "#c58f70" : url("skin")}" stroke="${L}" stroke-width="3.2"/>${far ? "" : '<path d="M-4 1C-10-12-9-28-3-35Q0-38 3-35C9-28 10-12 4 1Z" fill="#ec9c8b"/>'}</g></g></g>`;
  const claw = 'stroke="#fff6e6" stroke-width="4.5" stroke-linecap="round" class="fine"';
  const arm = (x: number, y: number, cls: string, far = false) =>
    `<g transform="translate(${x} ${y})"><g class="t ${cls}"><g class="swing"><path d="M-14-8C-17 16-15 40-11 50Q0 62 12 50C16 38 17 14 14-8Q0-20-14-8Z" fill="${far ? "#d9a883" : url("skin")}" stroke="${L}" stroke-width="3.5"/><path d="M-6 50v5M1 52v5M8 50v5" fill="none" ${claw}/>${far ? "" : `<g class="f pencil"><path d="M-3 62L20 18l9 5L6 66l-10 5Z" fill="#ffb020" stroke="${L}" stroke-width="3" stroke-linejoin="round"/><path d="M-4 71l2-9 8 4Z" fill="#fff1d6" stroke="${L}" stroke-width="2.5" stroke-linejoin="round"/></g>`}</g></g></g>`;
  const foot = (x: number, far = false) =>
    `<path d="M${x - 24} 318C${x - 28} 336 ${x - 26} 348 ${x - 10} 348H${x + 26}C${x + 42} 348 ${x + 40} 330 ${x + 24} 328L${x + 12} 312Z" fill="${far ? "#c58f70" : url("skin")}" stroke="${L}" stroke-width="3.5" stroke-linejoin="round"/><path d="M${x + 16} 347v-7M${x + 27} 346v-7" ${claw}/>`;
  const upBack = `${arm(284, 222, "armF", true)}<path d="M150 300C118 306 92 322 74 334C64 342 70 352 82 349C108 344 134 344 164 340Z" fill="${url("s1")}" stroke="${L}" stroke-width="3.5" stroke-linejoin="round"/><path d="M106 316l8 26M128 306l8 36" stroke="${L}" stroke-width="3" class="fine"/>${foot(262, true)}<path d="M212 150C288 170 318 232 302 290C294 322 268 334 232 335H166C140 330 134 300 150 262Z" fill="${url("skin")}" stroke="${L}" stroke-width="3.5"/><path d="M246 206C284 222 294 262 284 290C274 314 246 320 222 314Z" fill="#fff4e2" class="fine"/><path d="M262 250q14 4 26 1M258 272q14 4 28 1M252 293q14 4 26 0" fill="none" stroke="#d9a47f" stroke-width="3" stroke-linecap="round" class="fine"/>${foot(196)}`;
  const book = `<g class="f book" transform="translate(326 268) rotate(-8)"><path d="M-38-20L0-12L38-20V22L0 30L-38 22Z" fill="#0fa3a3" stroke="${L}" stroke-width="3.5" stroke-linejoin="round"/><path d="M-32-22L0-14L32-22V16L0 24L-32 16Z" fill="#fffaf0" stroke="${L}" stroke-width="2.5" stroke-linejoin="round"/><path d="M0-14V24M-24-10l16 4M-24-1l16 4M8-6l16-4M8 3l16-4" fill="none" stroke="#9aa9a4" stroke-width="2.5" stroke-linecap="round"/></g>`;
  const front = `<g clip-path="${url("d")}"><g clip-path="${url("fr")}"><path d="${DOME}" fill="${url("s1")}"/><path class="plate" d="${DOME}" fill="${url("hex")}"/><path d="M36 288Q160 304 292 280V320H36Z" fill="${L}" opacity=".16"/></g></g><g clip-path="${url("fr")}"><path d="${DOME}" fill="none" stroke="${L}" stroke-width="4.5"/></g><g clip-path="${url("d")}"><path d="${edge(220)}" fill="none" stroke="${L}" stroke-width="4"/></g>`;
  const bandsStand =
    BANDS.map(
      (i) =>
        `<g clip-path="${url("w" + i)}"><path d="${DOME}" transform="translate(166 300) scale(1.035) translate(-166 -300)" fill="${url("s2")}" stroke="${L}" stroke-width="4.5"/><g clip-path="${url("D")}"><path d="${edge(at(EDGE, i) + 7)}" fill="none" stroke="#fff" stroke-width="5" opacity=".35"/></g></g>`,
    ).join("") + `<g clip-path="${url("D")}">${EDGE.map((x) => `<path d="${edge(x)}" fill="none" stroke="${L}" stroke-width="4"/>`).join("")}</g>`;
  // closed ball: same three bands as the standing shell, wrapped pole to pole
  const RB = BANDS.map((i) => band_(line1(at(MER, i)), line1(at(MER, i + 1))));
  const ballArt = `<circle cx="200" cy="238" r="110" fill="${url("s1")}"/><circle class="plate" cx="200" cy="238" r="110" fill="${url("hex")}"/><g clip-path="${url("o")}">${BANDS.map((i) => `<g clip-path="${url("b" + i)}"><circle cx="200" cy="238" r="110" fill="${url("s2")}"/><path class="plate" d="${open_(line1(at(MER, i) + 9))}" fill="none" stroke="#fff" stroke-width="5" opacity=".35"/></g>`).join("")}${MER.map((b) => `<path d="${open_(line1(b))}" fill="none" stroke="${L}" stroke-width="4"/>`).join("")}<path d="M80 262Q200 372 320 262V360H80Z" fill="${L}" opacity=".15"/></g><circle cx="200" cy="238" r="110" fill="none" stroke="${L}" stroke-width="4.5"/><path d="M112 206C120 180 136 162 156 152" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".42"/>`;
  const morph = `<g class="morph" id="${u}ms"><path class="mo" fill="${url("s1")}"/><path class="mo plate" fill="${url("hex")}"/><g clip-path="${url("mo")}"><path class="md" fill="${L}" opacity=".155"/></g><path class="mo" fill="none" stroke="${L}" stroke-width="4.5"/>${BANDS.map((i) => `<g clip-path="${url("m" + i)}"><path class="mw" fill="${url("s2")}" stroke="${L}" stroke-width="4.5"/><g clip-path="${url("mw")}"><path class="mh plate" fill="none" stroke="#fff" stroke-width="5" opacity=".35"/></g></g>`).join("")}<g clip-path="${url("mw")}">${MER.map(() => `<path class="me" fill="none" stroke="${L}" stroke-width="4"/>`).join("")}</g><path class="mg" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".42"/></g>`;
  const GAP = "M226 252Q250 200 330 206V292Q256 300 226 252Z";
  return `<svg xmlns="http://www.w3.org/2000/svg" class="bolota${size < 90 ? " sm" : ""}${bust ? " bust" : ""}" data-s="${bust && P == "up" ? "open" : s}" data-p="${bust && P == "up" ? "quad" : P}" data-e="${E}" data-m="${M}" width="${size}" height="${size}" viewBox="0 0 400 400" aria-hidden="true" style="--k:${k}"><defs>
<linearGradient id="${u}s1" x1=".25" y1="0" x2=".7" y2="1"><stop stop-color="#d9a57c"/><stop offset="1" stop-color="#a06a50"/></linearGradient>
<linearGradient id="${u}s2" x1=".25" y1="0" x2=".7" y2="1"><stop stop-color="#f3cfa2"/><stop offset="1" stop-color="#c98f69"/></linearGradient>
<linearGradient id="${u}skin" x1=".25" y1="0" x2=".7" y2="1"><stop stop-color="#ffe9cc"/><stop offset="1" stop-color="#efc199"/></linearGradient>
<linearGradient id="${u}eye" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#1f1618"/><stop offset="1" stop-color="#4b2a26"/></linearGradient>
<radialGradient id="${u}au"><stop stop-color="#5fe6dc" stop-opacity=".95"/><stop offset=".55" stop-color="#7ff0e4" stop-opacity=".4"/><stop offset="1" stop-color="#8ff5ea" stop-opacity="0"/></radialGradient>
<radialGradient id="${u}ck"><stop stop-color="#ff8f78" stop-opacity=".8"/><stop offset="1" stop-color="#ff8f78" stop-opacity="0"/></radialGradient>
<pattern id="${u}hex" width="26" height="45" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><path d="M13 0V8L0 15.500V30L13 37.500V45M13 8L26 15.500V30L13 37.500" fill="none" stroke="${L}" stroke-width="2.6" stroke-linejoin="round" opacity=".38"/></pattern>
<clipPath id="${u}d"><path d="${DOME}"/></clipPath><clipPath id="${u}D"><path d="${DOME}" transform="translate(166 300) scale(1.035) translate(-166 -300)"/></clipPath>
<clipPath id="${u}fr"><path d="${wedge(220, 420)}"/></clipPath>${BANDS.map((i) => `<clipPath id="${u}w${i}"><path d="${wedge(at(EDGE, i), at(EDGE, i + 1))}"/></clipPath>`).join("")}
<clipPath id="${u}o"><circle cx="200" cy="238" r="110"/></clipPath><clipPath id="${u}up"><path d="M60 60H360V247L222 252H60Z"/></clipPath><clipPath id="${u}dn"><path d="M60 400H360V247L222 252H60Z"/></clipPath>${RB.map((d, i) => `<clipPath id="${u}b${i}"><path d="${d}"/></clipPath><clipPath id="${u}m${i}"><path class="mb"/></clipPath>`).join("")}<clipPath id="${u}mo"><path class="mo"/></clipPath><clipPath id="${u}mw"><path class="mw"/></clipPath><clipPath id="${u}mf"><path class="mf"/></clipPath><clipPath id="${u}g"><path clip-rule="evenodd" d="M60 100H340V376H60Z${GAP}"/></clipPath></defs>
<g transform="${bust ? (P == "ball" ? "translate(-34 -44) scale(1.03)" : "translate(-212 -104) scale(1.38)") : size < 90 ? "translate(-3 14) scale(.97)" : "translate(6 25) scale(.93)"}">
<ellipse class="shade" cx="200" cy="350" rx="146" ry="14" fill="#2b2622" opacity=".17"/>
<circle class="aura" cx="180" cy="112" r="165" fill="${url("au")}"/>
<g class="hop"><g class="breathe"><g class="roll">
<g class="t rock">${CR.map(crystal).join("")}</g>
<g class="upr">${upBack}</g>
<g class="t legs"><g class="wag"><path d="M58 272C32 280 10 298 2 324C0 336 13 339 19 329C30 314 46 308 66 306Z" fill="${url("s1")}" stroke="${L}" stroke-width="3.5" stroke-linejoin="round"/><path d="M36 284l9 22M20 299l11 14" stroke="${L}" stroke-width="3" stroke-linecap="round"/></g>
${leg(126, "", true)}${leg(262, "", true)}<path d="M66 286H280Q276 322 236 326H104Q70 322 66 286Z" fill="${url("skin")}" stroke="${L}" stroke-width="3.5"/>${leg(92, "")}${leg(228, "paw")}</g>
<g class="t stand"><g class="t shell"><path d="${DOME}" fill="${url("s1")}"/><path class="plate" d="${DOME}" fill="${url("hex")}"/><g clip-path="${url("d")}"><path d="M36 288Q160 304 292 280V320H36Z" fill="${L}" opacity=".16"/></g><path d="${DOME}" fill="none" stroke="${L}" stroke-width="4.5"/>${bandsStand}<path d="M62 214C70 176 88 152 108 140" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".42"/></g></g>
<g class="t ball">${ballArt}<g class="f peek" clip-path="${url("o")}"><path d="${GAP}" fill="#4a2b27"/></g></g>
${morph}
<g class="t head"><g class="nod"><g transform="scale(1.23)">${ear(20, -40, 14, true)}
<path d="M-42 8C-46-30-16-50 14-45C40-40 56-16 82 4C95 12 97 27 86 33C68 43 42 47 12 46C-20 46-40 34-42 8Z" fill="${url("skin")}" stroke="${L}" stroke-width="3.2" stroke-linejoin="round"/>
<path d="M-41-2C-38-36-14-50 14-45C38-40 52-20 70-5C54-7 45-15 32-20C10-28-16-24-41-2Z" fill="${url("s1")}" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>
<path class="plate fine" d="M-18-41L-14-25M2-46L4-27M22-42L20-24M39-29L35-19" stroke="${L}" stroke-width="2.4" stroke-linecap="round" opacity=".5"/>
${ear(-7, -37, -8)}
<ellipse cx="4" cy="25" rx="16" ry="11" fill="${url("ck")}"/>
<g class="f e-open"><g class="blink"><g class="look"><ellipse cx="25" cy="2" rx="14" ry="17.5" fill="${url("eye")}"/><ellipse cx="26" cy="10" rx="8" ry="5" fill="#a8623c" opacity=".55"/><circle cx="29.500" cy="-4.500" r="5" fill="#fff"/><circle cx="20" cy="7" r="2.4" fill="#fff" opacity=".85"/></g></g></g>
<path class="f e-shut" d="M12 3q12 11 25 0" fill="none" stroke="#36211f" stroke-width="4.8" stroke-linecap="round"/><path class="f e-joy" d="M12 8q13-20 26 0" fill="none" stroke="#36211f" stroke-width="5.2" stroke-linecap="round"/>
<g class="f e-dizzy"><circle cx="25" cy="2" r="16.500" fill="#fff" stroke="#36211f" stroke-width="3"/><g class="spiral"><path d="M25 2c2-3 6 0 4 4s-10 3-11-3s6-12 13-10s11 11 6 17" fill="none" stroke="#36211f" stroke-width="3.4" stroke-linecap="round"/></g></g>
<g class="f e-wide"><circle cx="25" cy="1" r="18" fill="#fff" stroke="#36211f" stroke-width="3"/><circle cx="27" cy="1" r="7.500" fill="#1f1618"/><circle cx="30" cy="-2" r="2.600" fill="#fff"/></g>
<g class="f e-sly"><g class="look"><path d="M12 6Q25 3 39 6Q38 19 25 19T12 6Z" fill="${url("eye")}"/><circle cx="30" cy="10" r="3" fill="#fff"/></g><path d="M9 7Q25 1 41 7" fill="none" stroke="#36211f" stroke-width="4.5" stroke-linecap="round"/></g>
<path class="f brow" d="M17-22Q28-26 35-37" fill="none" stroke="#36211f" stroke-width="4.2" stroke-linecap="round"/>
<ellipse cx="87" cy="12" rx="10.500" ry="9.500" fill="#4a2a2a"/><path d="M84 7q4-3 7 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".65"/>
<path class="f m-smile" d="M78 30Q62 38 47 26" fill="none" stroke="${L}" stroke-width="3.6" stroke-linecap="round"/>
<g class="f m-open"><path d="M78 29Q61 32 45 24Q46 46 60 47Q73 46 78 29Z" fill="#6d2f34" stroke="${L}" stroke-width="3" stroke-linejoin="round"/><path d="M52 40q8-7 17 0q-4 5-9 5t-8-5Z" fill="#f58c86"/></g>
<ellipse class="f m-o" cx="64" cy="33" rx="7" ry="8" fill="#6d2f34" stroke="${L}" stroke-width="3"/>
<g class="f m-yawn"><path d="M79 28Q62 26 44 22Q42 56 60 60Q77 58 79 28Z" fill="#6d2f34" stroke="${L}" stroke-width="3" stroke-linejoin="round"/><path d="M50 50q10-10 20-1q-4 8-10 8t-10-7Z" fill="#f58c86"/></g>
<path class="f m-sad" d="M73 33q-5-5-9 0t-9 0" fill="none" stroke="${L}" stroke-width="3.6" stroke-linecap="round"/>
<g class="f bubble"><circle cx="102" cy="20" r="14" fill="#bdeef2" fill-opacity=".8" stroke="#5fb9c6" stroke-width="2.500"/><circle cx="97" cy="15" r="3.500" fill="#fff"/></g>
<g class="f sweat"><path class="drop" d="M58-46q11 15 0 20q-11-5 0-20Z" fill="#59c9e0" stroke="#fff" stroke-width="1.5"/></g></g></g></g>
<g class="mfront" clip-path="${url("mf")}"><use href="#${u}ms"/></g>
<g class="t stand"><g class="t shell">${front}</g></g>
<g class="t ball"><g class="f peek"><g clip-path="${url("o")}">${[
    ["up", "M60 60H360V247L222 252H60Z"],
    ["dn", "M60 400H360V247L222 252H60Z"],
  ]
    .map(
      ([c = "", d = ""]) =>
        `<g class="lid ${c}"><g clip-path="${url(c)}"><circle cx="200" cy="238" r="110" fill="${url("s1")}"/><circle class="plate" cx="200" cy="238" r="110" fill="${url("hex")}"/></g><path d="M222 252L330 248" stroke="${L}" stroke-width="4"/></g>`,
    )
    .join(
      "",
    )}</g><g clip-path="${url("g")}">${ballArt}</g><g class="rim" clip-path="${url("o")}"><path d="${GAP}" fill="none" stroke="${L}" stroke-width="4.5"/></g></g></g>
<g class="mtail"><path fill="${url("s1")}" stroke="${L}" stroke-width="3.5" stroke-linejoin="round"/><path fill="none" stroke="${L}" stroke-width="3" stroke-linecap="round" class="fine"/></g>
<g class="t btail"><path d="${tail(1)[0]}" fill="${url("s1")}" stroke="${L}" stroke-width="3.5" stroke-linejoin="round"/><path d="${tail(1)[1]}" fill="none" stroke="${L}" stroke-width="3" stroke-linecap="round" class="fine"/></g>
<g class="upr">${book}${arm(236, 226, "armN")}</g></g></g></g>
<g class="f stars">${star(42, 92, 18, 0)}${star(330, 92, 17, -0.7)}${star(384, 150, 11, -1.4)}${star(12, 170, 11, -1.8)}</g>
<g class="f zz" fill="#0b8c8f" font-family="inherit" font-weight="700"><text class="z" x="330" y="130" font-size="38">z</text><text class="z" style="animation-delay:-1.8s" x="362" y="98" font-size="27">z</text></g>
<g class="f birds">${BANDS.map((i) => `<g class="orbit" style="animation-delay:${-i * 0.5}s">${star(0, 0, 13, 0).replace('class="spark" ', "")}</g>`).join("")}</g><g class="fx"></g></g></svg>`;
}

/** Bends the lying body into the sleeping ball. Returns a cancel function. */
export function curlUp(v: SVGSVGElement, ms: number, done: () => void): () => void {
  const $ = (c: string) => [...v.querySelectorAll<SVGElement>(c)],
    one = (c: string) => v.querySelector<SVGElement>(c)!,
    set = (c: string, f: (i: number) => string) => $(c).forEach((e, i) => e.setAttribute("d", f(i)));
  const seg = (t: number, a: number, b: number) => {
      const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
      return x * x * (3 - 2 * x);
    },
    head = one(".head"),
    rock = one(".rock"),
    legs = one(".legs"),
    ms_ = one(".morph"),
    mf = one(".mf"),
    front = one(".mfront"),
    mt = $(".mtail path");
  const grow = (k: number) => `translate(166 300) scale(${k}) translate(-166 -300)`;
  let raf = 0,
    t0: number | undefined;
  const frame = (t: number) => {
    const q = seg(t, 0.2, 0.92),
      s = 1 - 0.15 * seg(t, 0, 0.34) + 0.18 * seg(t, 0.34, 0.86) - 0.03 * seg(t, 0.84, 1),
      up = 1 + (1 - s) * 0.55,
      k = mix(1.035, 1, q);
    const pre = `translate(${36 - 36 * s},${340 - 340 * up}) scale(${s},${up})`,
      out = mixPath(DOMEC, RING, q);
    const m = `${pre} translate(${mix(-1.9, -8, q)},${mix(43.8, 21.28, q)}) scale(${mix(1.02, 1.04, q)},${mix(0.98, 0.94, q)})`;
    ms_.setAttribute("transform", m);
    set(".mo", () => out);
    $(".mw").forEach((e) => {
      e.setAttribute("d", out);
      e.setAttribute("transform", grow(k));
    });
    set(".mb", (i) => mixPath(band_(line0(at(EDGE, i)), line0(at(EDGE, i + 1))), band_(line1(at(MER, i)), line1(at(MER, i + 1))), q));
    set(".mh", (i) => mixPath(open_(line0(at(EDGE, i) + 7)), open_(line1(at(MER, i) + 9)), q));
    set(".me", (i) => mixPath(open_(line0(at(EDGE, i))), open_(line1(at(MER, i))), q));
    set(".md", () => mixPath("M36 288Q160 304 292 280V320H36Z", "M80 262Q200 372 320 262V360H80Z", q));
    set(".mg", () => mixPath("M62 214C70 176 88 152 108 140", "M112 206C120 180 136 162 156 152", q));
    const e4 = mixPath(open_(line0(EDGE[3])), open_(line1(MER[3])), q);
    mf.setAttribute("d", e4 + " L460 360 L460 60 Z");
    mf.setAttribute("transform", m);
    front.style.display = t < 0.36 ? "" : "none";
    const out_ = seg(t, 0, 0.34),
      back = seg(t, 0.38, 0.95);
    head.style.transform = `translate(${mix(306, 272, back)}px,${mix(mix(292, 287, out_), 288, back)}px) rotate(${mix(mix(4, 0, out_), 3, back)}deg) scale(${mix(1, 0.96, back)})`;
    const px = `translate(${36 - 36 * s}px,${340 - 340 * up}px) scale(${s},${up})`;
    rock.style.transform = `${px} translate(${mix(-1.9, 34, q)}px,${mix(43.8, 20, q)}px) scale(${mix(1.02, 1, q)},${mix(0.98, 1, q)})`;
    const g = mix(1, 0.3, seg(t, 0.1, 0.55));
    legs.style.transform = `${px} translate(175px,300px) scale(${g}) translate(-175px,-300px) translateY(36px) scale(1,.92)`;
    legs.style.opacity = t < 0.6 ? "1" : "0";
    const w = seg(t, 0.58, 1),
      lx = 36 + s * (mix(1.02, 1.04, q) * mix(33, 90, q) + mix(-1.9, -8, q) - 36);
    one(".mtail").setAttribute("transform", `translate(${lx - 85.6} 0)`);
    if (w > 0.06) {
      const [d, l] = tail(w);
      mt[0]?.setAttribute("d", d);
      mt[1]?.setAttribute("d", l);
    } else mt.forEach((p) => p.setAttribute("d", ""));
  };
  const end = () => {
    cancelAnimationFrame(raf);
    [head, rock, legs].forEach((e) => {
      e.style.transform = "";
      e.style.opacity = "";
    });
    v.classList.remove("curling");
  };
  v.classList.add("curling");
  frame(0);
  raf = requestAnimationFrame(function go(now: number) {
    t0 ??= now;
    const t = Math.min(1, (now - t0) / ms);
    frame(t);
    if (t < 1) raf = requestAnimationFrame(go);
    else {
      v.classList.add("snap");
      done();
      end();
      requestAnimationFrame(() => requestAnimationFrame(() => v.classList.remove("snap")));
    }
  });
  return end;
}
