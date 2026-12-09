/**
 * IntroScene — the splash after loading: the logo, one card per feature
 * (the duel, the free spins, the extra wilds), the max win and "Tap Anywhere
 * to Continue". `whenContinued()`
 * resolves on the tap / key — the user gesture that unlocks audio.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { FONTS, theme } from "../resources/assets";
import { FREE_SPINS } from "../features/game";
import type { Layout } from "../util/Layout";
import LogoView from "../views/LogoView";
import type { Scene } from "./Scene";

export default class IntroScene implements Scene {
  readonly view = new PIXI.Container();
  private readonly background: PIXI.Sprite;
  private readonly logo = new LogoView(760);
  private readonly cards: PIXI.Container[] = [];
  private readonly maxWin: PIXI.Text;
  private readonly tap: PIXI.Text;
  private continued: (() => void) | null = null;
  private readonly tweens: gsap.core.Tween[] = [];
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code === "Space" || e.code === "Enter") this.finish();
  };

  constructor(maxWin: number) {
    this.background = new PIXI.Sprite(theme("BG_MAIN"));
    this.background.anchor.set(0.5);
    const dim = new PIXI.Graphics().rect(-3000, -3000, 6000, 6000).fill({ color: 0x000000, alpha: 0.4 });

    const text = (value: string, size: number, fill: number, width = 380): PIXI.Text => {
      const t = new PIXI.Text({
        text: value,
        style: {
          fontSize: size,
          align: "center",
          wordWrap: true,
          wordWrapWidth: width,
          fontFamily: FONTS.text,
          fill,
          stroke: { color: 0x2a0805, width: 5, join: "round" },
        },
      });
      t.anchor.set(0.5, 0);
      return t;
    };

    const FEATURES = [
      { art: "EXP_RED", h: 380, title: "THE DUEL", tint: 0xff6a4a, blurb: "A VS lands and the duel takes the whole reel with a multiplier up to x100." },
      { art: "FS_POPUP", h: 380, title: `${FREE_SPINS} FREE SPINS`, tint: 0xffd24a, blurb: "3 banks start the free spins. Every duel stays to the end, and a bigger multiplier lifts them all." },
      { art: "W", h: 300, title: "WANTED WILDS", tint: 0xffe9b0, blurb: "A duel that wins nothing calls in up to 5 extra Wanted wilds." },
    ];
    FEATURES.forEach((meta, i) => {
      const card = new PIXI.Container();
      const art = new PIXI.Sprite(theme(meta.art));
      art.anchor.set(0.5, 1);
      art.scale.set(meta.h / art.texture.height);
      const title = text(meta.title, 42, meta.tint);
      title.y = 14;
      const blurb = text(meta.blurb, 26, 0xffffff, 400);
      blurb.y = 62;
      card.addChild(art, title, blurb);
      this.tweens.push(gsap.to(art, { y: -8, duration: 1.6, yoyo: true, repeat: -1, ease: "sine.inOut", delay: i * 0.4 }));
      this.cards.push(card);
    });

    this.maxWin = text(`Win up to ${maxWin.toLocaleString("en-US")}x your bet!`, 58, 0xfad035, 1400);
    this.maxWin.anchor.set(0.5);
    this.tap = text("Tap Anywhere to Continue", 38, 0xffffff, 1400);
    this.tap.anchor.set(0.5);
    this.tweens.push(gsap.to(this.tap, { alpha: 0.4, duration: 0.8, yoyo: true, repeat: -1 }));

    this.view.addChild(this.background, dim, this.logo, ...this.cards, this.maxWin, this.tap);
    this.view.eventMode = "static";
    this.view.hitArea = new PIXI.Rectangle(-4096, -4096, 8192, 8192);
    this.view.on("pointertap", () => this.finish());
    window.addEventListener("keydown", this.onKey);
  }

  whenContinued(): Promise<void> {
    return new Promise((resolve) => {
      this.continued = resolve;
    });
  }

  private finish(): void {
    const resolve = this.continued;
    this.continued = null;
    resolve?.();
  }

  layout(l: Layout): void {
    const t = this.background.texture;
    this.background.scale.set(Math.max((l.halfWidth * 2) / t.width, (l.halfHeight * 2) / t.height));
    if (l.portrait) {
      this.logo.position.set(0, -770);
      this.logo.scale.set(1.1);
      this.cards.forEach((card, i) => {
        card.scale.set(0.8);
        card.position.set((i - 1) * 340, -40);
      });
      this.maxWin.position.set(0, 560);
      this.tap.position.set(0, 720);
    } else {
      this.logo.position.set(0, -415);
      this.logo.scale.set(0.85);
      this.cards.forEach((card, i) => {
        card.scale.set(1);
        card.position.set((i - 1) * 470, 120);
      });
      this.maxWin.position.set(0, 350);
      this.tap.position.set(0, 445);
    }
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKey);
    this.continued = null;
    for (const t of this.tweens) t.kill();
    this.logo.dispose();
  }
}
