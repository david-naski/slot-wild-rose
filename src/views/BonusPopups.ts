/**
 * The two free-spins popups ("Wild Rose - Pop Up Messages.psd"), screen-centred
 * overlays owned by the game scene:
 *
 *   FreeSpinsIntroView  the wanted poster "CONGRATULATIONS · YOU WON 10 Free Spins"
 *                       (the bank robbers at the safe), with the rule line under it.
 *   TotalWinView        the outlaw riding off with the loot, "YOU WON" and the
 *                       free spins win counting up in gold where the PSD put its
 *                       "10.000" placeholder.
 *
 * `show()` resolves once the popup is in (TotalWin: once the count has
 * finished); `hide()` resolves once it is gone; `hideNow()` is the idempotent
 * teardown a state calls from `exit()`.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { FONTS, glowTexture, goldStyle, partOffset, theme, themeEntry } from "../resources/assets";
import { fmtPlain } from "../util/format";
import type { Layout } from "../util/Layout";
import { coinFrames } from "./WinPresenter";

const TAP_STYLE: Partial<PIXI.TextStyleOptions> = {
  fontSize: 38,
  align: "center",
  fontFamily: FONTS.text,
  fill: 0xffffff,
  stroke: { color: 0x000000, width: 5, join: "round" },
};

function darkLayer(): PIXI.Graphics {
  const g = new PIXI.Graphics().rect(-3000, -3000, 6000, 6000).fill(0x000000);
  g.alpha = 0.72;
  return g;
}

/** Poster height in overlay units. */
const POSTER_H = 760;

export class FreeSpinsIntroView extends PIXI.Container {
  private readonly box = new PIXI.Container();
  private readonly poster = new PIXI.Sprite(theme("FS_POPUP"));
  private readonly body: PIXI.Text;
  private readonly tap: PIXI.Text;
  private tween: gsap.core.Tween | null = null;
  private spin: gsap.core.Tween | null = null;

  constructor() {
    super();
    this.poster.anchor.set(0.5);
    this.poster.scale.set(POSTER_H / this.poster.texture.height);
    this.body = new PIXI.Text({
      text: "",
      style: { fontFamily: FONTS.text, fontSize: 34, fill: 0xffe9b0, align: "center", wordWrap: true, wordWrapWidth: 820, lineHeight: 42, stroke: { color: 0x000000, width: 5, join: "round" } },
    });
    this.body.anchor.set(0.5, 0);
    this.body.y = POSTER_H / 2 + 14;
    this.tap = new PIXI.Text({ text: "Tap Anywhere to Continue", style: TAP_STYLE });
    this.tap.anchor.set(0.5);
    this.tap.y = POSTER_H / 2 + 150;
    this.box.addChild(this.poster, this.body, this.tap);
    this.addChild(darkLayer(), this.box);
    this.visible = false;
  }

  layout(l: Layout): void {
    this.box.scale.set(l.portrait ? 1.15 : 0.92);
    this.box.y = l.portrait ? -120 : -70;
  }

  show(body: string): Promise<void> {
    this.hideNow();
    this.body.text = body;
    this.visible = true;
    this.alpha = 0;
    const s = this.poster.scale.x;
    gsap.fromTo(this.poster.scale, { x: s * 0.3, y: s * 0.3 }, { x: s, y: s, duration: 0.6, ease: "back.out(1.8)" });
    gsap.fromTo(this.poster, { angle: -10 }, { angle: 0, duration: 0.7, ease: "elastic.out(1, 0.5)" });
    gsap.fromTo(this.tap, { alpha: 0.4 }, { alpha: 1, duration: 0.7, yoyo: true, repeat: -1 });
    return new Promise((resolve) => {
      this.tween = gsap.to(this, { alpha: 1, duration: 0.35, onComplete: resolve });
    });
  }

  hide(): Promise<void> {
    if (!this.visible) return Promise.resolve();
    this.tween?.kill();
    return new Promise((resolve) => {
      this.tween = gsap.to(this, {
        alpha: 0,
        duration: 0.3,
        onComplete: () => {
          this.hideNow();
          resolve();
        },
      });
    });
  }

  hideNow(): void {
    this.tween?.kill();
    this.tween = null;
    this.spin?.kill();
    this.spin = null;
    gsap.killTweensOf(this.tap);
    this.visible = false;
  }
}

const COUNT_S = 2.5;
/** Total-win art width in overlay units. */
const TOTAL_W = 980;

export class TotalWinView extends PIXI.Container {
  private readonly dark = darkLayer();
  private readonly box = new PIXI.Container();
  private readonly art: PIXI.Sprite;
  private readonly amountGlow: PIXI.Sprite;
  private readonly amount: PIXI.Text;
  private readonly coins = new PIXI.Container();
  private readonly tap: PIXI.Text;
  private count: gsap.core.Tween | null = null;
  private timer: gsap.core.Tween | null = null;
  private spin: gsap.core.Tween | null = null;
  private readonly amountW: number;

