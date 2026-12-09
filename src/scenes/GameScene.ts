/**
 * GameScene — the game itself. Builds the scene graph, wires the GameContext,
 * registers the flow states and starts at Boot. Nothing in here reacts to
 * gameplay: the flow lives entirely in `game/states/*`.
 *
 * The only listeners it owns are the state-independent ones: the turbo
 * toggle, the info popup and the layout.
 *
 *   Boot → Idle ─► Spinning ─► Stopping ─► Expand ─► Win ─► Scatters ─► RoundEnd ─► Idle
 *                                                                        │ round has free spins
 *                                  FreeSpinsIntro ─► FreeSpinsPlay ─► FreeSpinsOutro ─► Idle
 */
import * as PIXI from "pixi.js";
import { Connector } from "../server/Connector";
import { audio } from "../resources/AudioManager";
import type { Layout } from "../util/Layout";
import { THEORETICAL_RTP } from "../features/game";
import PanelView, { PANEL_H, PANEL_W } from "../panel/PanelView";
import { reelFrameBox } from "../panel/ReelFrame";
import BackgroundView from "../views/BackgroundView";
import LogoView from "../views/LogoView";
import RoseView from "../views/RoseView";
import FreeSpinsHud from "../views/FreeSpinsHud";
import FxLayer from "../views/FxLayer";
import WinPresenter from "../views/WinPresenter";
import { FreeSpinsIntroView, TotalWinView } from "../views/BonusPopups";
import UIView from "../ui/UIView";
import { InfoPopup } from "@naskistudios/slot-kit";
import { ReplayBanner, buildHistoryPage, buildInfoFrame, buildMessagePage, type InfoTab } from "../ui/HistoryView";
import { groupRounds, type HistoryRound } from "../server/history";
import { buildFeaturesPage, buildPaytablePage, buildRulesPage, extractRulesImages } from "../ui/GameRules";
import { S, StateMachine } from "../game/StateMachine";
import GameContext from "../game/GameContext";
import StateBoot from "../game/states/StateBoot";
import StateIdle from "../game/states/StateIdle";
import StateSpinning from "../game/states/StateSpinning";
import StateStopping from "../game/states/StateStopping";
import StateExpand from "../game/states/StateExpand";
import StateWin from "../game/states/StateWin";
import StateScatters from "../game/states/StateScatters";
import StateRoundEnd from "../game/states/StateRoundEnd";
import StateFreeSpinsIntro from "../game/states/StateFreeSpinsIntro";
import StateFreeSpinsPlay from "../game/states/StateFreeSpinsPlay";
import StateFreeSpinsOutro from "../game/states/StateFreeSpinsOutro";
import type { Scene } from "./Scene";

/** The reel panel's size against the first playable's (x1.25 on request). */
const PANEL_SCALE = 1.25;
/** Wild Rose's height in landscape (logical units; the screen is 1080 tall). */
const ROSE_H_LANDSCAPE = 1060;
/** How far she stands below the bottom edge, as a share of her height. */
const ROSE_DROP = 0.2;

export default class GameScene implements Scene {
  readonly view = new PIXI.Container();
  private readonly ctx: GameContext;
  private readonly fsm = new StateMachine();
  private readonly infoPopup = new InfoPopup();
  private readonly replayBanner = new ReplayBanner();
  private rulesImages: Record<string, string> | null = null;

  constructor(private readonly app: PIXI.Application) {
    const params = new URLSearchParams(window.location.search);
    const cheatsEnabled = import.meta.env.DEV || params.get("cheats") === "1";

    // Back to front. The UI's tap catcher sits above the world and below the popups' "tap to continue".
    const background = new BackgroundView();
    const panel = new PanelView();
    const logo = new LogoView(620);
    const rose = new RoseView();
    const hud = new FreeSpinsHud();
    const fx = new FxLayer();
    const winPresenter = new WinPresenter();
    const fsIntro = new FreeSpinsIntroView();
    const totalWin = new TotalWinView();
    const ui = new UIView({ cheatsEnabled, buy: { subtitle: "CHOOSE YOUR SHOWDOWN" } });
    this.view.addChild(background, rose, panel, logo, hud, fx, winPresenter, fsIntro, totalWin, ui);

    const connector = new Connector();
    const fsm = this.fsm;
    const ctx = (this.ctx = new GameContext({ fsm, background, panel, logo, rose, hud, fx, winPresenter, fsIntro, totalWin, ui, connector, audio }));
    fsm.register(S.Boot, new StateBoot(ctx));
    fsm.register(S.Idle, new StateIdle(ctx));
    fsm.register(S.Spinning, new StateSpinning(ctx));
    fsm.register(S.Stopping, new StateStopping(ctx));
    fsm.register(S.Expand, new StateExpand(ctx));
    fsm.register(S.Win, new StateWin(ctx));
    fsm.register(S.Scatters, new StateScatters(ctx));
    fsm.register(S.RoundEnd, new StateRoundEnd(ctx));
    fsm.register(S.FreeSpinsIntro, new StateFreeSpinsIntro(ctx));
    fsm.register(S.FreeSpinsPlay, new StateFreeSpinsPlay(ctx));
    fsm.register(S.FreeSpinsOutro, new StateFreeSpinsOutro(ctx));

    // Global, state-independent wiring: settings toggles and the info popup.
    ui.on("turboChanged", (on: boolean) => {
      ctx.turbo = on;
    });
    ui.on("info", () => void this.openInfo("paytable"));
    ctx.onReplayEnded = () => this.replayBanner.hide();

    // Automation hook (headless smoke tests, debugging): dev builds, or ?cheats=1.
    if (cheatsEnabled) {
      (window as unknown as { __game: unknown }).__game = { ctx, fsm, S };
    }
  }

