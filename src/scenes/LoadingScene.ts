/**
 * LoadingScene — backdrop, logo and a gold loading bar while the game bundle
 * and the audio load. Draws only what the small "loading" bundle carries.
 */
import * as PIXI from "pixi.js";
import { FONTS, theme } from "../resources/assets";
import type { Layout } from "../util/Layout";
import type { Scene } from "./Scene";

const BAR_W = 520;
const BAR_H = 22;

export default class LoadingScene implements Scene {
  readonly view = new PIXI.Container();
  private readonly background: PIXI.Sprite;
  private readonly box = new PIXI.Container();
  private readonly fill: PIXI.Graphics;
  private readonly percent: PIXI.Text;

  constructor() {
    this.background = new PIXI.Sprite(theme("BG_MAIN"));
    this.background.anchor.set(0.5);
    const dim = new PIXI.Graphics().rect(-3000, -3000, 6000, 6000).fill({ color: 0x000000, alpha: 0.45 });

    const logo = new PIXI.Sprite(theme("LOGO"));
    logo.anchor.set(0.5);
    logo.scale.set(700 / logo.texture.width);
    logo.y = -220;

    const well = new PIXI.Graphics()
      .roundRect(-BAR_W / 2 - 6, -BAR_H / 2 - 6, BAR_W + 12, BAR_H + 12, 14)
      .fill({ color: 0x1a0503, alpha: 0.85 })
      .stroke({ color: 0xd9a441, width: 3 });
    this.fill = new PIXI.Graphics();
    this.percent = new PIXI.Text({
      text: "Loading… 0%",
      style: { fontFamily: FONTS.text, fontWeight: "bold", fontSize: 30, fill: 0xffe9a8, stroke: { color: 0x000000, width: 5, join: "round" } },
    });
    this.percent.anchor.set(0.5);
    this.percent.y = 50;

    this.box.addChild(logo, well, this.fill, this.percent);
    this.view.addChild(this.background, dim, this.box);
    this.setProgress(0);
  }

  setProgress(p: number): void {
    const clamped = Math.max(0, Math.min(1, p));
    this.fill.clear();
    if (clamped > 0) {
      this.fill.roundRect(-BAR_W / 2, -BAR_H / 2, Math.max(BAR_H, BAR_W * clamped), BAR_H, 10).fill(0xf2b632);
      this.fill.roundRect(-BAR_W / 2 + 4, -BAR_H / 2 + 3, Math.max(BAR_H - 8, BAR_W * clamped - 8), 6, 3).fill({ color: 0xfff2c0, alpha: 0.7 });
    }
    this.percent.text = `Loading… ${Math.round(clamped * 100)}%`;
  }

  layout(l: Layout): void {
    const t = this.background.texture;
    this.background.scale.set(Math.max((l.halfWidth * 2) / t.width, (l.halfHeight * 2) / t.height));
    this.box.scale.set(l.portrait ? 1.6 : 1.1);
    this.box.y = l.portrait ? 200 : 120;
  }

  dispose(): void {}
}
