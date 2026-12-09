/**
 * ExpandedReelView — the duel that takes over a whole reel when an expanding
 * wild lands ("VS Extended" / "VS Extended Orange" in Wild Rose - Symbols.psd).
 *
 * Assembled from the PSD parts at their PSD positions (theme.json `src`):
 *   EXP_<V>        the painted strip (brush stroke + duel scene)
 *   EXP_<V>_GUN_L/R the crossed revolvers over its top
 *   EXP_<V>_VS     the riveted "VS" badge at its foot
 * V = RED in the base game, ORANGE for a reel held (sticky) in free spins.
 * The multiplier of the reel reads in gold on the strip.
 *
 * The shootout: when the duel opens, two multipliers hang over the duelists
 * (Rose at the left, the outlaw at the right); a shot rings, the loser's
 * number drops, the winner's slides down to the strip and becomes the reel's
 * multiplier. Which side wins and the loser's number are cosmetic; the winner's
 * number is the engine's.
 *
 * Coordinates: the reel column's top centre is (0, 0); the column is
 * `colH` tall. The strip is scaled to the column height (its brush splatter
 * overflows a little, like the art).
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { glowTexture, goldStyle, partOffset, theme } from "../resources/assets";
import { decoyMultiplier, multLabel } from "../features/game";

export type ExpandedVariant = "RED" | "ORANGE";

/** Strip height / column height. */
const OVERHANG = 1.06;
/** The whole duel art drawn a little smaller than the column fit (1 = exact fit). */
const ART_SCALE = 0.95;
/** The whole duel art's drop below its centred position, as a share of the reel height. */
const ART_DROP = 0.05;
/** The VS badge's extra drop below its PSD position, as a share of the reel height. */
const BADGE_DROP = 0.05;
/** Where the duelists' multipliers hang, as shares of the column width / height (Rose left, the outlaw right). */
const DUELIST = { left: { x: -0.24, y: 0.17 }, right: { x: 0.32, y: 0.27 } };
/** Where their guns flash, same units. */
const MUZZLE = { left: { x: -0.08, y: 0.5 }, right: { x: 0.24, y: 0.42 } };
/** The strip's multiplier line, as a share of the column height. */
const MULT_Y = 0.62;

export default class ExpandedReelView extends PIXI.Container {
  private readonly rig = new PIXI.Container();
  private readonly strip = new PIXI.Sprite();
  private readonly gunL = new PIXI.Sprite();
  private readonly gunR = new PIXI.Sprite();
  private readonly badge = new PIXI.Sprite();
  private readonly glow: PIXI.Sprite;
  private readonly flash: PIXI.Sprite;
  private readonly mult: PIXI.Text;
  /** The two duelists' multipliers, shown only during the shootout. */
  private readonly duelist: [PIXI.Text, PIXI.Text];
  private readonly muzzle: PIXI.Sprite;
  private readonly revealMask = new PIXI.Graphics();
  private variant: ExpandedVariant = "RED";
  private multiplier = 1;
  /** The multiplier text's resting scale (pulses always return to it). */
  private multScale = 1;
  private loops: gsap.core.Animation[] = [];
  private readonly colW: number;
  private readonly colH: number;

