/**
 * GameRules — the Paytable / Features / Rules pages behind the info button, built with the
 * kit's info-page builders. Pays come from /init (paytable × current bet, max win), feature
 * text from `features/game.ts`; the pages are rebuilt on every open so amounts follow the bet.
 */
import * as PIXI from "pixi.js";
import { infoChips, infoGrid, infoImg, infoPage, infoPara, infoStack, infoTitle, payCard, rulesList, textCard, wideCard } from "@naskistudios/slot-kit";
import { theme } from "../resources/assets";
import { BONUS_BET_COST, BUYS, FREE_SPINS, HIGH_SYMBOLS, LOW_SYMBOLS, REELS, ROWS, SCATTER_SYMBOL, SEED_ART, SYMBOL_NAMES, WILD_SYMBOL } from "../features/game";
import type { InitResponse } from "../server/types";
import { fmt } from "../util/format";

/** Engine symbol id (or rules-only id) → the theme sprite shown for it. */
const SPRITE: Record<string, string> = {
  H1: "H1",
  H2: "H2",
  H3: "H3",
  H4: "H4",
  L1: "L1",
  L2: "L2",
  L3: "L3",
  L4: "L4",
  L5: "L5",
  [WILD_SYMBOL]: "W",
  [SCATTER_SYMBOL]: "SC",
  [SEED_ART]: "WE",
  EXP_RED: "EXP_RED",
  EXP_ORANGE: "EXP_ORANGE",
  COUNTER: "COUNTER",
};

export async function extractRulesImages(renderer: PIXI.Renderer): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const [id, name] of Object.entries(SPRITE)) {
    const sprite = new PIXI.Sprite(theme(name));
    sprite.scale.set(160 / Math.max(sprite.texture.width, sprite.texture.height));
    try {
      out[id] = await renderer.extract.base64({ target: sprite, format: "png" });
    } catch (err) {
      console.warn(`GameRules: could not extract ${name}`, err);
    } finally {
      sprite.destroy();
    }
  }
  return out;
}

export interface GameRulesOptions {
  init: InitResponse;
  bet: number;
  images: Record<string, string>;
  rtpPercent: number;
}

/** A symbol's pays (5 / 4 / 3 of a kind) at the current bet; the engine's paytable is in bets. */
function pays(init: InitResponse, id: string, bet: number): [number, string][] {
  const table = init.paytable[id] ?? [];
  const out: [number, string][] = [];
  for (let n = table.length; n >= 1; n--) if (table[n - 1]) out.push([n, fmt(table[n - 1] * bet)]);
  return out;
}

const lineCount = (init: InitResponse): number => init.paylines?.length ?? 15;

export function buildPaytablePage({ init, bet, images }: GameRulesOptions): HTMLElement {
  const root = infoPage();
  const card = (id: string): HTMLElement => payCard(images[id], SYMBOL_NAMES[id] ?? id, pays(init, id, bet));
  root.append(
    infoTitle("PAYTABLE"),
    infoChips([["Pays for a bet of", fmt(bet)], [`${REELS} reels ·`, `${ROWS} rows`], ["Fixed lines", String(lineCount(init))]]),
    wideCard([infoImg(images[WILD_SYMBOL], "wild")], "WANTED WILD", [
      "The Wanted poster substitutes for every paying symbol except the bank. Five wilds on a line pay like money bags.",
    ]),
    infoTitle("HIGH SYMBOLS"),
    infoGrid([...HIGH_SYMBOLS, WILD_SYMBOL].map(card)),
    infoTitle("LOW SYMBOLS"),
    infoGrid(LOW_SYMBOLS.map(card)),
    infoPara("Wins pay left to right on adjacent reels, starting from the first reel. Only the highest win per line is paid; wins on different lines are added."),
  );
  return root;
}

export function buildFeaturesPage({ bet, images }: GameRulesOptions): HTMLElement {
  const root = infoPage();
  root.append(
    infoTitle("THE DUEL: EXPANDING WILD"),
    wideCard([infoImg(images[SEED_ART], "VS"), infoImg(images.EXP_RED, "duel")], "THE DUEL", [
      "A VS can land on any reel. The duel then takes the **whole reel** as a wild: two multipliers face off, one wins the shootout, and the reel keeps the winner's multiplier, from **x2 up to x100**.",
      "A line through duel reels is multiplied by the **sum** of their multipliers.",
    ]),
    wideCard([infoImg(images[WILD_SYMBOL], "Wanted wild")], "EXTRA WILDS", [
      "When the duel reels win nothing, **0 to 5 extra Wanted wilds** land on the other reels and the lines are paid again.",
    ]),
    infoTitle("FREE SPINS"),
    wideCard([infoImg(images[SCATTER_SYMBOL], "bank"), infoImg(images.EXP_ORANGE, "sticky duel")], "STICKY DUELS", [
      `**3 or more banks** start **${FREE_SPINS} free spins** at the same bet. Free spins cannot be retriggered.`,
      "Every duel that lands during the free spins **stays** for the rest of them and keeps its multiplier. When a new duel brings a bigger multiplier than the ones already held, every held duel is lifted to it.",
      "Extra Wanted wilds still come when the duels win nothing.",
    ]),
    infoTitle("BONUS BET & BONUS BUY"),
    infoStack([
      textCard("Bonus Bet", [
        `Costs **${BONUS_BET_COST}x the bet** (${fmt(BONUS_BET_COST * bet)}) and plays on reels with more banks. Wins stay multiples of the base bet.`,
      ]),
      textCard(
        "Bonus Buy",
        BUYS.map((b) => `**${b.title}**, **${b.cost}x the bet** (${fmt(b.cost * bet)}): ${b.blurb}`),
      ),
    ]),
  );
  return root;
}

export function buildRulesPage({ init, rtpPercent }: GameRulesOptions): HTMLElement {
  const root = infoPage();
  root.append(
    infoTitle("GAME RULES"),
    rulesList([
      `**${REELS} reels, ${ROWS} rows, ${lineCount(init)} fixed paylines.** Wins pay left to right on adjacent reels, starting from the first reel.`,
      "Only the highest win per line is paid; wins on different lines are added.",
      "The Wanted wild substitutes for every paying symbol except the bank scatter.",
      "A duel expands over its whole reel; a line is multiplied by the sum of the duel multipliers on it.",
      `3 or more banks award ${FREE_SPINS} free spins at the same bet, with sticky duels. Free spins cannot be retriggered.`,
      `The maximum win of a round is **${init.maxWin.toLocaleString("en-US")}x the bet**; a round that reaches it ends there.`,
      `Theoretical return to player: **${rtpPercent.toFixed(2)}%**.`,
      "Malfunction voids all pays and plays.",
    ]),
  );
  return root;
}
