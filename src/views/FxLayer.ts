/**
 * FxLayer — screen-space effects that travel BETWEEN views (a spinning rose
 * coin flying from one view to another). Callers pass global positions, so it
 * never needs to know who owns them. Code-only: a glowing head on a curved path with a fading tail of
 * smaller glows, and a burst where it hits.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { glowTexture, theme } from "../resources/assets";
import { Pool } from "../util/Pool";

export type TrailColor = "red" | "blue" | "green" | "gold" | "white";
const TINT: Record<TrailColor, number> = { red: 0xff5a3c, blue: 0x62b8ff, green: 0x5ee08a, gold: 0xffd84a, white: 0xffffff };

const FLIGHT_S = 0.55;
const TAIL = 7;

export default class FxLayer extends PIXI.Container {
  private readonly glows = new Pool<PIXI.Sprite>(
    () => {
      const s = new PIXI.Sprite(glowTexture());
      s.anchor.set(0.5);
      s.blendMode = "add";
      return s;
    },
    (s) => {
      gsap.killTweensOf(s);
      gsap.killTweensOf(s.scale);
      s.alpha = 1;
      s.scale.set(1);
      s.parent?.removeChild(s);
    },
    40,
  );

  /** Named-colour flight (kept for the kit's states). */
  trail(from: PIXI.PointData, to: PIXI.PointData, color: TrailColor, quick = false): Promise<void> {
    return this.spark(from, to, TINT[color], quick);
  }

  /** Fly a glowing spark from one global point to another; resolves when it hits. */
  spark(from: PIXI.PointData, to: PIXI.PointData, tint: number, quick = false, headArt = "COIN_01", headSize = 28): Promise<void> {
    const a = this.toLocal(from);
    const b = this.toLocal(to);
    // A curve that bows sideways, like a thrown coin.
    const mid = { x: (a.x + b.x) / 2 + (b.y - a.y) * 0.2, y: (a.y + b.y) / 2 - Math.abs(b.x - a.x) * 0.15 - 40 };
    const d = quick ? FLIGHT_S * 0.45 : FLIGHT_S;
    const at = (t: number): PIXI.PointData => {
      const u = 1 - t;
      return { x: u * u * a.x + 2 * u * t * mid.x + t * t * b.x, y: u * u * a.y + 2 * u * t * mid.y + t * t * b.y };
    };
    const parts: PIXI.Sprite[] = [];
    for (let i = 0; i <= TAIL; i++) {
      const s = this.glows.acquire();
      s.tint = i === 0 ? 0xffffff : tint;
      s.scale.set((i === 0 ? 0.55 : 0.5) * (1 - i / (TAIL + 2)));
      s.alpha = i === 0 ? 1 : 0.8 * (1 - i / (TAIL + 1));
      s.position.copyFrom(a);
      this.addChild(s);
      parts.push(s);
    }
    const head = this.glows.acquire();
    head.texture = theme(headArt);
    head.blendMode = "normal";
    head.tint = 0xffffff;
    head.scale.set(headSize / Math.max(head.texture.width, head.texture.height));
    head.position.copyFrom(a);
    this.addChild(head);

    return new Promise((resolve) => {
      const p = { t: 0 };
      gsap.to(p, {
        t: 1,
        duration: d,
        ease: "power1.in",
        onUpdate: () => {
          parts.forEach((s, i) => s.position.copyFrom(at(Math.max(0, p.t - i * 0.035))));
          head.position.copyFrom(at(p.t));
          if (headArt === "COIN_01") head.angle += 18;
          else head.scale.set((headSize / Math.max(head.texture.width, head.texture.height)) * (1 - 0.35 * p.t));
        },
        onComplete: () => {
          for (const s of parts) this.glows.release(s);
          head.texture = glowTexture();
          head.blendMode = "add";
          head.angle = 0;
          this.glows.release(head);
          this.burst(b, tint, quick ? 0.6 : 1);
          resolve();
        },
      });
    });
  }

  /** A glow burst at a local point. */
  private burst(p: PIXI.PointData, tint: number, size: number): void {
    const s = this.glows.acquire();
    s.tint = tint;
    s.position.copyFrom(p);
    s.scale.set(0.3 * size);
    this.addChild(s);
    gsap.to(s.scale, { x: 1.6 * size, y: 1.6 * size, duration: 0.4, ease: "power2.out" });
    gsap.to(s, { alpha: 0, duration: 0.4, ease: "power2.in", onComplete: () => this.glows.release(s) });
  }

  /** A burst at a global point (celebrations). */
  burstAt(global: PIXI.PointData, tint: number, size = 1.5): void {
    this.burst(this.toLocal(global), tint, size);
  }
}
