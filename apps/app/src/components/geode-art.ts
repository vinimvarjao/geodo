// The geode's drawing: a whole stone that cracks while you read and opens when you write.
// The pose lives in geode.css: .open shows the crystals, .pop plays the break, .full adds the shine, --k sizes the crystals.
type Point = readonly [number, number];
type Shades = readonly [string, string, string];
type Crystal = readonly [x: number, y: number, turn: number, width: number, height: number, shades: Shades, order: number];

const EDGE = "#5f3d33";
const INK = "#073f42";
const ICE: Shades = ["#ffffff", "#b5f3ec", "#5fd6cf"];
const TEAL: Shades = ["#c9f7f2", "#5fd6cf", "#1fa5a6"];
const DEEP: Shades = ["#8fe6e0", "#2fb9b8", "#0d8488"];
const WARM: Shades = ["#ffe9a6", "#ffbe3d", "#ee8d12"];

const BACK: Crystal[] = [
  [38, 70, -13, 17, 52, DEEP, 1],
  [62, 70, 13, 17, 54, TEAL, 2],
];
const FRONT: Crystal[] = [
  [29, 70, -26, 19, 44, TEAL, 3],
  [71, 70, 26, 19, 44, WARM, 4],
  [50, 72, 0, 25, 66, ICE, 0],
];

const STONE = "M10 56L13 35L29 16L51 9L74 15L87 33L90 56L85 76L70 90L48 95L27 89L14 75Z";
const BOWL = "M10 56L24 65L36 57L50 66L64 57L76 65L90 56L85 76L70 90L48 95L27 89L14 75Z";
const LID = "M10 56L13 35L29 16L51 9L74 15L87 33L90 56L76 65L64 57L50 66L36 57L24 65Z";
/** The three pieces the lid breaks into. */
const SHARDS = [
  "M-20-20H38L38 13L33 32L41 44L36 57V120H-20Z",
  "M38-20H64V12L68 30L58 43L64 57V120H36V57L41 44L33 32L38 13Z",
  "M120-20H64V12L68 30L58 43L64 57V120H120Z",
];
const LID_FACES = `<path d="M13 35L29 16L51 9L45 28L26 40Z" fill="#f0c49a"/><path d="M51 9L74 15L64 31L45 28Z" fill="#e2b088"/><path d="M74 15L87 33L90 56L76 65L72 46L64 31Z" fill="#9c6248"/><path d="M13 35L26 40L24 65L10 56Z" fill="#cf9a72"/>`;
const BOWL_FACES = `<path d="M10 56L24 65L30 78L14 75Z" fill="#dba87f"/><path d="M14 75L30 78L48 95L27 89Z" fill="#b98060"/><path d="M90 56L85 76L70 90L66 76L76 65Z" fill="#8f5842"/><path d="M48 95L30 78L66 76L70 90Z" fill="#a56a4e"/>`;
const CRACK = `<path class="crack" transform="translate(1.1 .7)" fill="#ffdcb4" opacity=".55"/><path class="crack" fill="#3a221c"/>`;

/** The crack runs down from the top and branches: points, width where it starts, and the progress at which it starts. */
const BRANCHES: readonly { points: readonly Point[]; width: number; from: number }[] = [
  { points: [[50, 8], [47, 18], [52, 25], [45, 35], [49, 43], [43, 54], [46, 62]], width: 4.6, from: 0 },
  { points: [[52, 25], [60, 31], [62, 40], [70, 47], [72, 56]], width: 3.2, from: 0.3 },
  { points: [[45, 35], [36, 39], [33, 47], [25, 52]], width: 2.9, from: 0.45 },
  { points: [[49, 43], [55, 48], [54, 56]], width: 2.2, from: 0.65 },
  { points: [[62, 40], [58, 45]], width: 1.6, from: 0.7 },
  { points: [[36, 39], [30, 36]], width: 1.6, from: 0.75 },
];

