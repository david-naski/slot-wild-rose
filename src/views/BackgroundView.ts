/**
 * BackgroundView — the two full-screen backdrops, cover-fitted, with a
 * cross-fade: base game the saloon (candle flames flicker), free spins the
 * burning First National Bank (its fire flickers). Portrait has its own tall
 * paintings. The flicker is the PSD's own flames/fire layer laid over the
 * painting again at its PSD position, pulsing in code; a slow drift of warm
 * dust motes floats over both.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { glowTexture, partOffset, theme } from "../resources/assets";
import type { Layout } from "../util/Layout";

const PARTICLES = 22;

class Backdrop extends PIXI.Container {
  private readonly base = new PIXI.Sprite();
  private readonly overlay = new PIXI.Sprite();
  private flicker: gsap.core.Tween | null = null;
  private current = "";

  constructor(private readonly landscape: string, private readonly portrait: string, private readonly suffix: string) {
    super();
    this.overlay.blendMode = "add";
    this.addChild(this.base, this.overlay);
  }

  /** Cover-fit for `l`, swapping the painting when the orientation flips. */
  fit(l: Layout): void {
    // the tall painting only for tall screens (a 4:3 window uses the portrait layout but is wide)
    const name = l.halfHeight > l.halfWidth ? this.portrait : this.landscape;
    if (name !== this.current) {
      this.current = name;
      this.base.texture = theme(name);
      this.overlay.texture = theme(name + this.suffix);
      const o = partOffset(name, name + this.suffix);
      this.base.position.set(-this.base.texture.width / 2, -this.base.texture.height / 2);
      this.overlay.position.set(this.base.x + o.x, this.base.y + o.y);
      this.flicker?.kill();
      this.overlay.alpha = 0.15;
      this.flicker = gsap.to(this.overlay, {
        alpha: () => 0.1 + Math.random() * 0.4,
        duration: () => 0.07 + Math.random() * 0.18,
        ease: "sine.inOut",
        repeat: -1,
        repeatRefresh: true,
      });
    }
    const t = this.base.texture;
    this.scale.set(Math.max((l.halfWidth * 2) / t.width, (l.halfHeight * 2) / t.height));
  }

  dispose(): void {
    this.flicker?.kill();
  }
}

export default class BackgroundView extends PIXI.Container {
  private readonly main = new Backdrop("BG_MAIN", "BG_MAIN_P", "_FLAMES");
  private readonly bonus = new Backdrop("BG_BONUS", "BG_BONUS_P", "_FIRE");
  private readonly motes = new PIXI.Container();
  private fade: gsap.core.Tween | null = null;
  private half = { w: 960, h: 540 };

  constructor() {
    super();
    this.bonus.alpha = 0;
    this.bonus.visible = false;
    this.addChild(this.main, this.bonus, this.motes);
    for (let i = 0; i < PARTICLES; i++) this.spawn(true);
  }

  /** One drifting dust mote: rises slowly, sways, fades, and respawns. */
  private spawn(anywhere = false): void {
    const m = new PIXI.Sprite(glowTexture());
    m.anchor.set(0.5);
    m.blendMode = "add";
    m.tint = Math.random() < 0.6 ? 0xffc27a : 0xff8a3a;
    const size = 5 + Math.random() * 11;
    m.scale.set(size / 128);
    m.alpha = 0;
    m.x = (Math.random() * 2 - 1) * this.half.w;
    m.y = anywhere ? (Math.random() * 2 - 1) * this.half.h : this.half.h + 20;
    this.motes.addChild(m);
    const life = 9 + Math.random() * 8;
    gsap.to(m, { alpha: 0.35 + Math.random() * 0.35, duration: 1.5 });
    gsap.to(m, { y: m.y - this.half.h * (0.8 + Math.random()), duration: life, ease: "none" });
    gsap.to(m, { x: m.x + (Math.random() - 0.5) * 160, duration: life / 3, yoyo: true, repeat: 3, ease: "sine.inOut" });
    gsap.to(m, {
      alpha: 0,
      duration: 1.5,
      delay: life - 1.5,
      onComplete: () => {
        gsap.killTweensOf(m);
        m.destroy();
        this.spawn();
      },
    });
  }

  /** Cross-fade to the free spins backdrop (or back). */
  setBonus(on: boolean): void {
    this.fade?.kill();
    this.bonus.visible = true;
    this.fade = gsap.to(this.bonus, {
      alpha: on ? 1 : 0,
      duration: 0.8,
      onComplete: () => {
        this.bonus.visible = on;
      },
    });
  }

  layout(l: Layout): void {
    this.half = { w: l.halfWidth, h: l.halfHeight };
    this.main.fit(l);
    this.bonus.fit(l);
  }
}
