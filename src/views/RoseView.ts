/**
 * RoseView — Wild Rose herself, assembled from the rig parts of
 * "Wild Rose - Character.psd" at their PSD positions and animated in code:
 *
 *   idle   she breathes (torso rises), her head tilts, her coat sways
 *   draw   on a win she swings up the shooting arm (the PSD's hidden
 *          "Shooting arm" group), the muzzle blasts, the arm recoils and drops
 *
 * Origin: her feet (bottom centre). Height in logical units via `setHeight`.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { audio } from "../resources/AudioManager";
import { SFX } from "../resources/sounds";
import { glowTexture, partOffset, rigParts, theme, themeEntry } from "../resources/assets";

/** Part → its pivot as a share of its own sprite (where it bends). */
const PIVOT: Record<string, [number, number]> = {
  CHAR_HEAD: [0.55, 0.78],
  CHAR_RIGHT_ARM: [0.75, 0.05],
  CHAR_LEFT_ARM: [0.3, 0.05],
  CHAR_COAT: [0.4, 0.02],
};

export default class RoseView extends PIXI.Container {
  private readonly rig = new PIXI.Container();
  private readonly parts = new Map<string, PIXI.Sprite>();
  private readonly shootArm: PIXI.Sprite;
  private readonly blast: PIXI.Sprite;
  private readonly flash: PIXI.Sprite;
  private readonly loops: gsap.core.Animation[] = [];
  private shooting: gsap.core.Timeline | null = null;
  private readonly fullW: number;
  private readonly fullH: number;

  constructor() {
    super();
    const all = themeEntry("CHAR");
    this.fullW = all?.w ?? 500;
    this.fullH = all?.h ?? 1166;
    const place = (name: string): PIXI.Sprite => {
      const s = new PIXI.Sprite(theme(name));
      const o = partOffset("CHAR", name);
      const [px, py] = PIVOT[name] ?? [0, 0];
      s.anchor.set(px, py);
      s.position.set(o.x + px * s.texture.width, o.y + py * s.texture.height);
      return s;
    };
    for (const name of rigParts("CHAR")) {
      const s = place(name);
      this.parts.set(name, s);
      this.rig.addChild(s);
    }
    // the shooting arm: hidden until she draws; it swings from her shoulder
    this.shootArm = new PIXI.Sprite(theme("CHAR_SHOOT_ARM"));
    const so = partOffset("CHAR", "CHAR_SHOOT_ARM");
    this.shootArm.anchor.set(0.95, 0.25);
    this.shootArm.position.set(so.x + 0.95 * this.shootArm.texture.width, so.y + 0.25 * this.shootArm.texture.height);
    this.shootArm.visible = false;
    // behind her body, where the PSD keeps the "Shooting arm" group (between the hanging arm and the torso)
    const torso = this.parts.get("CHAR_TORSO");
    this.rig.addChildAt(this.shootArm, torso ? this.rig.getChildIndex(torso) : 0);
    this.blast = place("CHAR_BLAST");
    this.blast.anchor.set(0.5);
    const bo = partOffset("CHAR", "CHAR_BLAST");
    this.blast.position.set(bo.x + this.blast.texture.width / 2, bo.y + this.blast.texture.height / 2);
    this.blast.visible = false;
    this.flash = new PIXI.Sprite(glowTexture());
    this.flash.anchor.set(0.5);
    this.flash.blendMode = "add";
    this.flash.tint = 0xffc060;
    this.flash.position.copyFrom(this.blast.position);
    this.flash.alpha = 0;
    this.rig.addChild(this.blast, this.flash);
    // origin = feet (bottom centre)
    this.rig.position.set(-this.fullW / 2, -this.fullH);
    this.addChild(this.rig);
    this.startIdle();
  }

  /** Her width at height `h`. */
  widthFor(h: number): number {
    return (this.fullW * h) / this.fullH;
  }

  setHeight(h: number): void {
    this.scale.set(h / this.fullH);
  }

  private startIdle(): void {
    const torso = ["CHAR_TORSO", "CHAR_JACKET_LEFT", "CHAR_BANDOLIER", "CHAR_HANDKERCHIEF"].map((n) => this.parts.get(n)).filter((s): s is PIXI.Sprite => !!s);
    const head = this.parts.get("CHAR_HEAD");
    const coat = this.parts.get("CHAR_COAT");
    const arm = this.parts.get("CHAR_LEFT_ARM");
    this.loops.push(gsap.to(torso, { y: "-=3", duration: 1.7, yoyo: true, repeat: -1, ease: "sine.inOut" }));
    if (head) {
      this.loops.push(gsap.to(head, { y: "-=3", duration: 1.7, yoyo: true, repeat: -1, ease: "sine.inOut" }));
      this.loops.push(gsap.to(head, { angle: 2.5, duration: 2.6, yoyo: true, repeat: -1, ease: "sine.inOut", delay: 0.4 }));
    }
    if (coat) this.loops.push(gsap.to(coat, { angle: 1.6, duration: 2.2, yoyo: true, repeat: -1, ease: "sine.inOut" }));
    if (arm) this.loops.push(gsap.to(arm, { angle: -2, y: "-=2", duration: 1.7, yoyo: true, repeat: -1, ease: "sine.inOut" }));
  }

  /** She draws and fires `shots` times (a win). Resolves when the arm is back down. */
  shoot(shots = 1): Promise<void> {
    if (this.shooting) return this.shooting.then().then(() => undefined);
    const right = this.parts.get("CHAR_RIGHT_ARM");
    const tl = gsap.timeline({
      onComplete: () => {
        this.shooting = null;
      },
    });
    this.shooting = tl;
    tl.set(this.shootArm, { visible: true, angle: -70, alpha: 1 })
      .set(right ?? {}, { visible: false })
      .to(this.shootArm, { angle: 0, duration: 0.22, ease: "back.out(2)" });
    for (let i = 0; i < shots; i++) {
      tl.call(() => audio.play(SFX.swordHit))
        .set(this.blast, { visible: true })
        .fromTo(this.blast.scale, { x: 0.4, y: 0.4 }, { x: 1.3, y: 1.3, duration: 0.1 })
        .fromTo(this.flash, { alpha: 0.95, width: 120, height: 120 }, { alpha: 0, width: 340, height: 340, duration: 0.25 }, "<")
        .to(this.shootArm, { angle: 14, duration: 0.06, ease: "power2.out" }, "<")
        .set(this.blast, { visible: false })
        .to(this.shootArm, { angle: 0, duration: 0.18, ease: "power2.inOut" });
    }
    tl.to(this.shootArm, { angle: -75, duration: 0.25, ease: "power2.in", delay: 0.5 })
      .set(this.shootArm, { visible: false })
      .set(right ?? {}, { visible: true });
    return tl.then().then(() => undefined);
  }

  dispose(): void {
    for (const l of this.loops) l.kill();
    this.loops.length = 0;
    this.shooting?.kill();
  }
}