  constructor(colW: number, colH: number) {
    super();
    this.colW = colW;
    this.colH = colH;
    this.glow = new PIXI.Sprite(glowTexture());
    this.glow.anchor.set(0.5);
    this.glow.blendMode = "add";
    this.glow.tint = 0xff4a2a;
    this.glow.width = colW * 2.2;
    this.glow.height = colH * 1.2;
    this.glow.position.set(0, colH / 2);
    this.glow.alpha = 0;
    this.flash = new PIXI.Sprite(glowTexture());
    this.flash.anchor.set(0.5);
    this.flash.blendMode = "add";
    this.flash.alpha = 0;
    this.mult = new PIXI.Text({ text: "", style: goldStyle(56) });
    this.mult.anchor.set(0.5);
    this.mult.position.set(0, colH * MULT_Y);
    this.duelist = [new PIXI.Text({ text: "", style: goldStyle(50) }), new PIXI.Text({ text: "", style: goldStyle(50) })];
    for (const t of this.duelist) {
      t.anchor.set(0.5);
      t.alpha = 0;
    }
    this.muzzle = new PIXI.Sprite(glowTexture());
    this.muzzle.anchor.set(0.5);
    this.muzzle.blendMode = "add";
    this.muzzle.tint = 0xfff0b0;
    this.muzzle.alpha = 0;
    for (const s of [this.strip, this.gunL, this.gunR, this.badge]) s.anchor.set(0);
    this.rig.addChild(this.strip, this.gunL, this.gunR, this.badge);
    this.addChild(this.glow, this.rig, this.mult, this.muzzle, ...this.duelist, this.flash, this.revealMask);
    this.setVariant("RED");
    this.visible = false;
  }

  get currentMultiplier(): number {
    return this.multiplier;
  }

  get isShown(): boolean {
    return this.visible;
  }

  setVariant(v: ExpandedVariant): void {
    this.variant = v;
    const base = `EXP_${v}`;
    this.strip.texture = theme(base);
    this.gunL.texture = theme(`${base}_GUN_L`);
    this.gunR.texture = theme(`${base}_GUN_R`);
    this.badge.texture = theme(`${base}_VS`);
    const s = ((this.colH * OVERHANG) / this.strip.texture.height) * ART_SCALE;
    this.rig.scale.set(s);
    // the strip's centre on the column centre, then ART_DROP lower; the parts where the PSD put them
    const stripH = this.strip.texture.height * s;
    this.rig.position.set(-(this.strip.texture.width * s) / 2, (this.colH - stripH) / 2 + ART_DROP * this.colH);
    for (const [sprite, name] of [
      [this.gunL, `${base}_GUN_L`],
      [this.gunR, `${base}_GUN_R`],
      [this.badge, `${base}_VS`],
    ] as const) {
      const o = partOffset(base, name);
      sprite.position.set(o.x, o.y);
    }
    // the VS badge sits a little lower than in the PSD: BADGE_DROP of the reel height
    this.badge.y += (BADGE_DROP * this.colH) / s;
    this.glow.tint = v === "RED" ? 0xff3a2a : 0xff8a1a;
    this.flash.tint = v === "RED" ? 0xffb0a0 : 0xffd9a0;
  }

  get variantName(): ExpandedVariant {
    return this.variant;
  }

  /** Instantly show (a held reel at boot of a free spin, replay recovery). */
  showNow(multiplier: number, variant: ExpandedVariant): void {
    this.kill();
    this.setVariant(variant);
    this.visible = true;
    this.alpha = 1;
    this.rig.mask = null;
    this.revealMask.clear();
    this.setMultiplier(multiplier, false);
    this.startIdle();
  }

