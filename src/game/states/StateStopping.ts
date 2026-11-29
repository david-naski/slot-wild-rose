/**
 * StateStopping — the outcome is known: land the base spin's `panelStart`
 * (seeds and all) reel by reel (quick stop lands them together). → Expand.
 */
import { S } from "../StateMachine";
import RoundState from "./RoundState";

export default class StateStopping extends RoundState {
  protected async run(): Promise<void> {
    const ctx = this.ctx;
    const round = ctx.round;
    if (!round) {
      ctx.fsm.go(S.RoundEnd); // defensive — never strand the flow on a malformed transition
      return;
    }

    await ctx.panel.stopReels(round.spin.panelStart);
    if (this.exited) return;

    ctx.lastPanel = round.spin.panelFinal;
    ctx.fsm.go(S.Expand);
  }
}
