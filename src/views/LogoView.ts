/**
 * LogoView — the "WILD ROSE" logo, with a code-driven shine: a gentle
 * float and a periodic glint sweeping across it. Position it like any
 * container; the float runs on an inner layer.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { glowTexture, theme } from "../resources/assets";

export default class LogoView extends PIXI.Container {
  private readonly float = new PIXI.Container();
  private readonly tweens: gsap.core.Tween[] = [];

  constructor(width = 560) {
    super();
    const logo = new PIXI.Sprite(theme("LOGO"));
    logo.anchor.set(0.5);
    logo.scale.set(width / logo.texture.width);
    const mask = new PIXI.Sprite(theme("LOGO"));
    mask.anchor.set(0.5);
    mask.scale.copyFrom(logo.scale);
    const glint = new PIXI.Sprite(glowTexture());
    glint.anchor.set(0.5);
    glint.blendMode = "add";
    glint.tint = 0xfff2c0;
    glint.scale.set(0.9, 3.2);
    glint.angle = 20;
    glint.mask = mask;
    this.float.addChild(logo, mask, glint);
    this.addChild(this.float);
    const half = width / 2 + 80;
    this.tweens.push(
      gsap.to(this.float, { y: 6, duration: 2.2, yoyo: true, repeat: -1, ease: "sine.inOut" }),
      gsap.fromTo(glint, { x: -half }, { x: half, duration: 1.1, ease: "power1.inOut", repeat: -1, repeatDelay: 3.5 }),
    );
  }

  /** Stop the loops (before the logo is destroyed with its scene). */
  dispose(): void {
    for (const t of this.tweens) t.kill();
    this.tweens.length = 0;
  }
}