  /**
   * The duel opens out of the seed on `row`: the strip unrolls up and down from
   * that cell, the revolvers drop in crossed, the VS badge slams, a flash.
   */
  async reveal(row: number, multiplier: number, variant: ExpandedVariant, quick: boolean): Promise<void> {
    this.kill();
    this.setVariant(variant);
    this.visible = true;
    this.alpha = 1;
    this.multiplier = multiplier;
    this.mult.text = "";
    const d = quick ? 0.35 : 1;
    const cellH = this.colH / 5;
    const seedY = (row + 0.5) * cellH;
    // the strip unrolls from the seed cell
    const m = { top: seedY - cellH / 2, bottom: seedY + cellH / 2 };
    const drawMask = (): void => {
      this.revealMask.clear().rect(-this.colW * 1.5, m.top, this.colW * 3, m.bottom - m.top).fill(0xffffff);
    };
    drawMask();
    this.rig.mask = this.revealMask;
    const gunsFrom = -this.colH * 0.25;
    const gl = this.gunL.y;
    const gr = this.gunR.y;
    const by = this.badge.y;
    this.gunL.y = gl + gunsFrom / this.rig.scale.y;
    this.gunR.y = gr + gunsFrom / this.rig.scale.y;
    this.gunL.alpha = this.gunR.alpha = 0;
    this.badge.alpha = 0;

    const tl = gsap.timeline();
    tl.to(this.glow, { alpha: 0.9, duration: d * 0.2 }, 0)
      .to(m, { top: -this.colH * 0.3, bottom: this.colH * 1.3, duration: d * 0.55, ease: "power2.inOut", onUpdate: drawMask }, 0.05)
      .to([this.gunL, this.gunR], { alpha: 1, duration: d * 0.15 }, d * 0.35)
      .to(this.gunL, { y: gl, duration: d * 0.3, ease: "bounce.out" }, d * 0.35)
      .to(this.gunR, { y: gr, duration: d * 0.3, ease: "bounce.out" }, d * 0.4)
      .fromTo(this.badge, { alpha: 0, y: by + 120 }, { alpha: 1, y: by, duration: d * 0.3, ease: "back.out(2.5)" }, d * 0.5)
      .fromTo(this.flash, { alpha: 0.95, width: this.colW, height: this.colH * 0.3, y: seedY }, { alpha: 0, width: this.colW * 4, height: this.colH * 1.4, y: this.colH / 2, duration: d * 0.5, ease: "power2.out" }, 0)
      .to(this.glow, { alpha: 0.35, duration: d * 0.4 }, d * 0.6);
    await tl.then();
    this.rig.mask = null;
    this.revealMask.clear();
    await this.shootout(multiplier, d);
    this.setMultiplier(multiplier, !quick);
    this.startIdle();
  }

  /** A duelist's number at its post, sized to the column. */
  private placeDuelist(side: 0 | 1, m: number): PIXI.Text {
    const t = this.duelist[side];
    const at = side === 0 ? DUELIST.left : DUELIST.right;
    t.text = multLabel(m);
    t.tint = 0xffffff;
    t.angle = 0;
    t.alpha = 0;
    t.scale.set(1);
    t.scale.set(Math.min(1, (this.colW * 0.8) / Math.max(1, t.width)));
    t.position.set(this.colW * at.x, this.colH * at.y);
    return t;
  }

  /**
   * Two multipliers face off over the duelists; one shot, the loser's drops,
   * the winner's (`final`, the engine's) slides down onto the strip.
   */
  private async shootout(final: number, d: number): Promise<void> {
    const winSide: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
    const winner = this.placeDuelist(winSide, final);
    const loser = this.placeDuelist(winSide === 0 ? 1 : 0, decoyMultiplier(final));
    const shotAt = winSide === 0 ? MUZZLE.left : MUZZLE.right;
    this.muzzle.position.set(this.colW * shotAt.x, this.colH * shotAt.y);
    const ws = winner.scale.x;
    const tl = gsap.timeline();
    // both numbers pop in, one after the other
    this.duelist.forEach((t, i) => {
      const s = t.scale.x;
      const at = d * 0.15 * i;
      tl.to(t, { alpha: 1, duration: d * 0.12 }, at).fromTo(t.scale, { x: s * 2.2, y: s * 2.2 }, { x: s, y: s, duration: d * 0.35, ease: "back.out(2)" }, at);
    });
    // the stand-off: both tremble
    tl.to(this.duelist, { x: "+=3", duration: d * 0.05, yoyo: true, repeat: 7, ease: "none" }, d * 0.5);
    // the shot
    const bang = d * 1.0;
    tl.fromTo(this.muzzle, { alpha: 1, width: this.colW * 0.3, height: this.colW * 0.3 }, { alpha: 0, width: this.colW * 1.3, height: this.colW * 1.3, duration: d * 0.25, ease: "power2.out" }, bang)
      .fromTo(this.flash, { alpha: 0.7, width: this.colW * 1.6, height: this.colH * 1.1, y: this.colH / 2 }, { alpha: 0, duration: d * 0.35, ease: "power2.out" }, bang)
      // the loser's number is hit: reddens, spins and drops away
      .to(loser, { tint: 0xff5a3a, duration: d * 0.05 }, bang)
      .to(loser, { x: loser.x + (winSide === 0 ? 1 : -1) * this.colW * 0.3, y: loser.y + this.colH * 0.3, angle: (winSide === 0 ? 1 : -1) * 70, alpha: 0, duration: d * 0.5, ease: "power2.in" }, bang + d * 0.05)
      // the winner's number swells and comes down onto the strip
      .to(winner.scale, { x: ws * 1.4, y: ws * 1.4, duration: d * 0.2, ease: "back.out(2)" }, bang + d * 0.05)
      .to(winner, { x: 0, y: this.colH * MULT_Y, duration: d * 0.4, ease: "power2.inOut" }, bang + d * 0.3)
      .to(winner, { alpha: 0, duration: d * 0.08 }, bang + d * 0.7);
    await tl.then();
    for (const t of this.duelist) t.alpha = 0;
  }

