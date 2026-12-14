/**
 * GameContext — the shared blackboard every state reads/writes.
 *
 * Views + services are injected once (readonly); round runtime data is
 * mutable. States never talk to each other directly — they mutate the context
 * and transition via `ctx.fsm.go(...)`.
 *
 * Server-authoritative: balance and flow come from the engine.
 * `displayBalance` is display-only: optimistically debited when a paid round
 * starts and reconciled from the response at settle. Because a whole round
 * (free spins included) arrives in one response, the balance is held back by
 * the free spins win while they play and settled at their outro.
 */
import type { StateMachine } from "./StateMachine";
import { S } from "./StateMachine";
import type { Connector } from "../server/Connector";
import type { BaseSubResult, FreeSpinsSubResult, InitResponse, SpinResponse } from "../server/types";
import { GameState } from "../server/types";
import type { AudioManager } from "../resources/AudioManager";
import { MUSIC } from "../resources/sounds";
import { BONUS_BET_COST, BUYS, MODE_BONUS_BET, costOfMode } from "../features/game";
import { fmt } from "../util/format";
import type PanelView from "../panel/PanelView";
import type UIView from "../ui/UIView";
import type BackgroundView from "../views/BackgroundView";
import type LogoView from "../views/LogoView";
import type RoseView from "../views/RoseView";
import type FreeSpinsHud from "../views/FreeSpinsHud";
import type FxLayer from "../views/FxLayer";
import type WinPresenter from "../views/WinPresenter";
import type { FreeSpinsIntroView, TotalWinView } from "../views/BonusPopups";

export interface GameContextDeps {
  fsm: StateMachine;
  background: BackgroundView;
  panel: PanelView;
  logo: LogoView;
  rose: RoseView;
  hud: FreeSpinsHud;
  fx: FxLayer;
  winPresenter: WinPresenter;
  fsIntro: FreeSpinsIntroView;
  totalWin: TotalWinView;
  ui: UIView;
  connector: Connector;
  audio: AudioManager;
}

/** Autoplay session: `armed` is the count picked in the popup (-1 = ∞), `active` once the player pressed spin. */
export interface Autoplay {
  armed: number;
  remaining: number;
  active: boolean;
}

export default class GameContext {
  readonly fsm: StateMachine;
  readonly background: BackgroundView;
  readonly panel: PanelView;
  readonly logo: LogoView;
  /** Wild Rose beside the reels (draws on wins). */
  readonly rose: RoseView;
  readonly hud: FreeSpinsHud;
  readonly fx: FxLayer;
  readonly winPresenter: WinPresenter;
  readonly fsIntro: FreeSpinsIntroView;
  readonly totalWin: TotalWinView;
  readonly ui: UIView;
  readonly connector: Connector;
  readonly audio: AudioManager;

  /** /init payload (set once by StateBoot). */
  initData: InitResponse | null = null;
  /** The spin payload currently being / last presented. */
  response: SpinResponse | null = null;
  /** The base sub-result of `response`. */
  round: BaseSubResult | null = null;
  /** The free spins of `response` (null when the round has none). */
  freeSpins: FreeSpinsSubResult | null = null;
  /** The engine session state as of the last response (or /init). */
  serverState: string = GameState.MAIN;
  /** What the reels last landed on — where they return to when a spin request fails. */
  lastPanel: string[][] = [];

  displayBalance = 0;
  bet = 1;
  bets: number[] = [1];

  autoplay: Autoplay = { armed: 0, remaining: 0, active: false };
  /** Turbo toggle: every spin quick-stops from its start. */
  turbo = false;
  /** Bonus Bet toggle: base spins are requested in mode "bet" and cost 1.5x. */
  goldenBet = false;
  /** One-shot request mode for the NEXT spin (a rig key or a buy); consumed by StateSpinning. */
  mode: string | null = null;
  /**
   * The bought feature (a buy card's mode) that every spin plays while slot-kit settings `resetFeature` is false:
   * picked in the Bonus Buy popup, kept until the player turns it off on the spin button's tag or picks another one.
   */
  activeFeature: string | null = null;

  /** The logo shows in the base game where the layout has room for it. */
  logoAllowed = true;
  /** Wild Rose stands beside the reels where the layout has room for her. */
  roseAllowed = true;
  /** Free spins are being played. */
  inFreeSpins = false;

  constructor(deps: GameContextDeps) {
    this.fsm = deps.fsm;
    this.background = deps.background;
    this.panel = deps.panel;
    this.logo = deps.logo;
    this.rose = deps.rose;
    this.hud = deps.hud;
    this.fx = deps.fx;
    this.winPresenter = deps.winPresenter;
    this.fsIntro = deps.fsIntro;
    this.totalWin = deps.totalWin;
    this.ui = deps.ui;
    this.ui.on("featureCancelled", () => {
      this.activeFeature = null;
      this.updateUI();
    });
    this.connector = deps.connector;
    this.audio = deps.audio;
  }

  // ── request modes / prices ────────────────────────────────────────────────

