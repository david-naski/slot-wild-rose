/**
 * Wire types — mirror what the wild-rose engine sends
 * (C:\Projects\engine\src\engines\wild-rose\engine.ts). Keep in sync.
 *
 * Money (`win`, `roundWin`, `totalWin`, `balance`, `spinWin`, a line's `win`)
 * is currency. Panels are `panel[reel][row]`, symbol ids:
 *   H1-H4 L1-L5 · W wild · SC scatter · W<k>_1 the expanding seed on reel k
 *   (a held reel in free spins arrives as five of them) · W_<n> a cell of an
 *   expanded reel with multiplier n.
 *
 * Single call: `bocSubSpins[0]` is the base spin; `bocSubSpins[1]`, when
 * present, is the free spins round with every spin already played.
 */

export const GameState = {
  MAIN: "MAIN",
} as const;

export type Coordinate = { reel: number; row: number };

export interface Expanding {
  reel: number;
  /** W_<n> */
  symbol: string;
  multiplier: number;
  /** Held from an earlier free spin. */
  sticky: boolean;
}

export interface LineWin {
  /** 1-based payline number, as a string. */
  line: string;
  symbol: string;
  count: number;
  coordinates: Coordinate[];
  /** Paytable pay in bets (before the multiplier). */
  pay: number;
  /** Sum of the expanded multipliers on the line (1 = none). */
  multiplier: number;
  /** Currency. */
  win: number;
}

export interface Spin {
  /** What the reels land on (seeds included). */
  panelStart: string[][];
  /** Seeds expanded with their multipliers. */
  panelExpanded: string[][];
  /** + the extra wilds: what the lines were paid on. */
  panelFinal: string[][];
  expanding: Expanding[];
  extraWilds: Coordinate[];
  lines: LineWin[];
  /** Currency. */
  win: number;
  /** Base spin: the expanding wild feature triggered. */
  featureTriggered: boolean;
  /** Free spins: spins left BEFORE this one. */
  freeSpinsLeft: number;
}

export interface BaseSubResult {
  kind: "base";
  mode: string;
  spinWin: number;
  spin: Spin;
}

export interface FreeSpinsSubResult {
  kind: "freespins";
  bought: boolean;
  spins: number;
  /** Sum of the spins' wins (currency, uncapped). */
  spinWin: number;
  spinsList: Spin[];
}

export type SubResult = BaseSubResult | FreeSpinsSubResult;

export type Paytable = Record<string, number[]>;
export type RigEntry = { panel: string[][] };

export interface InitResponse {
  gameId: string;
  playerId: string;
  balance: number;
  bet: number;
  bets: number[];
  state: string;
  currencyCode: string;
  maxWin: number;
  panel: string[][];
  panelNew: string[][];
  paylines?: number[][];
  paytable: Paytable;
  rigData?: Record<string, RigEntry>;
  wildSymbol?: string;
}

export interface SpinResponse {
  roundId?: string;
  panel: string[][];
  panelNew: string[][];
  balance: number;
  /** The whole round's win, capped at maxWin × bet (currency). */
  roundWin: number;
  totalWin: number;
  odd: number;
  state: string;
  capped?: boolean;
  freespins?: number;
  bocSubSpins?: SubResult[];
}

const EMPTY_SPIN = (panel: string[][]): Spin => ({
  panelStart: panel,
  panelExpanded: panel,
  panelFinal: panel,
  expanding: [],
  extraWilds: [],
  lines: [],
  win: 0,
  featureTriggered: false,
  freeSpinsLeft: 0,
});

/** The base sub-result of a spin response, tolerant of a missing/odd payload. */
export function baseOf(data: SpinResponse): BaseSubResult {
  const sub = data.bocSubSpins?.find((s): s is BaseSubResult => s.kind === "base");
  return sub ?? { kind: "base", mode: "main", spinWin: data.roundWin, spin: EMPTY_SPIN(data.panel) };
}

/** The free spins this round played, if any. */
export function freeSpinsOf(data: SpinResponse | null): FreeSpinsSubResult | null {
  return data?.bocSubSpins?.find((s): s is FreeSpinsSubResult => s.kind === "freespins") ?? null;
}

/** 0-based payline index of a line win. */
export function paylineIndex(w: LineWin): number {
  return Number(w.line) - 1;
}
