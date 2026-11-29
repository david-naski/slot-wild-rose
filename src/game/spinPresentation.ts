/**
 * The parts of presenting ONE spin that the base game and the free spins
 * share, after the reels have landed on `panelStart`:
 *
 *   playExpansions  every NEW seed (W<k>_1) opens its reel into the duel: two
 *                   multipliers face off, the winner's stays; a HELD reel
 *                   (free spins, `sticky`) only shows a lift of its multiplier.
 *   playExtraWilds  the Wanted-poster wilds drop onto their cells.
 *
 * Pure sequencing over views; `alive()` is the calling state's
 * `!this.exited`, checked after every await.
 */
import type GameContext from "./GameContext";
import type { Spin } from "../server/types";
import type { ExpandedVariant } from "../panel/ExpandedReelView";

export async function playExpansions(ctx: GameContext, spin: Spin, variant: ExpandedVariant, alive: () => boolean): Promise<void> {
  const panel = ctx.panel;
  const fresh = spin.expanding.filter((e) => !e.sticky);
  if (fresh.length) {
    // the seeds flare first, together
    const seeds = fresh.map((e) => ({ reel: e.reel, row: Math.max(0, spin.panelStart[e.reel]?.findIndex((s) => /^W\d_1$/.test(s)) ?? 0) }));
    panel.spotlight(seeds);
    await Promise.all(seeds.map((c) => panel.symbolAt(c)?.playMatch(panel.isQuick)));
    panel.clearSpotlight();
    if (!alive()) return;
    for (let i = 0; i < fresh.length; i++) {
      await panel.expandReel(fresh[i].reel, seeds[i].row, fresh[i].multiplier, variant);
      if (!alive()) return;
      await panel.waitQuick(0.15);
      if (!alive()) return;
    }
  }
  // held reels: turn orange (free spins) and take any lift
  for (const e of spin.expanding.filter((x) => x.sticky)) {
    panel.setVariant(e.reel, variant);
    await panel.liftReel(e.reel, e.multiplier);
    if (!alive()) return;
  }
  // a fresh reel can lift the reels it joins in the same spin
  for (const e of fresh) {
    await panel.liftReel(e.reel, e.multiplier);
    if (!alive()) return;
  }
}

export async function playExtraWilds(ctx: GameContext, spin: Spin, alive: () => boolean): Promise<void> {
  const panel = ctx.panel;
  for (const c of spin.extraWilds) {
    await panel.dropWild(c);
    if (!alive()) return;
    await panel.waitQuick(0.08);
    if (!alive()) return;
  }
}

/** Reels held from the last free spin (they keep their duel and do not spin). */
export function heldReels(ctx: GameContext): Set<number> {
  const held = new Set<number>();
  for (let r = 0; r < 5; r++) if (ctx.panel.isExpanded(r)) held.add(r);
  return held;
}
