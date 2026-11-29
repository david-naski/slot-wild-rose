/**
 * GameRules — builds the HTML paytable / rules page. Pays come from /init
 * (paytable × current bet, max win), feature text from `features/game.ts`, so
 * the page cannot disagree with what the client presents.
 *
 * `extractRulesImages()` renders the symbol stills from the game's own atlas
 * into data URLs once; `buildGameRules()` is rebuilt on every open so the
 * amounts follow the bet.
 */
import * as PIXI from "pixi.js";
import { FONTS, theme } from "../assets/assets";
import { ANTE_BET_COST, BUYS, FREE_SPINS, GAME_TITLE, HIGH_SYMBOLS, LOW_SYMBOLS, SCATTER_SYMBOL, SEED_ART, WILD_SYMBOL } from "../features/game";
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

function el(tag: string, style: Partial<CSSStyleDeclaration>, text?: string): HTMLElement {
  const n = document.createElement(tag);
  Object.assign(n.style, style);
  if (text !== undefined) n.textContent = text;
  return n;
}

export function buildGameRules({ init, bet, images, rtpPercent }: GameRulesOptions): HTMLElement {
  const root = el("div", {
    display: "flex",
    flexDirection: "column",
    boxSizing: "border-box",
    alignItems: "center",
    padding: "20px",
    overflowY: "auto",
    overflowX: "hidden",
    width: "100%",
    height: "100%",
    // The game's face (Germania One, loaded by Pixi under FONTS.ui).
    fontFamily: `${FONTS.ui}, sans-serif`,
  });
  // A click inside the page must not close the popup (its backdrop does that).
  root.addEventListener("click", (e) => e.stopPropagation());

  const hr = (): HTMLElement =>
    el("hr", {
      flexShrink: "0",
      width: "100%",
      height: "2px",
      border: "0",
      background: "linear-gradient(to right, #00000000 0%, #555 33%, #555 66%, #00000000 100%)",
    });
  const h = (text: string): HTMLElement => el("h4", { margin: "0.25em 0", color: "rgb(255, 133, 49)" }, text);
  const p = (text: string): HTMLElement => el("p", { fontSize: "0.7em", textAlign: "center", color: "white", margin: "0.4em 0", whiteSpace: "pre-line" }, text);
  const img = (id: string, height = "4.5em"): HTMLElement => {
    const i = document.createElement("img");
    i.src = images[id] ?? "";
    i.alt = id;
    Object.assign(i.style, { display: "block", height, width: "auto", objectFit: "contain" });
    return i;
  };
  const row = (nodes: HTMLElement[]): HTMLElement => {
    const r = el("div", { display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "flex-start", width: "100%", gap: "0.6em" });
    r.append(...nodes);
    return r;
  };

  /** One symbol with its pays for 5 / 4 / 3 of a kind at the current bet (the engine's paytable is in bets). */
  const lineBet = bet;
  const payCard = (id: string): HTMLElement => {
    const card = el("div", { display: "flex", flexDirection: "column", alignItems: "center", minWidth: "5.5em" });
    card.append(img(id));
    const pays = init.paytable[id] ?? [];
    for (let count = pays.length; count >= 1; count--) {
      const pay = pays[count - 1];
      if (!pay) continue;
      const line = el("div", { fontSize: "0.6em", color: "white" });
      line.append(el("span", { color: "rgb(255, 133, 49)" }, `${count}  `), document.createTextNode(fmt(pay * lineBet)));
      card.append(line);
    }
    return card;
  };

  root.append(
    h(GAME_TITLE.toUpperCase()),
    p(`5 reels, 5 rows, ${init.paylines?.length ?? 15} fixed paylines. Wins pay left to right on adjacent reels, starting from the first reel. Only the highest win per line is paid; wins on different lines are added.`),
    hr(),
  );

  root.append(h("PAYTABLE"), p(`Pays for a bet of ${fmt(bet)}.`));
  root.append(row([...HIGH_SYMBOLS, WILD_SYMBOL].map(payCard)), row(LOW_SYMBOLS.map(payCard)), hr());

  root.append(h("WILD"), row([img(WILD_SYMBOL)]), p("The Wanted poster substitutes for every paying symbol except the bank. Five wilds on a line pay like money bags."), hr());

  root.append(
    h("THE DUEL — EXPANDING WILD"),
    row([img(SEED_ART, "4em"), img("EXP_RED", "8em")]),
    p(
      "A VS can land on any reel. The duel then takes the WHOLE reel as a wild: two multipliers face off, one wins the shootout, and the reel keeps the winner's multiplier, from x2 up to x100.\n" +
        "A line through duel reels is multiplied by the SUM of their multipliers.\n" +
        "When the duel reels win nothing, 0 to 5 extra Wanted wilds land on the other reels and the lines are paid again.",
    ),
    hr(),
  );

  root.append(
    h("FREE SPINS"),
    row([img(SCATTER_SYMBOL), img("EXP_ORANGE", "8em")]),
    p(
      `3 or more banks start ${FREE_SPINS} free spins at the same bet. Free spins cannot be retriggered.\n` +
        "Every duel that lands during the free spins STAYS for the rest of them and keeps its multiplier. When a new duel brings a multiplier bigger than the ones already held, every held duel is lifted to it.\n" +
        "Extra Wanted wilds still come when the duels win nothing.",
    ),
    hr(),
  );

  root.append(
    h("ANTE BET"),
    p(`The GOLDEN BET button is the Ante Bet: it costs ${ANTE_BET_COST}x the bet (${fmt(ANTE_BET_COST * bet)}) and plays on reels with more banks. Wins stay multiples of the base bet.`),
    h("BUY"),
    p(BUYS.map((b) => `${b.title}: ${b.cost}x the bet (${fmt(b.cost * bet)}). ${b.blurb}`).join("\n")),
    hr(),
  );

  root.append(
    h("GENERAL"),
    p(
      `The maximum win of a round is ${init.maxWin.toLocaleString("en-US")}x the bet; a round that reaches it ends there.\n` +
        `Theoretical return to player: ${rtpPercent.toFixed(2)}%.\n` +
        `Malfunction voids all pays and plays.`,
    ),
  );
  return root;
}