  /** The reel's multiplier reads on the strip (a pop when it changes). */
  setMultiplier(m: number, animate = true): void {
    this.multiplier = m;
    this.mult.text = multLabel(m);
    gsap.killTweensOf(this.mult.scale);
    this.mult.scale.set(1);
    this.multScale = Math.min(1, (this.colW * 1.15) / Math.max(1, this.mult.width));
    this.mult.scale.set(this.multScale);
    if (animate) {
      const s = this.multScale;
      gsap.fromTo(this.mult.scale, { x: s * 2, y: s * 2 }, { x: s, y: s, duration: 0.45, ease: "back.out(2.2)" });
    }
  }

  /** Win highlight: the strip flares once. */
  pulse(quick = false): Promise<void> {
    const d = quick ? 0.3 : 0.9;
    gsap.killTweensOf(this.flash);
    gsap.killTweensOf(this.mult.scale);
    const s = this.multScale;
    return gsap
      .timeline()
      .fromTo(this.flash, { alpha: 0.6, width: this.colW * 1.6, height: this.colH * 1.1, y: this.colH / 2 }, { alpha: 0, duration: d, ease: "power2.out" }, 0)
      .fromTo(this.mult.scale, { x: s * 1.35, y: s * 1.35 }, { x: s, y: s, duration: d * 0.6, ease: "back.out(2)" }, 0)
      .then().then(() => undefined);
  }

  private startIdle(): void {
    this.stopIdle();
    this.loops.push(gsap.to(this.glow, { alpha: 0.6, duration: 1.2, yoyo: true, repeat: -1, ease: "sine.inOut" }));
    this.loops.push(gsap.to(this.badge.scale, { x: 1.05, y: 1.05, duration: 0.9, yoyo: true, repeat: -1, ease: "sine.inOut" }));
  }

  private stopIdle(): void {
    for (const l of this.loops) l.kill();
    this.loops = [];
    this.badge.scale.set(1);
  }

  private kill(): void {
    this.stopIdle();
    gsap.killTweensOf([this.glow, this.flash, this.gunL, this.gunR, this.badge, this.mult.scale, this.muzzle, ...this.duelist, ...this.duelist.map((t) => t.scale)]);
    this.mult.scale.set(this.multScale);
    this.muzzle.alpha = 0;
    for (const t of this.duelist) t.alpha = 0;
  }

  /** Gone (the next base spin, or the end of free spins). */
  hide(): void {
    this.kill();
    this.rig.mask = null;
    this.revealMask.clear();
    this.visible = false;
    this.glow.alpha = 0;
    this.flash.alpha = 0;
    this.multiplier = 1;
  }

  dispose(): void {
    this.hide();
  }
}
