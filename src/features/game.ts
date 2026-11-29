/**
 * Wild Rose — the rules the client needs to PRESENT (never to decide).
 *
 * The engine (C:\Projects\engine\src\engines\wild-rose, numbers from the
 * provider definition engine_<rtp>.json) is authoritative for every outcome.
 * This file names symbols and mirrors the few config numbers /init does not
 * carry (mode prices, free spins count, max win) for labels and rules text.
 *
 * The game: 5x5, 15 fixed lines, plus
 *   EXPANDING WILD  a "VS" seed (W<k>_1) lands on reel k, the duel takes the
 *                   whole reel: two multipliers face off and the winner's reads
 *                   on the reel (x2..x100). A line through expanded reels is multiplied by
 *                   the SUM of their multipliers.
 *   EXTRA WILDS     when the expanded reels win nothing, 0-5 Wanted-poster
 *                   wilds land on the other reels and the lines pay again.
 *   FREE SPINS      3+ bank scatters = 10 free spins. Expanded reels are
 *                   STICKY for the rest of the round; a bigger new multiplier
 *                   lifts every held reel to it.
 *   ANTE BET        1.5x the bet (the kit's "GOLDEN BET" toggle).
 *   BUYS            Free Spins 100x · Power Free Spins 200x · Power Spin 100x.
 *
 * Wire protocol: single call. One /spin = the whole round in `bocSubSpins`.
 */

export const GAME_TITLE = "Wild Rose";
export const REELS = 5;
export const ROWS = 5;

export const WILD_SYMBOL = "W";
export const SCATTER_SYMBOL = "SC";
/** Sprite of the expanding-wild seed ("VS" crossed guns). */
export const SEED_ART = "WE";
/** Cells hidden under an expanded reel (its art covers them). */
export const COVERED = "COVERED";

export const HIGH_SYMBOLS = ["H1", "H2", "H3", "H4"] as const;
export const LOW_SYMBOLS = ["L1", "L2", "L3", "L4", "L5"] as const;
export const PAY_SYMBOLS: readonly string[] = [...HIGH_SYMBOLS, ...LOW_SYMBOLS];

export const SYMBOL_NAMES: Record<string, string> = {
  H1: "Money Bags",
  H2: "Dynamite",
  H3: "Sheriff Star",
  H4: "Old Whiskey",
  L1: "A",
  L2: "K",
  L3: "Q",
  L4: "J",
  L5: "10",
  W: "Wild (Wanted Poster)",
  SC: "Bank (Scatter)",
  WE: "Duel (Expanding Wild)",
};

/** `W3_1` → the seed of reel 3 (0-based 2). */
export function isSeed(s: string): boolean {
  return /^W\d_1$/.test(s);
}
/** `W_12` → an expanded cell with multiplier 12. */
export function isExpandedCell(s: string): boolean {
  return /^W_\d+$/.test(s);
}

/** Engine id → what a reel cell draws. */
export function dressSymbol(s: string): string {
  if (isSeed(s)) return SEED_ART;
  if (isExpandedCell(s)) return COVERED;
  return s;
}

/** Reels cycle these while spinning — never a wild, scatter or seed (no teasing). */
export function randomFillerType(): string {
  return PAY_SYMBOLS[Math.floor(Math.random() * PAY_SYMBOLS.length)];
}

// ── config mirrors (/init does not carry these) ──────────────────────────────
export const FREE_SPINS = 10;
/** Engine price of mode "bet". */
export const ANTE_BET_COST = 1.5;
export const MAX_WIN_MULTIPLIER = 20000;
/** config.json rtp_config.static_rtps["960"].main.rtp. Display only. */
export const THEORETICAL_RTP = 0.966;

export type BuyKey = "FS_3SC" | "FS_POWER" | "POWER_SPIN";
export interface BuyMeta {
  key: BuyKey;
  title: string;
  cost: number;
  blurb: string;
}
export const BUYS: readonly BuyMeta[] = [
  { key: "FS_3SC", title: "Free Spins", cost: 100, blurb: "Starts the 10 free spins." },
  { key: "FS_POWER", title: "Power Free Spins", cost: 200, blurb: "10 free spins with stronger expanding wilds." },
  { key: "POWER_SPIN", title: "Power Spin", cost: 100, blurb: "One spin with the expanding wild guaranteed, on stronger reels and multipliers." },
];

// ── request modes (sent in the `rig` field of /spin) ─────────────────────────
export const MODE_ANTE = "bet";
export function buyMode(key: BuyKey): string {
  return `buy:${key}`;
}
export function buyOf(mode: string | null): BuyMeta | null {
  if (mode === "buy") return BUYS[0];
  return BUYS.find((b) => buyMode(b.key) === mode) ?? null;
}
/** What one round requested with `mode` costs, in bets. Rig cheats cost a normal bet. */
export function costOfMode(mode: string | null): number {
  const buy = buyOf(mode);
  if (buy) return buy.cost;
  if (mode === MODE_ANTE) return ANTE_BET_COST;
  return 1;
}

export function multLabel(m: number): string {
  return `x${m}`;
}

/** The engine's expanded-wild multipliers (W_2 … W_100), in order. Presentation only. */
export const MULTIPLIERS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 20, 25, 30, 50, 100];

/**
 * The duel's losing multiplier: a plausible rival of `final` (a few rungs of
 * the ladder away, never equal). Cosmetic — the engine already decided `final`.
 */
export function decoyMultiplier(final: number): number {
  const i = MULTIPLIERS.indexOf(final);
  const pool = i < 0 ? MULTIPLIERS.filter((m) => m !== final) : MULTIPLIERS.filter((_, j) => j !== i && Math.abs(j - i) <= 3);
  return pool[Math.floor(Math.random() * pool.length)] ?? (final === 2 ? 3 : 2);
}
