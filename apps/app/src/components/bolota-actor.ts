import { POSE, SHINE, curlUp, type BolotaPose, type Eyes, type Mouth } from "./bolota-rig";

export type BolotaScene = "wake" | "sleep" | "cheer";
/** A loop that lasts while the mascot stays in its pose. */
export type BolotaLoop = "scribble" | "bubbly";
type Step = readonly [ms: number, run: () => void];
interface Home {
  pose: BolotaPose;
  shine: number;
  loop?: BolotaLoop | undefined;
}

const FX = ["rolling", "jump", "yawn", "startle", "tickle", "dizzy", "shake", "crouch", "leap", "bubbly", "scribble"] as const;
type Fx = (typeof FX)[number];
const CONFETTI = ["#3cc9c9", "#ffb020", "#0fa3a3", "#ff8f78"];
const isBall = (pose: BolotaPose): boolean => POSE[pose][0] === "ball";
const isCalm = (): boolean => typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Plays scenes on one drawing. `home` is the pose the app asked for: every scene and every touch ends there,
 * and a new home that arrives during a scene waits for the scene to finish.
 */
export class BolotaActor {
  private timers: ReturnType<typeof setTimeout>[] = [];
  private uncurl: (() => void) | null = null;
  private busy = false;
  private dizzy = false;
  private taps = 0;
  private lastTap = 0;

  constructor(
    private readonly svg: SVGSVGElement,
    private home: Home,
  ) {
    this.set(home.pose, home.shine);
    this.rest();
  }

  private get pose(): BolotaPose {
    return this.svg.dataset.s as BolotaPose;
  }

  /** Asks for a new resting pose. */
  go(home: Home): void {
    this.home = home;
    if (!this.busy) this.rest();
  }

  /** Cancels everything that is scheduled. */
  stop(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.uncurl?.();
    this.uncurl = null;
    this.busy = this.dizzy = false;
    this.svg.classList.remove(...FX);
  }

  play(scene: BolotaScene): void {
    this[scene]();
  }

  touch(part: "head" | "shell"): void {
    const now = performance.now();
    this.taps = now - this.lastTap < 700 ? this.taps + 1 : 1;
    this.lastTap = now;
    if (this.dizzy) return;
    if (this.taps >= 5) {
      this.taps = 0;
      this.run([
        [
          0,
          () => {
            this.dizzy = true;
            this.set("open", this.home.shine);
            this.face("dizzy", "o");
            this.fx("dizzy");
          },
        ],
        [
          2600,
          () => {
            this.fx("dizzy", false);
            this.fx("shake");
            this.face("shut", "sad");
          },
        ],
        [3200, () => this.finish()],
      ]);
    } else if (isBall(this.pose) || this.pose === "lying") {
      this.run([
        [
          0,
          () => {
            this.set("open");
            this.face("wide", "o");
            this.fx("startle");
          },
        ],
        [650, () => this.fx("startle", false)],
        [1100, () => this.face("joy", "smile")],
        [2000, () => this.finish()],
      ]);
    } else if (part === "shell") {
      this.run([
        [
          0,
          () => {
            this.fx("tickle");
            this.face("joy", "open");
          },
        ],
        [1100, () => this.finish()],
      ]);
    } else {
      this.run([
        [
          0,
          () => {
            this.fx("jump");
            this.face("joy", "smile");
          },
        ],
        [1500, () => this.finish()],
      ]);
    }
  }

  // Scenes follow anticipation, action, recovery.
  private cheer(): void {
    this.run([
      [
        0,
        () => {
          this.set("open", 0.8);
          this.face("wide", "o");
          this.fx("crouch");
        },
      ],
      [
        340,
        () => {
          this.fx("crouch", false);
          this.set("shining");
          this.fx("leap");
        },
      ],
      [640, () => this.burst()],
      [
        1420,
        () => {
          this.fx("leap", false);
          if (this.home.pose === "shining") this.finish();
        },
      ],
      [
        3000,
        () => {
          this.set(this.home.pose, this.home.shine);
          this.face("joy");
        },
      ],
      [3900, () => this.finish()],
    ]);
  }

