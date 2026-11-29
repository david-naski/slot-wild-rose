/**
 * Round history — what one round of THIS game is. The wire shapes and the
 * grouping loop live in @naskistudios/slot-kit.
 *
 * Single-call engine: every stored /spin row is a whole round (free spins are
 * played inside its row), so a row is a round and only its price tells a plain
 * spin from an Ante Bet or a buy. (Free Spins and Power Spin both cost 100x:
 * a replay of either is requested as the stored answer anyway.)
 */
import { groupRows, near, priceOf, type HistoryRound, type HistoryRow, type RoundDetail as KitRoundDetail } from "@naskistudios/slot-kit";
import { ANTE_BET_COST, BUYS, MODE_ANTE, buyMode } from "../features/game";
import type { SpinResponse } from "./types";

export type { HistoryPage, HistoryRound, HistoryRow } from "@naskistudios/slot-kit";
export type RoundDetail = KitRoundDetail<SpinResponse>;

/** Groups a /history page (newest first) into rounds, newest first. */
export function groupRounds(rows: HistoryRow[]): HistoryRound[] {
  return groupRows(rows, {
    opens: () => true,
    open: (row) => {
      const price = priceOf(row);
      const buy = BUYS.find((b) => near(price, row.bet * b.cost));
      const ante = near(price, row.bet * ANTE_BET_COST);
      return {
        ids: [],
        createdAt: row.createdAt,
        bet: row.bet,
        price,
        win: row.roundWin,
        mode: buy ? buyMode(buy.key) : ante ? MODE_ANTE : null,
        hasBonus: false,
        complete: true,
        kind: buy ? (buy.cost === 100 ? "Buy (100x)" : buy.title) : ante ? "Ante Bet" : "Spin",
      };
    },
    extend: () => undefined,
  });
}
