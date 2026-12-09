/**
 * StateScatters — 3+ banks started the free spins: every bank in view glows
 * and bounces twice. Skipped when the round
 * carries no free spins (scatters that started nothing are just symbols).
 * → RoundEnd.
 */
import { S } from "../StateMachine";
import RoundState from "./RoundState";
import { SFX } from "../../resources/sounds";
import { SCATTER_SYMBOL } from "../../features/game";
import type { Coordinate } from "../../server/types";

export default class StateScatters extends RoundState {
  protected async run(): Promise<void> {
    const ctx = this.ctx;
    const panel = ctx.panel;
    const round = ctx.round;
    if (!round || !ctx.freeSpins) {
      ctx.fsm.go(S.RoundEnd);
      return;
    }

    const scatters: Coordinate[] = [];
    round.spin.panelStart.forEach((column, reel) => column.forEach((symbol, row) => symbol === SCATTER_SYMBOL && scatters.push({ reel, row })));
    if (scatters.length) {
      panel.spotlight(scatters);
      ctx.audio.play(SFX.freeSpinPopup);
      await Promise.all(scatters.map((s) => panel.symbolAt(s)?.playMatch(panel.isQuick)));
      if (this.exited) return;
      await Promise.all(scatters.map((s) => panel.symbolAt(s)?.playMatch(panel.isQuick)));
      if (this.exited) return;
      panel.clearSpotlight();
    }

    ctx.fsm.go(S.RoundEnd);
  }

  protected override cleanup(): void {
    this.ctx.panel.clearSpotlight();
  }
}
