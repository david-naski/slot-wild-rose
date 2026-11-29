/**
 * StateExpand — the expanding wild feature of the base spin: every VS seed
 * opens its reel into the duel and the shootout settles its multiplier; then,
 * when the duel reels won nothing, the extra Wanted-poster wilds drop in.
 * Skipped when the spin had neither. → Win.
 */
import { S } from "../StateMachine";
import RoundState from "./RoundState";
import { playExpansions, playExtraWilds } from "../spinPresentation";

export default class StateExpand extends RoundState {
  protected async run(): Promise<void> {
    const ctx = this.ctx;
    const spin = ctx.round?.spin;
    if (!spin) {
      ctx.fsm.go(S.RoundEnd);
      return;
    }
    const alive = (): boolean => !this.exited;
    if (spin.expanding.length) {
      await playExpansions(ctx, spin, "RED", alive);
      if (this.exited) return;
    }
    if (spin.extraWilds.length) {
      await ctx.panel.waitQuick(0.25);
      if (this.exited) return;
      await playExtraWilds(ctx, spin, alive);
      if (this.exited) return;
    }
    ctx.fsm.go(S.Win);
  }

  protected override cleanup(): void {
    this.ctx.panel.clearSpotlight();
  }
}