  private wake(): void {
    this.run([
      [
        0,
        () => {
          this.set("curled");
          this.face("shut");
          this.fx("rolling");
        },
      ],
      [1300, () => this.fx("rolling", false)],
      [2000, () => this.face("open")],
      [2350, () => this.face("shut")],
      [2480, () => this.face("open")],
      [
        2900,
        () => {
          this.set("open", this.home.shine);
          this.fx("jump");
        },
      ],
      [3850, () => this.fx("jump", false)],
      [4000, () => this.set("hello", this.home.shine)],
      [6000, () => this.finish()],
    ]);
  }

  private sleep(): void {
    this.run([
      [0, () => this.set("open", 0.5)],
      [
        250,
        () => {
          this.fx("yawn");
          this.face("shut", "yawn");
        },
      ],
      [
        1500,
        () => {
          this.fx("yawn", false);
          this.set("lying");
          this.face("sly");
        },
      ],
      [2200, () => this.face("shut")],
      [2550, () => this.face("sly")],
      [3000, () => this.face("shut")],
      [3500, () => this.curl()],
    ]);
  }

  private run(steps: readonly Step[]): void {
    this.stop();
    if (isCalm()) return this.rest();
    this.busy = true;
    for (const [ms, step] of steps) {
      if (ms === 0) step();
      else this.timers.push(setTimeout(step, ms));
    }
  }

  private finish(): void {
    this.stop();
    this.rest();
  }

  /** Goes to the home pose; falling asleep from a standing pose lies down and curls up first. */
  private rest(): void {
    const { pose, shine, loop } = this.home;
    if (pose === "sleeping" && !isBall(this.pose) && !isCalm()) {
      this.run([
        [0, () => this.set("lying")],
        [750, () => this.curl()],
      ]);
      return;
    }
    this.set(pose, shine);
    this.svg.classList.toggle("scribble", loop === "scribble");
    this.svg.classList.toggle("bubbly", loop === "bubbly");
  }

  private curl(): void {
    this.uncurl = curlUp(this.svg, 1300, () => {
      this.uncurl = null;
      this.set("sleeping", this.home.pose === "sleeping" ? this.home.shine : undefined);
      this.finish();
    });
  }

  private set(pose: BolotaPose, shine: number = SHINE[pose]): void {
    const [p, e, m] = POSE[pose];
    Object.assign(this.svg.dataset, { s: pose, p, e, m });
    this.svg.style.setProperty("--k", String(shine));
  }

  private face(eyes: Eyes, mouth?: Mouth): void {
    this.svg.dataset.e = eyes;
    if (mouth) this.svg.dataset.m = mouth;
  }

  private fx(name: Fx, on = true): void {
    this.svg.classList.toggle(name, on);
  }

  private burst(): void {
    const layer = this.svg.querySelector(".fx");
    if (!layer) return;
    for (let i = 0; i < 22; i++) {
      const bit = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const angle = Math.PI * (1.04 + (0.92 * i) / 21);
      const reach = 130 + Math.random() * 90;
      const x = Math.cos(angle) * reach;
      const y = Math.sin(angle) * reach;
      bit.setAttribute("d", "M0-11L6 0L0 11L-6 0Z");
      bit.setAttribute("fill", CONFETTI[i % CONFETTI.length] ?? "#ffb020");
      layer.append(bit);
      bit.animate(
        [
          { transform: "translate(200px,150px) scale(.2)", opacity: 1 },
          { transform: `translate(${200 + x}px,${150 + y}px) scale(1.1) rotate(${i * 50}deg)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${200 + x * 1.15}px,${250 + y}px) scale(.5) rotate(${i * 90}deg)`, opacity: 0 },
        ],
        { duration: 1300 + Math.random() * 500, easing: "cubic-bezier(.15,.7,.4,1)" },
      ).onfinish = () => bit.remove();
    }
  }
}