  /** The mode the next base spin will be requested with, WITHOUT consuming the one-shot. */
  get nextMode(): string | null {
    return this.mode ?? this.activeFeature ?? (this.goldenBet ? MODE_BONUS_BET : null);
  }

  /** What a round in `mode` costs at the current bet (display debit + affordability check). */
  costOf(mode: string | null): number {
    return costOfMode(mode) * this.bet;
  }

  canAfford(mode: string | null): boolean {
    return this.displayBalance >= this.costOf(mode);
  }

  /** A bet-multiple value as money at the current bet, formatted like the UI win readout. */
  amountText(value: number): string {
    return fmt(value * this.bet);
  }

  // ── UI ────────────────────────────────────────────────────────────────────

  /** THE single UI refresh point — balance, bet and price tags from context. */
  updateUI(): void {
    this.ui.setBalance(this.displayBalance);
    this.ui.setBet(this.bet);
    this.ui.setCosts(BONUS_BET_COST * this.bet, BUYS[0].cost * this.bet);
    this.ui.setGoldenBet(this.goldenBet);
    this.ui.setActiveFeature(this.activeFeature, this.activeFeature ? this.costOf(this.activeFeature) : 0);
  }

  /** Show a win amount on the UI bar (0 clears it). */
  setWin(amount: number): void {
    this.ui.setWin(amount);
  }

  /** Server-authoritative settle: take balance/state from the response. */
  reconcile(data: SpinResponse): void {
    this.displayBalance = data.balance;
    this.serverState = data.state;
    this.updateUI();
  }

  // ── replay of a past round ───────────────────────────────────────────────

  /** What the live game looked like before a replay took over the display; null when not replaying. */
  private replaySaved: { balance: number; bet: number; goldenBet: boolean; activeFeature: string | null; serverState: string } | null = null;

  get replaying(): boolean {
    return this.replaySaved !== null;
  }

  /**
   * Plays a stored round through the normal flow: the connector hands out its
   * stored answer instead of calling the engine. Only the display changes;
   * endReplay() puts the live values back. Call from Idle only.
   */
  startReplay(responses: SpinResponse[], bet: number, mode: string | null): void {
    if (this.replaySaved || !responses.length) return;
    this.cancelAutoplay();
    this.replaySaved = { balance: this.displayBalance, bet: this.bet, goldenBet: this.goldenBet, activeFeature: this.activeFeature, serverState: this.serverState };
    this.bet = bet;
    this.goldenBet = false;
    this.activeFeature = null;
    this.displayBalance = responses[0].balance - responses[0].roundWin + costOfMode(mode) * bet; // balance before that round
    this.connector.beginReplay(responses);
    this.mode = mode;
    this.fsm.go(S.Spinning);
  }

  /** Back to the live game. Safe to call when no replay is running. */
  endReplay(): void {
    const saved = this.replaySaved;
    if (!saved) return;
    this.replaySaved = null;
    this.connector.endReplay();
    this.displayBalance = saved.balance;
    this.bet = saved.bet;
    this.goldenBet = saved.goldenBet;
    this.activeFeature = saved.activeFeature;
    this.serverState = saved.serverState;
    this.panel.stopWinLoop();
    this.setWin(0);
    this.onReplayEnded?.();
  }

  onReplayEnded: (() => void) | null = null;

  cancelAutoplay(): void {
    this.autoplay = { armed: 0, remaining: 0, active: false };
    this.ui.setAutoplayCount(null);
  }

  showError(message: string, seconds?: number): void {
    this.ui.showError(message, seconds);
  }

  hideError(): void {
    this.ui.hideError();
  }

  /** Fast-forward whatever the current round is presenting (reels, waits, win celebration). */
  quickStop(): void {
    this.panel.quickStop();
    this.winPresenter.skip();
  }

  // ── free spins scenery ────────────────────────────────────────────────────

  /** The burning bank, the free spins sign instead of the logo, the bonus music. Idempotent. */
  enterFreeSpins(total: number): void {
    if (this.inFreeSpins) return;
    this.inFreeSpins = true;
    this.panel.stopWinLoop();
    this.panel.clearExpanded();
    this.logo.visible = false;
    this.hud.setRemaining(total);
    this.hud.show(true);
    this.background.setBonus(true);
    this.audio.setMusic(MUSIC.bonus);
    this.ui.setBonusMode(true);
  }

  /** Back to the saloon. */
  leaveFreeSpins(): void {
    this.inFreeSpins = false;
    this.panel.clearExpanded();
    // back on the base spin's result (the held reels' seeds must not stay behind)
    this.panel.setPanel(this.lastPanel);
    this.hud.show(false);
    this.logo.visible = this.logoAllowed;
    this.background.setBonus(false);
    this.audio.setMusic(MUSIC.main);
    this.ui.setBonusMode(false);
  }

  /** "Line 5 pays 1.50" (+ the multiplier when the line ran through expanded reels). */
  lineCaption(line: { line: string; win: number; multiplier: number }): string {
    return `Line ${line.line} pays ${fmt(line.win)}${line.multiplier > 1 ? `  (x${line.multiplier})` : ""}`;
  }
}
