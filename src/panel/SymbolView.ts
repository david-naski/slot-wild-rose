/**
 * SymbolView — one cell: a static theme sprite per symbol id (cut from
 * "Wild Rose - Symbols.psd"), animated in code (gsap). Symbols are pooled PER
 * TYPE (`SymbolPool`) so a view is never rebuilt when a reel cycles symbols.
 *
 * Symbol ids are the DRESSED ids (features/game.ts `dressSymbol`):
 *   H1 money bags  H2 dynamite  H3 sheriff star  H4 old whiskey
 *   L1-L5 A K Q J 10   W Wanted-poster wild   SC bank scatter
 *   WE the "VS" seed of an expanding wild (engine W<k>_1)
 *   COVERED a cell under an expanded reel (engine W_<n>): draws nothing, the
 *           ExpandedReelView on top shows the duel.
 *
 * Every sprite is contain-fitted into the cell, so any art drop lands at the
 * same visual size. Animations are code only: landing squash, a win pulse
 * with a glow flash, a gentle idle shimmer on the specials.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { glowTexture, theme } from "../resources/assets";
import { COVERED, SCATTER_SYMBOL, SEED_ART, WILD_SYMBOL } from "../features/game";

/** One reel cell, in panel units (the frame's window is square: 5 x 5 square cells). */
export const SYMBOL_W = 128;
export const SYMBOL_H = 128;

/** Art is fitted into this share of a cell. */
const FILL = 0.9;

interface SymbolArt {
  /** Theme sprite ("" = nothing drawn). */
  sprite: string;
  /** Idle shimmer (specials). */
  shimmer?: boolean;
  /** Glow colour of the win flash. */
  glow?: number;
  /** Extra scale on top of the cell fit. */
  scale?: number;
}

/** How strong the resting halo behind a symbol is. */
const AURA_ALPHA = 0.22;

const ART: Record<string, SymbolArt> = {
  H1: { sprite: "H1", glow: 0xffd24a },
  H2: { sprite: "H2", glow: 0xff5a3c },
  H3: { sprite: "H3", glow: 0xffe27a },
  H4: { sprite: "H4", glow: 0xff9a4a },
  L1: { sprite: "L1", glow: 0x9fd3ff, scale: 0.82 },
  L2: { sprite: "L2", glow: 0x9fd3ff, scale: 0.82 },
  L3: { sprite: "L3", glow: 0x9fd3ff, scale: 0.82 },
  L4: { sprite: "L4", glow: 0x9fd3ff, scale: 0.82 },
  L5: { sprite: "L5", glow: 0x9fd3ff, scale: 0.82 },
  [WILD_SYMBOL]: { sprite: "W", shimmer: true, glow: 0xff3b3b, scale: 1.06 },
  [SCATTER_SYMBOL]: { sprite: "SC", shimmer: true, glow: 0xffd24a, scale: 1.04 },
  [SEED_ART]: { sprite: "WE", shimmer: true, glow: 0xff3b3b, scale: 1.08 },
  [COVERED]: { sprite: "" },
};
/** Unknown ids never crash: render a low symbol and log once. */
const FALLBACK = "L5";
const warned = new Set<string>();

export interface SymbolHome {
  parent: PIXI.Container;
  x: number;
  y: number;
}

export class SymbolView extends PIXI.Container {
  readonly type: string;
  private readonly art: SymbolArt;
  /** Scales and bounces; the label stays put on top of it. */
  private readonly body = new PIXI.Container();
  private readonly sprite: PIXI.Sprite;
  private readonly glow: PIXI.Sprite;
  /** The soft coloured halo every symbol sits on. */
  private readonly aura: PIXI.Sprite;
  private readonly baseScale: number;
  private shimmerTween: gsap.core.Tween | null = null;
  /** Where the symbol lives when it is not lifted above the dim layer for a win highlight. */
  home: SymbolHome | null = null;