  /** Start the flow (after the scene is mounted and laid out). */
  start(): void {
    this.fsm.go(S.Boot);
  }

  layout(l: Layout): void {
    const ctx = this.ctx;
    const { background, panel, logo, rose, hud, winPresenter, fsIntro, totalWin, ui } = ctx;
    background.layout(l);
    // The saloon-door frame's box around the 640 x 640 reel window (panel units), measured from its art.
    const frame = reelFrameBox(PANEL_W, PANEL_H);
    if (l.portrait) {
      // Top to bottom: logo (free spins: the sign) · frame · controls.
      // The reels fill the width; the frame's outer posts may run off the sides.
      const s = PANEL_SCALE * Math.min(1, (l.halfWidth * 2 - 30) / frame.w);
      panel.scale.set(s);
      panel.position.set(0, -10);
      ctx.logoAllowed = true;
      logo.scale.set(0.62);
      logo.position.set(0, Math.max(-l.halfHeight + 150, -10 + frame.top * s - 150));
      hud.scale.set(0.9);
      hud.position.copyFrom(logo.position);
      // no room beside the reels: she sits this one out
      ctx.roseAllowed = false;
    } else {
      // The frame left of centre; Wild Rose stands left of it, half behind its post;
      // the logo (free spins: the sign) in the free top-right corner above the controls.
      const s = Math.min(0.85 * PANEL_SCALE, (PANEL_SCALE * (l.halfHeight * 2 - 140)) / frame.h, (PANEL_SCALE * (l.halfWidth * 2 - 2 * 330)) / frame.w);
      panel.scale.set(s);
      const px = -40;
      // keep the frame's top beam on screen
      const py = Math.max(-60, -l.halfHeight + 30 - frame.top * s);
      panel.position.set(px, py);
      const left = px + frame.left * s;
      const right = px + frame.right * s;
      ctx.logoAllowed = true;
      logo.scale.set(0.5);
      logo.position.set(Math.max(right + 120, l.halfWidth - 200), -l.halfHeight + 150);
      hud.scale.set(0.58);
      hud.position.copyFrom(logo.position);
      const roseH = ROSE_H_LANDSCAPE;
      const roseW = rose.widthFor(roseH);
      rose.setHeight(roseH);
      // 20% of her height below the screen's bottom edge (her boots behind the control bar); her far side tucked behind the frame's post
      rose.position.set(Math.max(-l.halfWidth + roseW * 0.42, left - roseW * 0.32), l.halfHeight - 20 + ROSE_DROP * roseH);
      ctx.roseAllowed = left + 60 > -l.halfWidth + roseW * 0.5;
    }
    rose.visible = ctx.roseAllowed;
    logo.visible = ctx.logoAllowed && !ctx.inFreeSpins;
    winPresenter.layout(l);
    fsIntro.layout(l);
    totalWin.layout(l);
    ui.layout(l);
  }

  /** The info popup: Paytable / Features / Rules / History, switched by its tab row. */
  private async openInfo(tab: InfoTab): Promise<void> {
    const ctx = this.ctx;
    const init = ctx.initData;
    if (!init) return;
    const show = (page: HTMLElement): void =>
      this.infoPopup.show(buildInfoFrame(tab, page, (t) => void this.openInfo(t), () => this.infoPopup.hide()));
    if (tab !== "history") {
      this.rulesImages ??= await extractRulesImages(this.app.renderer);
      const opts = { init, bet: ctx.bet, images: this.rulesImages, rtpPercent: THEORETICAL_RTP * 100 };
      show(tab === "paytable" ? buildPaytablePage(opts) : tab === "features" ? buildFeaturesPage(opts) : buildRulesPage(opts));
      return;
    }
    show(buildMessagePage("Loading…"));
    try {
      const page = await ctx.connector.history();
      if (!this.infoPopup.isOpen) return;
      // A past round can only take over the screen while nothing else is running.
      const idle = this.fsm.activeKey === S.Idle && !ctx.autoplay.active && !ctx.replaying;
      show(buildHistoryPage(groupRounds(page.rounds), idle, (round) => void this.replay(round)));
    } catch (err) {
      console.error("/history failed:", err);
      if (this.infoPopup.isOpen) show(buildMessagePage("Could not load the round history. Try again in a moment."));
    }
  }

  /** Fetches a past round's stored answer and plays it through the normal flow. */
  private async replay(round: HistoryRound): Promise<void> {
    const ctx = this.ctx;
    this.infoPopup.hide();
    try {
      const details = await Promise.all(round.ids.map((id) => ctx.connector.round(id)));
      // The player may have started something while the round was loading.
      if (this.fsm.activeKey !== S.Idle || ctx.autoplay.active || ctx.replaying) return;
      this.replayBanner.show(round);
      ctx.startReplay(details.map((d) => d.roundData), round.bet, round.mode);
    } catch (err) {
      console.error("/round failed:", err);
      ctx.showError("Could not load that round. Try again in a moment.", 2.5);
    }
  }

  dispose(): void {}
}
