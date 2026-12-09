/**
 * WinPresenter — the round-win celebration overlay, tiered by `odd` (win / bet):
 *
 *   < 1x    static amount
 *   < 10x   count-up
 *   < 30x   BIG WIN    banner (Wild Rose draws)
 *   < 60x   SUPER WIN  banner (the stand-off)
 *   else    MEGA WIN   banner (the blown safe)
 *
 * The banners are the "Wild Rose - Win Messages.psd" groups, brought to life
 * in code: a zoom-in with overshoot, a slow breathing pulse and
 * a fountain of spinning rose coins (the 12-frame "Coin Sequence") behind
 * them while the amount counts up in gold.
 *
 * `show()` resolves when the celebration is over; `skip()` (stop button or a
 * screen tap) jumps the count to the final amount, which then holds for a
 * beat before hiding so a skipped win is still readable.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { goldStyle, theme } from "../resources/assets";
import { audio, type SoundHandle } from "../resources/AudioManager";
import { SFX } from "../resources/sounds";
import { fmtPlain } from "../util/format";
import type { Layout } from "../util/Layout";
import { wait } from "../util/timing";

const HOLD_S = 1.4;
const HOLD_SMALL_S = 0.7;
const COUNT_S = { counter: 1.6, big: 4, mega: 6, epic: 9 };

export type WinTier = "static" | "counter" | "big" | "mega" | "epic";

export function winTierFor(odd: number): WinTier {
  if (odd < 1) return "static";
  if (odd < 10) return "counter";
  if (odd < 30) return "big";
  if (odd < 60) return "mega";
  return "epic";
}

const BANNERS: Record<"big" | "mega" | "epic", { art: string; sfx: string; end: string }> = {
  big: { art: "WIN_BIG", sfx: SFX.winBig, end: SFX.winBigEnd },
  mega: { art: "WIN_SUPER", sfx: SFX.winSuper, end: SFX.winSuperEnd },
  epic: { art: "WIN_MEGA", sfx: SFX.winMega, end: SFX.winMegaEnd },
};

/** Banner width in overlay units. */
const BANNER_W = 760;

/** The 12 frames of the spinning rose coin. */
export function coinFrames(): PIXI.Texture[] {
  return Array.from({ length: 12 }, (_, i) => theme(`COIN_${String(i + 1).padStart(2, "0")}`));
}

/** Rotating light rays behind a banner (code-drawn). */
export function buildRays(color = 0xffd27a): PIXI.Graphics {
  const g = new PIXI.Graphics();
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = a0 + Math.PI / n / 1.4;
    g.moveTo(0, 0).lineTo(Math.cos(a0) * 900, Math.sin(a0) * 900).lineTo(Math.cos(a1) * 900, Math.sin(a1) * 900).closePath();
  }
  g.fill({ color, alpha: 0.18 });
  return g;
}

export default class WinPresenter extends PIXI.Container {
  private readonly dark: PIXI.Graphics;
  private readonly stage = new PIXI.Container();
  private readonly banner = new PIXI.Sprite();
  private readonly coins = new PIXI.Container();
  private readonly bannerAmount: PIXI.Text;
  private readonly plainAmount: PIXI.Text;

  private prize = 0;
  private skipped = false;
  private showing = false;
  private active: PIXI.Text;
  private countTween: gsap.core.Tween | null = null;
  private handles: SoundHandle[] = [];
  private loops: gsap.core.Animation[] = [];
  /** The fountain coins' flights (they tween a plain object, so killTweensOf(coin) would miss them). */
  private readonly coinTweens = new Set<gsap.core.Tween>();
  private readonly frames = coinFrames();

  constructor() {
    super();
    this.dark = new PIXI.Graphics().rect(-3000, -3000, 6000, 6000).fill(0x000000);
    this.dark.alpha = 0.7;
    this.dark.visible = false;
    this.banner.anchor.set(0.5);
    this.bannerAmount = new PIXI.Text({ text: "0.00", style: goldStyle(110) });
    this.bannerAmount.anchor.set(0.5);
    this.bannerAmount.y = 380;
    this.stage.addChild(this.coins, this.banner, this.bannerAmount);
    this.stage.visible = false;
    this.plainAmount = new PIXI.Text({ text: "0.00", style: goldStyle(80) });
    this.plainAmount.anchor.set(0.5);
    this.plainAmount.visible = false;
    this.active = this.plainAmount;
    this.addChild(this.dark, this.stage, this.plainAmount);
  }

  layout(l: Layout): void {
    this.stage.scale.set(l.portrait ? 1.1 : 0.9);
    this.stage.y = l.portrait ? -120 : -40;
    this.plainAmount.y = l.portrait ? -300 : 20;
    this.plainAmount.scale.set(l.portrait ? 1.3 : 1.1);
  }

  get isShowing(): boolean {
    return this.showing;
  }