/** Path of the crack for a progress from 0 (whole stone) to 1. Each branch tapers to a point. */
export function crackPath(progress: number): string {
  let path = "";
  for (const { points, width, from } of BRANCHES) {
    const grown = Math.min(1, Math.max(0, (progress - from) / (1 - from)));
    if (grown === 0) continue;
    const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
    let left = grown * lengths.reduce((sum, l) => sum + l, 0);
    const line: Point[] = [points[0]!];
    for (let i = 0; i < lengths.length && left > 0; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const part = Math.min(1, left / lengths[i]!);
      line.push([a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]);
      left -= lengths[i]!;
    }
    const last = line.length - 1;
    const sides: [string[], string[]] = [[], []];
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)]!;
      const b = line[Math.min(last, i + 1)]!;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const half = i === last ? 0 : (width * (0.45 + 0.55 * grown) * (1 - i / last)) / 2 + 0.25;
      const [dx, dy] = [(-(b[1] - a[1]) / length) * half, ((b[0] - a[0]) / length) * half];
      sides[0].push(`${(p[0] + dx).toFixed(2)} ${(p[1] + dy).toFixed(2)}`);
      sides[1].unshift(`${(p[0] - dx).toFixed(2)} ${(p[1] - dy).toFixed(2)}`);
    });
    path += `M${[...sides[0], ...sides[1]].join("L")}Z`;
  }
  return path;
}

function crystal([x, y, turn, width, height, [light, mid, dark], order]: Crystal): string {
  const k = width / 2;
  const s = -height * 0.68;
  const p = width * 0.16;
  const q = p * 1.5;
  const m = s + height * 0.1;
  const face = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${turn})"><g class="crystal" style="--i:${order}">${
    face(`M${-k} 0V${s}L${-p} ${m}V0Z`, light) +
    face(`M${-p} 0V${m}H${q}V0Z`, mid) +
    face(`M${q} 0V${m}L${k} ${s}V0Z`, dark) +
    face(`M${-k} ${s}L0 ${-height}L${-p} ${m}Z`, mid) +
    face(`M${-p} ${m}L0 ${-height}L${q} ${m}Z`, light) +
    face(`M${q} ${m}L0 ${-height}L${k} ${s}Z`, mid)
  }<path d="M${-k} 0V${s}L0 ${-height}L${k} ${s}V0Z" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/></g></g>`;
}

function star(x: number, y: number, r: number): string {
  const c = r * 0.2;
  return `<path d="M${x} ${y - r}Q${x + c} ${y - c} ${x + r} ${y}Q${x + c} ${y + c} ${x} ${y + r}Q${x - c} ${y + c} ${x - r} ${y}Q${x - c} ${y - c} ${x} ${y - r}Z"/>`;
}

let count = 0;

/** SVG markup for one geode; everything in it is generated here. `simple` has fewer crystals, for icon sizes. */
export function drawGeode(simple: boolean): string {
  const id = `geode${count++}`;
  const rock = `fill="url(#${id}-rock)"`;
  const outline = `fill="none" stroke="${EDGE}" stroke-width="4.4" stroke-linejoin="round"`;
  return `<svg class="geode" viewBox="0 0 100 100" aria-hidden="true"><defs>
<linearGradient id="${id}-rock" gradientUnits="userSpaceOnUse" x1="28" y1="10" x2="66" y2="95"><stop stop-color="#dba87f"/><stop offset="1" stop-color="#b47a5b"/></linearGradient>
<radialGradient id="${id}-halo"><stop stop-color="#5fe6dc" stop-opacity=".85"/><stop offset="1" stop-color="#8ff5ea" stop-opacity="0"/></radialGradient>
${SHARDS.map((d, i) => `<clipPath id="${id}-shard${i}"><path d="${d}"/></clipPath>`).join("")}</defs>
<g class="body"><circle class="halo" cx="50" cy="40" r="56" fill="url(#${id}-halo)"/><g class="stone">
${(simple ? FRONT : [...BACK, ...FRONT]).map(crystal).join("")}
<path d="${BOWL}" ${rock}/>${BOWL_FACES}<path class="rim" d="${BOWL}" ${outline}/>
${SHARDS.map((_, i) => `<g class="shard shard${i}"><g clip-path="url(#${id}-shard${i})"><path d="${LID}" ${rock}/>${LID_FACES}${CRACK}<path d="${LID}" ${outline}/></g></g>`).join("")}
<g class="closed"><path d="${STONE}" ${rock}/>${LID_FACES}${BOWL_FACES}${CRACK}<path d="${STONE}" ${outline}/></g></g>
<g class="stars" fill="#ffc64a">${star(12, 22, 7)}${star(89, 16, 8)}${star(95, 46, 5)}</g></g></svg>`;
}
