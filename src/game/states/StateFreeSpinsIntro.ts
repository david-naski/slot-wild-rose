/**
 * StateFreeSpinsIntro — free spins were triggered (or bought): the wanted
 * poster "YOU WON 10 Free Spins" with the rule line, waits for the tap
 * (auto-continues under autoplay / turbo), then the scene turns to the
 * burning bank. → FreeSpinsPlay.
 */
import type { State } from "../StateMachine";
import { S } from "../StateMachine";
import type GameContext from "../GameContext";
import { SFX } from "../../resources/sounds";
import TapWait from "./TapWait";

const AUTO_CONTINUE_S = 3;

export default class StateFreeSpinsIntro implements State {
  private exited = false;
  private readonly tap: TapWait;

  constructor(private ctx: GameContext) {
    this.tap = new TapWait(ctx.ui);
  }

  async enter(): Promise<void> {
    const ctx = this.ctx;
    this.exited = false;
    const fs = ctx.freeSpins;
    if (!fs?.spinsList.length) {
      ctx.fsm.go(S.Idle); // defensive — never strand the flow on a malformed transition
      return;
    }

    // "spinning" keeps the spin button live as a continue button; side controls are hidden.
    ctx.ui.setBonusMode(true);
    ctx.ui.setMode("spinning");
    ctx.panel.stopWinLoop();
    ctx.audio.play(SFX.freeSpinPopup);
    await ctx.fsIntro.show("Every duel that lands stays for the rest of the free spins.\nA bigger multiplier lifts every duel on the reels.");
    if (this.exited) return;

    await this.tap.wait(ctx.autoplay.active || ctx.turbo ? AUTO_CONTINUE_S : null);
    if (this.exited) return;

    ctx.enterFreeSpins(fs.spinsList.length);
    await ctx.fsIntro.hide();
    if (this.exited) return;

    ctx.fsm.go(S.FreeSpinsPlay);
  }

  exit(): void {
    this.exited = true;
    this.tap.cancel();
    this.ctx.fsIntro.hideNow();
  }
}
