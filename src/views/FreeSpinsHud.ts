/**
 * FreeSpinsHud — during free spins, a wooden sign (the counter plaque, larger)
 * in place of the logo: a small "FREE SPINS" caption and, big, the number of
 * spins still to play. Presentation only; the state feeds it.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { FONTS, goldStyle, theme } from "../resources/assets";

const W = 520;

export default class FreeSpinsHud extends PIXI.Container {
  private readonly caption: PIXI.Text;
  private readonly count: PIXI.Text;
  /** The number's resting scale (the slam always returns to it). */
  private readonly countScale = 1;

  constructor() {
    super();
    const plaque = new PIXI.Sprite(theme("COUNTER"));
    plaque.anchor.set(0.5);
    plaque.scale.set(W / plaque.texture.width);
    this.caption = new PIXI.Text({
      text: "FREE SPINS",
      style: { fontFamily: FONTS.text, fontSize: 40, fill: 0xfff1cf, stroke: { color: 0x2a1405, width: 6, join: "round" }, letterSpacing: 2 },
    });
    this.caption.anchor.set(0.5);
    this.caption.y = -92;
    this.count = new PIXI.Text({ text: "", style: goldStyle(150) });
    this.count.anchor.set(0.5);
    this.count.y = 22;
    this.addChild(plaque, this.caption, this.count);
    this.visible = false;
  }

  /** Spins still to play. */
  setRemaining(remaining: number): void {
    this.count.text = String(Math.max(0, remaining));
    const s = this.countScale;
    gsap.killTweensOf(this.count.scale);
    gsap.fromTo(this.count.scale, { x: s * 1.3, y: s * 1.3 }, { x: s, y: s, duration: 0.35, ease: "back.out(2)" });
  }

  show(on: boolean): void {
    this.visible = on;
    if (on) gsap.fromTo(this, { alpha: 0 }, { alpha: 1, duration: 0.4 });
  }
}
