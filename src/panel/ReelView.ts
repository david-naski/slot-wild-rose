/**
 * ReelView — one reel column. Holds `rows` visible symbols plus one hidden
 * feeder above the mask. Spinning steps the whole column down one symbol per
 * tween, recycling the symbol that leaves at the bottom. `stop(data)` lands
 * the server's symbols: they are stacked above the feeder and the column
 * slides them into place in one decelerating move.
 *
 * Pure presentation: it never decides anything, PanelView sequences it.
 */
import * as PIXI from "pixi.js";
import gsap from "gsap";
import { dressSymbol, randomFillerType } from "../features/game";
import { SYMBOL_H, type SymbolPool, type SymbolView } from "./SymbolView";

const START_S = 0.3;
const STEP_S = 0.05;
const STOP_S = 0.45;
const STOP_QUICK_S = 0.2;

export class ReelView extends PIXI.Container {
  readonly index: number;
  private readonly rows: number;
  private readonly pool: SymbolPool;
  private readonly content = new PIXI.Container();
  /** symbols[0] is the feeder above the mask; symbols[1..rows] are the visible rows top→bottom. */
  private symbols: SymbolView[] = [];
  private spinning = false;
  private stepTween: gsap.core.Tween | null = null;
  private landTween: gsap.core.Tween | null = null;
  private pending: { data: string[]; quick: boolean; resolve: () => void } | null = null;

  constructor(index: number, rows: number, initial: string[], pool: SymbolPool) {
    super();
    this.index = index;
    this.rows = rows;
    this.pool = pool;
    this.addChild(this.content);
    this.setSymbols(initial);
  }

  /** Centre y of visible row `row` (0..rows-1); the feeder is row -1. */
  private yFor(row: number): number {
    return row * SYMBOL_H + SYMBOL_H / 2;
  }

  /** Instantly show `data` (engine ids, top → bottom): boot / failed-spin recovery / a held reel. */
  setSymbols(data: string[]): void {
    this.stepTween?.kill();
    this.landTween?.kill();
    this.landTween = null;
    this.spinning = false;
    this.pending?.resolve();
    this.pending = null;
    for (const s of this.symbols) this.pool.release(s);
    this.content.y = 0;
    const feeder = this.pool.acquire(randomFillerType());
    feeder.y = this.yFor(-1);
    this.content.addChild(feeder);
    this.symbols = [feeder];
    for (let r = 0; r < this.rows; r++) {
      const s = this.pool.acquire(dressSymbol(data[r] ?? randomFillerType()));
      s.y = this.yFor(r);
      this.content.addChild(s);
      this.symbols.push(s);
    }
  }

  symbolAt(row: number): SymbolView | undefined {
    return this.symbols[row + 1];
  }

  /** Replace one landed cell (an extra wild dropping in); returns the new view. */
  replaceAt(row: number, type: string): SymbolView | undefined {
    const old = this.symbols[row + 1];
    if (!old) return undefined;
    const s = this.pool.acquire(dressSymbol(type));
    s.position.set(old.x, old.y);
    this.content.addChildAt(s, Math.min(this.content.children.length, this.content.getChildIndex(old) + 1));
    this.pool.release(old);
    this.symbols[row + 1] = s;
    return s;
  }

  get isSpinning(): boolean {
    return this.spinning;
  }

  /** Start turning after `startDelay` seconds. `spinning` is true immediately, so a stop requested during the delay is honoured. */
  spin(startDelay = 0): void {
    if (this.spinning) return;
    this.spinning = true;
    this.pending = null;
    this.step(START_S, "back.in(1)", startDelay);
  }

  private step(duration: number, ease: string, delay = 0): void {
    this.stepTween = gsap.to(this.content, { y: SYMBOL_H, duration, ease, delay, onComplete: () => this.onStep() });
  }

  private onStep(): void {
    this.content.y = 0;
    for (const s of this.symbols) s.y += SYMBOL_H;
    const bottom = this.symbols.pop();
    if (bottom) this.pool.release(bottom);
    const feeder = this.pool.acquire(randomFillerType());
    feeder.y = this.yFor(-1);
    this.content.addChild(feeder);
    this.symbols.unshift(feeder);

    if (this.pending) {
      this.land();
      return;
    }
    this.step(STEP_S, "none");
  }

  /** Land `data` (engine ids, top → bottom). Resolves when the column has settled. */
  stop(data: string[], quick: boolean): Promise<void> {
    return new Promise((resolve) => {
      if (!this.spinning) {
        this.setSymbols(data);
        resolve();
        return;
      }
      this.pending = { data, quick, resolve };
    });
  }

  /** Shorten whatever is in flight: the pending landing becomes quick, a running landing speeds up. */
  quickStop(): void {
    if (this.pending) this.pending.quick = true;
    this.stepTween?.timeScale(3);
    this.landTween?.timeScale(3);
  }

  private land(): void {
    const p = this.pending!;
    this.pending = null;
    this.spinning = false;

    const finals: SymbolView[] = [];
    for (let r = 0; r < this.rows; r++) {
      const s = this.pool.acquire(dressSymbol(p.data[r] ?? randomFillerType()));
      s.y = this.yFor(r - this.rows - 1); // stacked above the feeder
      this.content.addChild(s);
      finals.push(s);
    }
    const old = this.symbols;
    const travel = (this.rows + 1) * SYMBOL_H;

    this.landTween = gsap.to(this.content, {
      y: travel,
      duration: p.quick ? STOP_QUICK_S : STOP_S,
      ease: "back.out(0.6)",
      onComplete: () => {
        this.landTween = null;
        this.content.y = 0;
        for (const s of old) this.pool.release(s);
        finals.forEach((s, r) => {
          s.y = this.yFor(r);
          s.land();
        });
        const feeder = this.pool.acquire(randomFillerType());
        feeder.y = this.yFor(-1);
        this.content.addChild(feeder);
        this.symbols = [feeder, ...finals];
        p.resolve();
      },
    });
  }
}
