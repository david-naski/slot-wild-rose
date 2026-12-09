/**
 * PanelView — the 5x5 reel panel and every presentation hook the flow states
 * await. It owns the reels, the expanded-reel overlays,
 * win highlighting and the win loop, but it never reads game state and never
 * decides anything: the states sequence these hooks.
 *
 * Coordinates: the view's origin is the CENTRE of the reel window, in panel
 * units (one cell = 128 x 128). `reelLayer`, `expandLayer` and `topLayer` share
 * a space whose origin is the top centre of the window; `topLayer` sits above
 * the dim layer, so a symbol lifted into it reads as highlighted. Expanded
 * reels sit above the dim layer too: a wild never dims.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { FONTS } from "../resources/assets";
import { audio, type SoundHandle } from "../resources/AudioManager";
import { SFX } from "../resources/sounds";
import { PAY_SYMBOLS, REELS, ROWS, SCATTER_SYMBOL, SEED_ART, WILD_SYMBOL, COVERED, randomFillerType } from "../features/game";
import { buildReelFrame } from "./ReelFrame";
import { paylineIndex, type Coordinate, type LineWin } from "../server/types";
import type { Pool } from "../util/Pool";
import { SYMBOL_H, SYMBOL_W, SymbolPool, type SymbolView } from "./SymbolView";
import { ReelView } from "./ReelView";
import { createPaylinePool, type PaylineView } from "./PaylineView";
import ExpandedReelView, { type ExpandedVariant } from "./ExpandedReelView";

export const PANEL_W = SYMBOL_W * REELS;
export const PANEL_H = SYMBOL_H * ROWS;
const SPIN_STAGGER_S = 0.04;
const STOP_INTERVAL_S = 0.22;
const WIN_LOOP_GAP_S = 0.8;

const PREWARM = [...PAY_SYMBOLS, WILD_SYMBOL, SCATTER_SYMBOL, SEED_ART, COVERED];

export default class PanelView extends PIXI.Container {
  private readonly reelLayer = new PIXI.Container();
  private readonly expandLayer = new PIXI.Container();
  private readonly topLayer = new PIXI.Container();
  private readonly paylineLayer = new PIXI.Container();
  private readonly dimLayer: PIXI.Graphics;

  private readonly reels: ReelView[] = [];
  private readonly expanded: ExpandedReelView[] = [];
  private readonly pool = new SymbolPool();
  private readonly paylinePool: Pool<PaylineView>;

  private activePaylines: PaylineView[] = [];
  /** "Line N pays X" under the reel window while the win loop shows that line. */
  private readonly lineAmount: PIXI.Text;
  private lifted: SymbolView[] = [];

  private quick = false;
  private quickWaiters: (() => void)[] = [];
  private spinLoopSfx: SoundHandle | null = null;
  private winLoop: { wins: LineWin[]; index: number; running: boolean; timer: gsap.core.Tween | null } | null = null;

  constructor() {
    super();
    this.pool.prewarm(5, PREWARM);
    this.paylinePool = createPaylinePool(8);

    const { back, front } = buildReelFrame(PANEL_W, PANEL_H);

    const windowRect = (): PIXI.Graphics => new PIXI.Graphics().rect(-PANEL_W / 2, 0, PANEL_W, PANEL_H).fill(0xffffff);
    const mask = windowRect();
    this.reelLayer.mask = mask;
    this.reelLayer.addChild(mask);
    this.dimLayer = windowRect();
    this.dimLayer.tint = 0x000000;
    this.dimLayer.alpha = 0.6;
    this.dimLayer.visible = false;
    for (const layer of [this.reelLayer, this.dimLayer, this.expandLayer, this.topLayer, this.paylineLayer]) layer.position.set(0, -PANEL_H / 2);

    for (let i = 0; i < REELS; i++) {
      const reel = new ReelView(i, ROWS, Array.from({ length: ROWS }, randomFillerType), this.pool);
      reel.x = this.reelX(i);
      this.reelLayer.addChild(reel);
      this.reels.push(reel);
      const exp = new ExpandedReelView(SYMBOL_W, PANEL_H);
      exp.x = this.reelX(i);
      this.expandLayer.addChild(exp);
      this.expanded.push(exp);
    }

    this.lineAmount = new PIXI.Text({
      text: "",
      style: { fontFamily: FONTS.text, fontSize: 34, fill: 0xffe27a, stroke: { color: 0x2a1405, width: 6, join: "round" } },
    });
    this.lineAmount.anchor.set(0.5);
    // under the window, on the frame's bottom beam: a caption, never on a symbol
    this.lineAmount.position.set(0, PANEL_H / 2 + 40);
    this.lineAmount.visible = false;

    this.addChild(back, this.reelLayer, this.dimLayer, front, this.expandLayer, this.topLayer, this.paylineLayer, this.lineAmount);
  }

  // ── geometry ──────────────────────────────────────────────────────────────
  reelX(reel: number): number {
    return reel * SYMBOL_W - PANEL_W / 2 + SYMBOL_W / 2;
  }

  symbolAt(c: Coordinate): SymbolView | undefined {
    return this.reels[c.reel]?.symbolAt(c.row);
  }

  /** Global centre of a cell — the launch point for effects that leave the panel. */
  cellGlobal(c: Coordinate): PIXI.Point {
    return this.toGlobal({ x: this.reelX(c.reel), y: (c.row + 0.5) * SYMBOL_H - PANEL_H / 2 });
  }

  /** Seed the reels instantly (boot / failed-spin recovery). */
  setPanel(panel: string[][]): void {
    this.reels.forEach((reel, i) => reel.setSymbols(panel[i] ?? []));
  }

  // ── expanded reels ────────────────────────────────────────────────────────
  isExpanded(reel: number): boolean {
    return !!this.expanded[reel]?.isShown;
  }

  /** The duel opens out of the seed on (reel, row): two multipliers face off, the winner's stays on the reel. */
  async expandReel(reel: number, row: number, multiplier: number, variant: ExpandedVariant): Promise<void> {
    const exp = this.expanded[reel];
    if (!exp) return;
    audio.play(SFX.wildBonus);
    await exp.reveal(row, multiplier, variant, this.quick);
    audio.play(SFX.upgradeTheMultiplier);
  }

  /** A held reel's multiplier changes (free spins lift): the strip counts it. */
  async liftReel(reel: number, multiplier: number): Promise<void> {
    const exp = this.expanded[reel];
    if (!exp?.isShown || exp.currentMultiplier === multiplier) return;
    audio.play(SFX.upgradeTheMultiplier);
    exp.setMultiplier(multiplier, true);
    await this.waitQuick(0.5);
  }

  /** Instantly show a held reel (no animation). */
  holdReel(reel: number, multiplier: number, variant: ExpandedVariant): void {
    this.expanded[reel]?.showNow(multiplier, variant);
  }

  /** A held reel turns orange (it became sticky). */
  setVariant(reel: number, variant: ExpandedVariant): void {
    const exp = this.expanded[reel];
    if (exp?.isShown && exp.variantName !== variant) exp.showNow(exp.currentMultiplier, variant);
  }

  /** Every overlay gone. */
  clearExpanded(): void {
    for (const e of this.expanded) e.hide();
  }

  /** An extra Wanted-poster wild drops onto a cell. */
  async dropWild(c: Coordinate): Promise<void> {
    const view = this.reels[c.reel]?.replaceAt(c.row, WILD_SYMBOL);
    if (!view) return;
    audio.play(SFX.randomWildMovement);
    const y = view.y;
    const d = this.quick ? 0.15 : 0.4;
    await gsap
      .timeline()
      .fromTo(view, { y: y - SYMBOL_H * 2.5, alpha: 0 }, { y, alpha: 1, duration: d, ease: "bounce.out" })
      .fromTo(view.scale, { x: 1.6, y: 1.6 }, { x: 1, y: 1, duration: d, ease: "power2.out" }, 0)
      .then();
    view.land();
  }

  // ── quick stop ────────────────────────────────────────────────────────────
  get isQuick(): boolean {
    return this.quick;
  }

  /** A wait the quick-stop cuts short. */
  waitQuick(seconds: number): Promise<void> {
    if (this.quick) return Promise.resolve();
    return new Promise((resolve) => {
      const done = (): void => {
        this.quickWaiters = this.quickWaiters.filter((w) => w !== done);
        resolve();
      };
      this.quickWaiters.push(done);
      gsap.delayedCall(seconds, done);
    });
  }

  /**
   * Fast-forward everything in flight for this spin: reels and every
   * `waitQuick`. One flag per spin, reset by `beginSpin`. Safe to call repeatedly.
   */
  quickStop(): void {
    if (this.quick) return;
    this.quick = true;
    for (const r of this.reels) r.quickStop();
    const waiters = this.quickWaiters;
    this.quickWaiters = [];
    for (const w of waiters) w();
  }

  // ── spin cycle ────────────────────────────────────────────────────────────

  /** Start a spin: clear the last highlights and get every reel turning — except the `held` ones (sticky). */
  beginSpin(held: ReadonlySet<number> = new Set()): void {
    this.quick = false;
    this.stopWinLoop();
    this.reels.forEach((reel, i) => {
      if (!held.has(i)) reel.spin(i * SPIN_STAGGER_S);
    });
    this.spinLoopSfx?.stop();
    this.spinLoopSfx = audio.play(SFX.reelSpinLoop);
  }

  /** Land the server's panel reel by reel (left → right). Resolves when the last reel has settled. */
  async stopReels(panel: string[][]): Promise<void> {
    const landings: Promise<void>[] = [];
    for (let i = 0; i < this.reels.length; i++) {
      const reel = this.reels[i];
      if (!reel.isSpinning) {
        reel.setSymbols(panel[i] ?? []);
        continue;
      }
      if (this.quick) {
        for (let j = i; j < this.reels.length; j++) landings.push(this.reels[j].stop(panel[j] ?? [], true));
        break;
      }
      landings.push(
        reel.stop(panel[i] ?? [], false).then(() => {
          if (!this.quick) audio.play(SFX.reelStop);
        }),
      );
      if (i < this.reels.length - 1) await this.waitQuick(STOP_INTERVAL_S);
    }
    await Promise.all(landings);
    if (this.quick) audio.play(SFX.reelStop);
    this.spinLoopSfx?.stop();
    this.spinLoopSfx = null;
  }

  // ── wins ──────────────────────────────────────────────────────────────────

  private lift(view: SymbolView): void {
    if (!view.parent || view.parent === this.topLayer) return;
    view.home = { parent: view.parent, x: view.x, y: view.y };
    const global = view.getGlobalPosition();
    this.topLayer.addChild(view);
    view.position.copyFrom(this.topLayer.toLocal(global));
    this.lifted.push(view);
  }

  private dropLifted(): void {
    for (const view of this.lifted) {
      if (view.home) {
        view.home.parent.addChild(view);
        view.position.set(view.home.x, view.home.y);
        view.home = null;
      }
    }
    this.lifted = [];
  }

  private releasePaylines(): void {
    for (const p of this.activePaylines) {
      this.paylineLayer.removeChild(p);
      this.paylinePool.release(p);
    }
    this.activePaylines = [];
  }

  /** Dim the reels and lift `cells` above the dim layer (cells under an expanded reel stay with its strip). */
  spotlight(cells: Coordinate[]): SymbolView[] {
    this.dimLayer.visible = true;
    const views = cells.filter((c) => !this.isExpanded(c.reel)).map((c) => this.symbolAt(c)).filter((v): v is SymbolView => !!v);
    for (const v of views) this.lift(v);
    return views;
  }

  clearSpotlight(): void {
    this.dropLifted();
    this.releasePaylines();
    this.dimLayer.visible = false;
    this.lineAmount.visible = false;
  }

  /** Highlight one line win (symbols lifted + matched, the expanded strips on it flare, payline drawn). */
  private highlight(win: LineWin, quick: boolean, caption?: string): Promise<void> {
    const views = this.spotlight(win.coordinates);
    if (caption) {
      this.lineAmount.text = caption;
      this.lineAmount.visible = true;
    }
    const idx = paylineIndex(win);
    if (idx >= 0) {
      const line = this.paylinePool.acquire();
      this.paylineLayer.addChild(line);
      line.show(idx);
      this.activePaylines.push(line);
    }
    const strips = [...new Set(win.coordinates.map((c) => c.reel))].filter((r) => this.isExpanded(r)).map((r) => this.expanded[r].pulse(quick));
    return Promise.all([...views.map((v) => v.playMatch(quick)), ...strips]).then(() => undefined);
  }

  /** All line wins at once over the dim layer, then back to normal. */
  async showWins(wins: LineWin[]): Promise<void> {
    if (!wins.length) return;
    audio.play(SFX.paylineShow);
    await Promise.all(wins.map((w) => this.highlight(w, this.quick)));
    this.clearSpotlight();
  }

  /** After a settled win: cycle the paylines one at a time until the next spin, each with its caption. */
  startWinLoop(wins: LineWin[], captions: string[] = []): void {
    this.stopWinLoop();
    if (!wins.length) return;
    const loop = { wins, index: 0, running: true, timer: null as gsap.core.Tween | null };
    this.winLoop = loop;
    const step = async (): Promise<void> => {
      if (!loop.running) return;
      this.clearSpotlight();
      await this.highlight(loop.wins[loop.index], false, captions[loop.index]);
      if (!loop.running) return;
      loop.index = (loop.index + 1) % loop.wins.length;
      loop.timer = gsap.delayedCall(WIN_LOOP_GAP_S, () => void step());
    };
    void step();
  }

  stopWinLoop(): void {
    const loop = this.winLoop;
    if (loop) {
      loop.running = false;
      loop.timer?.kill();
      this.winLoop = null;
    }
    this.clearSpotlight();
  }
}
