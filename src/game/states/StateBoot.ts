/**
 * StateBoot — one-shot: lock the UI, `await /init`, seed everything
 * display-side from it, start the music, → Idle. A failed /init shows a
 * visible error with the engine URL instead of hanging.
 *
 * A round is one request, so there is nothing to resume: boot always lands
 * in the base game.
 */
import type { State } from "../StateMachine";
import { S } from "../StateMachine";
import type GameContext from "../GameContext";
import { GameState } from "../../server/types";
import { setCurrency } from "../../util/format";
import { MUSIC } from "../../resources/sounds";
import { setPaylines } from "../../panel/PaylineView";
import { BUYS, REELS, ROWS, buyMode, randomFillerType, type BuyKey } from "../../features/game";
import type { Texture } from "pixi.js";
import { theme } from "../../resources/assets";

const BUY_CARD: Record<BuyKey, { tint: number; image: () => Texture }> = {
  FS_3SC: { tint: 0xe0a020, image: () => theme("SC") },
  FS_POWER: { tint: 0xff7a1a, image: () => theme("EXP_ORANGE_VS") },
  POWER_SPIN: { tint: 0xd8322a, image: () => theme("WE") },
};

export default class StateBoot implements State {
  private exited = false;

  constructor(private ctx: GameContext) {}

  async enter(): Promise<void> {
    const ctx = this.ctx;
    this.exited = false;
    ctx.ui.setMode("locked");
    ctx.hideError();

    let data;
    try {
      data = await ctx.connector.init();
    } catch (err) {
      console.error("/init failed:", err);
      if (this.exited) return;
      ctx.showError(
        `Could not reach the game server at ${ctx.connector.baseUrl}.\n` +
          `Start the engine, or add ?engine=<url> to the address and reload.`,
      );
      return; // stopped on purpose — a visible error beats a silent hang
    }
    if (this.exited) return;

    ctx.initData = data;
    setCurrency(data.currencyCode);
    setPaylines(data.paylines ?? []);
    ctx.displayBalance = data.balance;
    ctx.bets = data.bets?.length ? [...data.bets] : [data.bet];
    ctx.bet = ctx.bets.includes(data.bet) ? data.bet : ctx.bets[0];
    ctx.serverState = data.state ?? GameState.MAIN;

    // The engine ships a non-winning initPanel; fall back to random pay symbols.
    ctx.lastPanel =
      data.panel?.length === REELS ? data.panel : Array.from({ length: REELS }, () => Array.from({ length: ROWS }, randomFillerType));
    ctx.panel.setPanel(ctx.lastPanel);

    ctx.ui.setup(
      ctx.bets,
      ctx.bet,
      Object.keys(data.rigData ?? {}),
      BUYS.map((b) => ({ value: buyMode(b.key), label: b.title, blurb: b.blurb, cost: b.cost, ...BUY_CARD[b.key] })),
    );
    ctx.setWin(0);
    ctx.updateUI();
    ctx.audio.setMusic(MUSIC.main);
    ctx.fsm.go(S.Idle);
  }

  exit(): void {
    this.exited = true;
  }
}
