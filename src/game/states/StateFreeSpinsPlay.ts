/**
 * StateFreeSpinsPlay — plays the whole free spins round back from the
 * server's `spinsList` (the engine already played it; no request is made
 * here). One loop, one spin per entry, every await followed by an `exited`
 * check. → FreeSpinsOutro.
 *
 * One free spin:
 *   the reels turn — a HELD reel (its duel landed in an earlier free spin)
 *   does not turn, its orange duel stays; the reels land on `panelStart`;
 *   new seeds open into duels (orange: they will stay), held reels show any
 *   lift of their multiplier; extra wilds drop; the lines light up; the win
 *   is added to the sign. Wins of 10x and up get their banner.
 *
 * The running win is the sum of the engine's spin wins; the outro settles
 * from the response (capped), so the sign can never disagree with the balance.
 * Stop button / a tap quick-stops the current spin; turbo quick-stops every spin.
 */
import type { State } from "../StateMachine";
import { S } from "../StateMachine";
import type GameContext from "../GameContext";
import { SFX } from "../../resources/sounds";
import { wait } from "../../util/timing";
import { heldReels, playExpansions, playExtraWilds } from "../spinPresentation";

const SPIN_S = 0.45;
const BEAT_S = 0.55;
const BEAT_QUICK_S = 0.15;

export default class StateFreeSpinsPlay implements State {
  private exited = false;

  private readonly onStopButton = (): void => {
    if (this.ctx.autoplay.active) this.ctx.cancelAutoplay();
    this.ctx.quickStop();
  };

  private readonly onScreenTap = (): void => {
    this.ctx.quickStop();
  };

  constructor(private ctx: GameContext) {}

  async enter(): Promise<void> {
    const ctx = this.ctx;
    this.exited = false;
    const fs = ctx.freeSpins;
    if (!fs?.spinsList.length) {
      ctx.fsm.go(S.FreeSpinsOutro);
      return;
    }
    ctx.ui.setBonusMode(true);
    ctx.ui.setMode("spinning");
    ctx.ui.on("stop", this.onStopButton);
    ctx.ui.on("screenTap", this.onScreenTap);
    ctx.enterFreeSpins(fs.spinsList.length);

    try {
      await this.play();
    } catch (err) {
      console.error("free spins presentation failed:", err);
    }
    if (this.exited) return;
    ctx.fsm.go(S.FreeSpinsOutro);
  }

  private async play(): Promise<void> {
    const ctx = this.ctx;
    const panel = ctx.panel;
    const list = ctx.freeSpins!.spinsList;
    const alive = (): boolean => !this.exited;
    let total = 0;
    const baseWin = Math.min(ctx.round?.spinWin ?? 0, ctx.response?.roundWin ?? 0);

    for (let i = 0; i < list.length; i++) {
      if (this.exited) return;
      const spin = list[i];
      // the counter counts down as each spin starts (the last spin plays at 0)
      ctx.hud.setRemaining(list.length - i - 1);
      ctx.audio.play(SFX.freeSpinCounterDecrease);

      panel.beginSpin(heldReels(ctx));
      if (ctx.turbo) panel.quickStop();
      await panel.waitQuick(SPIN_S);
      if (this.exited) return;
      await panel.stopReels(spin.panelStart);
      if (this.exited) return;

      await playExpansions(ctx, spin, "ORANGE", alive);
      if (this.exited) return;
      if (spin.extraWilds.length) {
        await panel.waitQuick(0.2);
        if (this.exited) return;
        await playExtraWilds(ctx, spin, alive);
        if (this.exited) return;
      }

      if (spin.lines.length) {
        const multiple = spin.win / ctx.bet;
        if (ctx.roseAllowed && multiple >= 2) void ctx.rose.shoot(multiple >= 10 ? 2 : 1);
        await panel.showWins(spin.lines);
        if (this.exited) return;
      }
      if (spin.win > 0) {
        total = Math.round((total + spin.win) * 100) / 100;
        ctx.setWin(Math.round((baseWin + total) * 100) / 100);
        if (spin.win / ctx.bet >= 10) {
          await ctx.winPresenter.show(spin.win, spin.win / ctx.bet);
          if (this.exited) return;
        }
      }
      await wait(panel.isQuick ? BEAT_QUICK_S : BEAT_S);
    }
    await wait(0.5);
  }

  exit(): void {
    this.exited = true;
    this.ctx.ui.off("stop", this.onStopButton);
    this.ctx.ui.off("screenTap", this.onScreenTap);
    this.ctx.panel.clearSpotlight();
  }
}
