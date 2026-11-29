/**
 * StateWin — the payline wins light up together (the duel strips on them
 * flare), Wild Rose draws and fires, then the BASE spin's win gets its
 * celebration, tiered by win / bet. A free spins win is celebrated at its own
 * outro. Skipped when the base spin paid nothing. → Scatters.
 */
import { S } from "../StateMachine";
import RoundState from "./RoundState";

export default class StateWin extends RoundState {
  protected async run(): Promise<void> {
    const ctx = this.ctx;
    const data = ctx.response;
    const round = ctx.round;
    if (!data || !round) {
      ctx.fsm.go(S.RoundEnd);
      return;
    }

    const lines = round.spin.lines;
    const baseWin = Math.min(round.spinWin, data.roundWin);
    if (lines.length) {
      const multiple = baseWin / ctx.bet;
      if (ctx.roseAllowed && multiple >= 2) void ctx.rose.shoot(multiple >= 30 ? 3 : multiple >= 10 ? 2 : 1);
      await ctx.panel.showWins(lines);
      if (this.exited) return;
    }

    if (baseWin > 0) {
      ctx.setWin(baseWin);
      await ctx.winPresenter.show(baseWin, baseWin / ctx.bet);
      if (this.exited) return;
    }

    ctx.fsm.go(S.Scatters);
  }

  protected override cleanup(): void {
    this.ctx.panel.clearSpotlight();
  }
}