  constructor() {
    super();
    this.art = new PIXI.Sprite(theme("TOTAL_WIN"));
    const k = TOTAL_W / this.art.texture.width;
    this.art.scale.set(k);
    this.art.position.set(-TOTAL_W / 2, -(this.art.texture.height * k) / 2);
    // the amount sits where the PSD's "10.000" placeholder was
    const o = partOffset("TOTAL_WIN", "TOTAL_WIN_NUMBER");
    const num = themeEntry("TOTAL_WIN_NUMBER");
    const cx = this.art.x + (o.x + (num?.w ?? 0) / 2) * k;
    const cy = this.art.y + (o.y + (num?.h ?? 0) / 2) * k;
    this.amountW = (num?.w ?? 700) * k * 1.1;
    this.amountGlow = new PIXI.Sprite(glowTexture());
    this.amountGlow.anchor.set(0.5);
    this.amountGlow.blendMode = "add";
    this.amountGlow.tint = 0xffa020;
    this.amountGlow.width = this.amountW * 1.3;
    this.amountGlow.height = 220;
    this.amountGlow.position.set(cx, cy);
    this.amountGlow.alpha = 0.6;
    this.amount = new PIXI.Text({ text: "0.00", style: goldStyle(130) });
    this.amount.anchor.set(0.5);
    this.amount.position.set(cx, cy);
    this.tap = new PIXI.Text({ text: "Tap Anywhere to Continue", style: TAP_STYLE });
    this.tap.anchor.set(0.5);
    this.tap.y = this.art.y + this.art.texture.height * k + 50;
    this.box.addChild(this.coins, this.art, this.amountGlow, this.amount, this.tap);
    this.addChild(this.dark, this.box);
    this.visible = false;
  }

  layout(l: Layout): void {
    this.box.scale.set(l.portrait ? 1.0 : 0.8);
    this.box.y = l.portrait ? -140 : -50;
  }

  private setAmount(v: number): void {
    this.amount.text = fmtPlain(v);
    this.amount.scale.set(Math.min(1, this.amountW / Math.max(1, this.amount.width / this.amount.scale.x)));
  }

  /** Plays in and counts up to `total`. Resolves when the count has finished. */
  show(total: number): Promise<void> {
    this.hideNow();
    this.visible = true;
    this.alpha = 1;
    this.tap.visible = false;
    this.setAmount(0);
    gsap.fromTo(this.box, { alpha: 0 }, { alpha: 1, duration: 0.3 });
    gsap.fromTo(this.art, { angle: -6 }, { angle: 0, duration: 0.8, ease: "elastic.out(1, 0.5)" });
    this.rainCoins();
    return new Promise((resolve) => {
      const obj = { v: 0 };
      this.count = gsap.to(obj, {
        v: total,
        duration: COUNT_S,
        delay: 0.5,
        ease: "power1.out",
        onUpdate: () => this.setAmount(obj.v),
        onComplete: () => {
          this.setAmount(total);
          const s = this.amount.scale.x;
          gsap.fromTo(this.amount.scale, { x: s * 1.3, y: s * 1.3 }, { x: s, y: s, duration: 0.4, ease: "back.out(2)" });
          this.tap.visible = true;
          resolve();
        },
      });
    });
  }

  /** A shower of spinning rose coins behind the poster. */
  private rainCoins(): void {
    const frames = coinFrames();
    for (let i = 0; i < 26; i++) {
      const c = new PIXI.AnimatedSprite(frames);
      c.anchor.set(0.5);
      c.scale.set((40 + Math.random() * 40) / 160);
      c.animationSpeed = 0.3 + Math.random() * 0.3;
      c.gotoAndPlay(Math.floor(Math.random() * 12));
      c.position.set((Math.random() - 0.5) * 1300, -800 - Math.random() * 600);
      this.coins.addChild(c);
      gsap.to(c, { y: 900, duration: 2.5 + Math.random() * 2, delay: Math.random() * 1.5, ease: "power1.in", repeat: -1 });
    }
  }

  /** Jump the count to its end (a tap during the count). */
  skip(): void {
    this.count?.progress(1);
  }

  hide(): Promise<void> {
    if (!this.visible) return Promise.resolve();
    this.tap.visible = false;
    return new Promise((resolve) => {
      this.timer = gsap.to(this, {
        alpha: 0,
        duration: 0.4,
        onComplete: () => {
          this.hideNow();
          resolve();
        },
      });
    });
  }

  hideNow(): void {
    this.count?.kill();
    this.count = null;
    this.timer?.kill();
    this.timer = null;
    this.spin?.kill();
    this.spin = null;
    for (const c of [...this.coins.children]) {
      gsap.killTweensOf(c);
      c.destroy();
    }
    this.visible = false;
  }
}