  constructor(type: string) {
    super();
    this.type = type;
    let art = ART[type];
    if (!art) {
      if (!warned.has(type)) {
        warned.add(type);
        console.error(`SymbolView: unknown symbol id "${type}"`);
      }
      art = ART[FALLBACK];
    }
    this.art = art;

    this.glow = new PIXI.Sprite(glowTexture());
    this.glow.anchor.set(0.5);
    this.glow.tint = art.glow ?? 0xffe066;
    this.glow.blendMode = "add";
    this.glow.width = SYMBOL_W * 1.5;
    this.glow.height = SYMBOL_H * 1.5;
    this.glow.alpha = 0;

    this.aura = new PIXI.Sprite(glowTexture());
    this.aura.anchor.set(0.5);
    this.aura.tint = art.glow ?? 0xffe066;
    this.aura.blendMode = "add";
    this.aura.width = SYMBOL_W * 1.05;
    this.aura.height = SYMBOL_H * 1.05;
    this.aura.alpha = art.sprite ? AURA_ALPHA : 0;

    this.sprite = new PIXI.Sprite(art.sprite ? theme(art.sprite) : PIXI.Texture.EMPTY);
    this.sprite.anchor.set(0.5);
    const tex = this.sprite.texture;
    this.baseScale = art.sprite ? Math.min((SYMBOL_W * FILL) / tex.width, (SYMBOL_H * FILL) / tex.height) * (art.scale ?? 1) : 1;
    this.sprite.scale.set(this.baseScale);
    this.body.addChild(this.aura, this.glow, this.sprite);
    this.addChild(this.body);

    this.idle();
  }

  // ── animation ─────────────────────────────────────────────────────────────

  /** Specials breathe with a soft glow; plain symbols rest still. */
  idle(): void {
    this.shimmerTween?.kill();
    this.shimmerTween = null;
    this.glow.alpha = 0;
    if (!this.art.shimmer) return;
    const g = { a: 0 };
    this.shimmerTween = gsap.to(g, {
      a: 0.35,
      duration: 1.1 + Math.random() * 0.4,
      ease: "sine.inOut",
      yoyo: true,
      repeat: -1,
      delay: Math.random(),
      onUpdate: () => {
        this.glow.alpha = g.a;
      },
    });
  }

  /** The impact as a reel (or a bonus coin) lands: a quick squash and settle. */
  land(): void {
    gsap.killTweensOf(this.body.scale);
    gsap.killTweensOf(this.body);
    this.body.scale.set(1);
    gsap.fromTo(this.body.scale, { x: 1.08, y: 0.88 }, { x: 1, y: 1, duration: 0.32, ease: "back.out(3)" });
    if (this.art.shimmer) {
      gsap.fromTo(this.glow, { alpha: 0.9 }, { alpha: 0, duration: 0.5, ease: "power2.out", onComplete: () => this.idle() });
    }
  }

  /** Play the win highlight once; resolves when it completes (shorter when quick). */
  playMatch(quick = false): Promise<void> {
    const d = quick ? 0.3 : 1.2;
    this.shimmerTween?.kill();
    gsap.killTweensOf(this.body.scale);
    gsap.killTweensOf(this.body);
    gsap.killTweensOf(this.glow);
    const tl = gsap.timeline();
    tl.to(this.glow, { alpha: 1, duration: d * 0.2, ease: "power2.out" }, 0)
      .to(this.body.scale, { x: 1.16, y: 1.16, duration: d * 0.25, ease: "back.out(2)" }, 0)
      .to(this.body, { angle: 4, duration: d * 0.12, yoyo: true, repeat: 3, ease: "sine.inOut" }, d * 0.1)
      .to(this.body.scale, { x: 1, y: 1, duration: d * 0.35, ease: "power2.inOut" }, d * 0.6)
      .to(this.glow, { alpha: 0, duration: d * 0.4 }, d * 0.6)
      .set(this.body, { angle: 0 });
    return new Promise((resolve) => {
      tl.eventCallback("onComplete", () => {
        this.idle();
        resolve();
      });
    });
  }

  /** Pool reset: a pristine symbol of this type. */
  resetForPool(): void {
    gsap.killTweensOf(this);
    gsap.killTweensOf(this.scale);
    gsap.killTweensOf(this.body);
    gsap.killTweensOf(this.body.scale);
    gsap.killTweensOf(this.glow);
    this.visible = true;
    this.alpha = 1;
    this.scale.set(1);
    this.position.set(0, 0);
    this.angle = 0;
    this.body.scale.set(1);
    this.body.angle = 0;
    this.home = null;
    this.idle();
  }
}

/** Per-type pool so acquiring a symbol never rebuilds its view. */
export class SymbolPool {
  private pools = new Map<string, SymbolView[]>();

  acquire(type: string): SymbolView {
    const view = this.pools.get(type)?.pop() ?? new SymbolView(type);
    view.resetForPool();
    return view;
  }

  release(view: SymbolView): void {
    gsap.killTweensOf(view);
    gsap.killTweensOf(view.scale);
    view.parent?.removeChild(view);
    let list = this.pools.get(view.type);
    if (!list) {
      list = [];
      this.pools.set(view.type, list);
    }
    list.push(view);
  }

  /** Build symbols up front so the first spins never stutter. */
  prewarm(perType: number, types: readonly string[]): void {
    for (const type of types) {
      for (let i = 0; i < perType; i++) this.release(new SymbolView(type));
    }
  }
}
