/**
 * StateFreeSpinsOutro — the free spins have been played: settle from the
 * response (it already carries the whole round's win and the new balance),
 * the outlaw rides off with the loot while the free spins win counts up,
 * wait for the tap (auto-continues under autoplay / turbo), back to the
 * saloon and Idle.
 */
import gsap from "gsap";
import type { State } from "../StateMachine";
import { S } from "../StateMachine";
import type GameContext from "../GameContext";
import { SFX } from "../../resources/sounds";
import TapWait from "./TapWait";

const AUTO_CONTINUE_S = 3;
const MUSIC_FADE_S = 1;

export default class StateFreeSpinsOutro implements State {
  private exited = false;
  private readonly tap: TapWait;
  private fanfare: gsap.core.Tween | null = null;
  /** A tap while the total is still counting jumps the count; the next tap continues. */
  private readonly onSkip = (): void => this.ctx.totalWin.skip();

  constructor(private ctx: GameContext) {
    this.tap = new TapWait(ctx.ui);
  }

  async enter(): Promise<void> {
    const ctx = this.ctx;
    this.exited = false;
    const data = ctx.response;
    const baseWin = Math.min(ctx.round?.spinWin ?? 0, data?.roundWin ?? 0);
    // The round is capped at maxWin x bet: what the free spins really added is roundWin − base.
    const fsWin = Math.max(0, (data?.roundWin ?? 0) - baseWin);

    ctx.ui.setMode("spinning");
    if (data) {
      ctx.reconcile(data);
      ctx.setWin(data.roundWin);
    }
    ctx.audio.setMusic(null, MUSIC_FADE_S);
    this.fanfare = gsap.delayedCall(MUSIC_FADE_S * 0.5, () => {
      this.fanfare = null;
      ctx.audio.play(SFX.totalWin);
    });

    ctx.ui.on("screenTap", this.onSkip);
    ctx.ui.on("stop", this.onSkip);
    await ctx.totalWin.show(fsWin);
    ctx.ui.off("screenTap", this.onSkip);
    ctx.ui.off("stop", this.onSkip);
    if (this.exited) return;

    await this.tap.wait(ctx.autoplay.active || ctx.turbo ? AUTO_CONTINUE_S : null);
    if (this.exited) return;

    ctx.leaveFreeSpins();
    ctx.freeSpins = null;
    await ctx.totalWin.hide();
    if (this.exited) return;

    ctx.fsm.go(S.Idle);
  }

  exit(): void {
    this.exited = true;
    this.tap.cancel();
    this.fanfare?.kill();
    this.fanfare = null;
    this.ctx.ui.off("screenTap", this.onSkip);
    this.ctx.ui.off("stop", this.onSkip);
    this.ctx.totalWin.hideNow();
  }
}