  /** Present `prize` for a round whose win/bet ratio is `odd`. */
  async show(prize: number, odd: number): Promise<void> {
    const tier = winTierFor(odd);
    this.skipped = false;
    this.showing = true;
    this.prize = prize;
    audio.duckMusic();

    if (tier === "static" || tier === "counter") {
      this.active = this.plainAmount;
      this.plainAmount.visible = true;
      gsap.fromTo(this.plainAmount, { alpha: 0 }, { alpha: 1, duration: 0.2 });
      if (tier === "static") {
        this.handles.push(audio.play(SFX.winSmall));
        this.plainAmount.text = fmtPlain(prize);
      } else {
        this.handles.push(audio.play(SFX.winNormal));
        await this.countUp(COUNT_S.counter);
      }
      await this.hold(HOLD_SMALL_S);
      if (tier === "counter") audio.play(SFX.winNormalEnd);
      this.plainAmount.visible = false;
    } else {
      const b = BANNERS[tier];
      this.active = this.bannerAmount;
      this.banner.texture = theme(b.art);
      this.banner.scale.set(BANNER_W / this.banner.texture.width);
      this.dark.visible = true;
      this.stage.visible = true;
      this.startLoops(tier);
      const s = this.banner.scale.x;
      gsap.fromTo(this.banner.scale, { x: s * 0.2, y: s * 0.2 }, { x: s, y: s, duration: 0.6, ease: "back.out(2)" });
      gsap.fromTo(this.stage, { alpha: 0 }, { alpha: 1, duration: 0.25 });
      this.handles.push(audio.play(b.sfx), audio.play(SFX.coinLoop));
      await this.countUp(COUNT_S[tier]);
      await this.hold(HOLD_S);
      this.stopHandles();
      audio.play(b.end);
      await new Promise<void>((resolve) => gsap.to(this.stage, { alpha: 0, duration: 0.35, onComplete: resolve }));
      this.stopLoops();
      this.stage.visible = false;
      this.dark.visible = false;
    }

    this.stopHandles();
    audio.unduckMusic();
    this.showing = false;
  }

  private startLoops(tier: "big" | "mega" | "epic"): void {
    this.stopLoops();
    const s = BANNER_W / this.banner.texture.width;
    this.loops.push(gsap.to(this.banner.scale, { x: s * 1.04, y: s * 1.04, duration: 0.9, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.6 }));
    // Coin fountain: more coins for bigger tiers.
    const rate = tier === "big" ? 0.09 : tier === "mega" ? 0.06 : 0.04;
    this.loops.push(gsap.to({}, { duration: rate, repeat: -1, onRepeat: () => this.spawnCoin() }));
  }

  private spawnCoin(): void {
    const c = new PIXI.AnimatedSprite(this.frames);
    c.anchor.set(0.5);
    const size = 34 + Math.random() * 34;
    c.scale.set(size / 160);
    c.animationSpeed = 0.35 + Math.random() * 0.25;
    c.gotoAndPlay(Math.floor(Math.random() * 12));
    c.position.set((Math.random() - 0.5) * 200, 120);
    this.coins.addChild(c);
    const vx = (Math.random() - 0.5) * 1400;
    const vy = -900 - Math.random() * 700;
    const t = { k: 0 };
    const tween = gsap.to(t, {
      k: 1,
      duration: 1.8,
      ease: "none",
      onUpdate: () => {
        const tt = t.k * 1.8;
        c.x = vx * tt * 0.5;
        c.y = 120 + vy * tt + 900 * tt * tt;
      },
      onComplete: () => {
        this.coinTweens.delete(tween);
        c.destroy();
      },
    });
    this.coinTweens.add(tween);
  }

  private stopLoops(): void {
    for (const l of this.loops) l.kill();
    this.loops = [];
    for (const t of this.coinTweens) t.kill();
    this.coinTweens.clear();
    for (const c of [...this.coins.children]) c.destroy();
  }

  /** The final amount always holds for a beat — skipped or not. */
  private hold(seconds: number): Promise<void> {
    return wait(this.skipped ? seconds * 0.6 : seconds);
  }

  private countUp(seconds: number): Promise<void> {
    return new Promise((resolve) => {
      const obj = { v: 0 };
      const label = this.active;
      label.text = fmtPlain(0);
      this.countTween = gsap.to(obj, {
        v: this.prize,
        duration: seconds,
        ease: "power1.out",
        onUpdate: () => {
          label.text = fmtPlain(obj.v);
        },
        onComplete: () => {
          this.countTween = null;
          label.text = fmtPlain(this.prize);
          resolve();
        },
      });
      if (this.skipped) this.countTween.progress(1);
    });
  }

  private stopHandles(): void {
    for (const h of this.handles) h.stop();
    this.handles = [];
  }

  /** Stop button / screen tap: the count jumps to the final amount; `show()` then holds and hides. */
  skip(): void {
    if (!this.showing || this.skipped) return;
    this.skipped = true;
    this.countTween?.progress(1);
  }
}
