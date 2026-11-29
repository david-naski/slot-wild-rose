/**
 * StateRoundEnd — the base spin has been presented.
 *
 *   no free spins  settle from the response (balance is the server's), keep
 *                  the winning lines cycling, → Idle
 *   free spins     show the balance WITHOUT the free spins win yet (it settles
 *                  at the outro, after they have been played), → FreeSpinsIntro
 */
import type { State } from "../StateMachine";
import { S } from "../StateMachine";
import type GameContext from "../GameContext";

export default class StateRoundEnd implements State {
  constructor(private ctx: GameContext) {}

  enter(): void {
    const ctx = this.ctx;
    const data = ctx.response;
    if (!data) {
      ctx.fsm.go(S.Idle);
      return;
    }
    const baseWin = Math.min(ctx.round?.spinWin ?? data.roundWin, data.roundWin);

    if (ctx.freeSpins?.spinsList.length) {
      ctx.displayBalance = Math.round((data.balance - (data.roundWin - baseWin)) * 100) / 100;
      ctx.updateUI();
      ctx.setWin(baseWin);
      ctx.fsm.go(S.FreeSpinsIntro);
      return;
    }

    ctx.reconcile(data);
    ctx.setWin(data.roundWin);
    const lines = ctx.round?.spin.lines ?? [];
    if (lines.length) ctx.panel.startWinLoop(lines, lines.map((w) => ctx.lineCaption(w)));
    ctx.fsm.go(S.Idle);
  }

  exit(): void {}
}
