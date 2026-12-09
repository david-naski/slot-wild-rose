# slot-wild-rose — Project Knowledge

**Wild Rose** is a 5x5, 15-line wild-west video slot client: Vite 7 + TypeScript + **Pixi.js v8** + gsap +
`@pixi/sound`, built on the `slot-3-dynasties` kit (key-based state machine + GameContext blackboard,
`@naskistudios/slot-kit` 0.5 themed UI / connector / history, static art + code animations, no Spine).
All art is the studio's own PSDs (`C:\Users\bkhac\Downloads\Wild Rose - *.psd`), exported layer by
layer from Photoshop.

**Server-authoritative.** Engine `C:\Projects\engine`, `gameId: wild-rose`
(`src/engines/wild-rose/engine.ts` + `dsl.ts`, numbers from the provider definition `engine_960.json` /
`engine_880.json`). The client only replays `/spin` responses: every mechanic, pay, multiplier and
balance comes from the engine; `features/game.ts` only names things and mirrors prices for labels.

## The game (as the engine plays it)
- 5x5, 15 fixed lines, left to right, pays in **bets** (paytable from `/init` is per total bet).
  H1 money bags · H2 dynamite · H3 sheriff star · H4 old whiskey · L1-L5 A K Q J 10 ·
  W Wanted-poster wild (pays like H1) · SC bank scatter. (The PSD's 5th high, the bills stack, has no
  engine symbol: it is in the theme as `BILLS`, unused.)
- **Expanding wild ("the duel")**: a `W<k>_1` seed ("VS") lands on reel k, the reel becomes `W_<n>`
  (n = x2..x100). The duel art (`EXP_RED`) covers the reel; the reel's wooden counter shows xN. A line
  is multiplied by the SUM of the expanded multipliers on it.
- **Extra wilds**: when the duel reels win nothing, 0-5 W land on other reels (`extraWilds`).
- **Free spins**: 3+ SC → 10 spins, no retrigger. Every duel is **sticky** (orange art `EXP_ORANGE`,
  arrives as five `W<k>_1` on later spins with `sticky: true`); a bigger new multiplier lifts all
  held reels.
- **Bonus Bet** `rig:"bet"` 1.5x. **Buys** `buy:FS_3SC` 100x,
  `buy:FS_POWER` 200x, `buy:POWER_SPIN` 100x. Max win 20000x (round capped, `capped`).
- Rigs (dev cheats from `/init` `rigData`): `BASE_5_EXP_WILD`, `BASE_MAX_WIN`, `FS`, `FS_MAX_WIN`.

## Wire protocol: single call
`bocSubSpins[0] = { kind:"base", mode, spinWin, spin }`, `bocSubSpins[1] = { kind:"freespins",
bought, spins, spinWin, spinsList }` when triggered/bought. `Spin = { panelStart, panelExpanded,
panelFinal, expanding[{reel,symbol,multiplier,sticky}], extraWilds[{reel,row}], lines[{line (1-based
string), symbol, count, coordinates, pay, multiplier, win}], win, featureTriggered, freeSpinsLeft }`.
Types: `src/server/types.ts`. The displayed balance is held back by the free spins win until the outro.

## Flow
```
Boot → Idle ─► Spinning ─► Stopping (land panelStart) ─► Expand (duels + counters, extra wilds)
     ─► Win (lines, Rose fires, banner) ─► Scatters (banks, only when FS follow) ─► RoundEnd ─► Idle
                                                         └ free spins ─► FreeSpinsIntro ─► FreeSpinsPlay ─► FreeSpinsOutro ─► Idle
```
`game/spinPresentation.ts` is shared by base and free spins (expansions, lifts, extra wilds, held reels).
Held reels don't spin in free spins.

## Art pipeline (PSD → theme)
1. `scripts/psd/export_layers.jsx` — run in Photoshop (File › Scripts › Browse…). Exports every layer and
   group of every `Wild Rose*.psd` in Downloads as a trimmed PNG with effects applied + `manifest.json`
   (document position, visibility, blend) + `_composite.jpg` into `art/psd-export/<doc>/`. Skips docs
   already exported (delete a doc's `manifest.json` to redo it).
2. `python3 scripts/art/build_theme.py` — composites the needed nodes into game sprites at a per-document
   scale (`K`), writes `public/assets/theme/*.webp|jpg` + `theme.json` (size, PSD `src` box, factor `k`,
   FRAME `inner` window, `_rigs`) and `art/preview/contact.jpg`. Change sprite → node mapping in `S`.
   Code places rig parts with `partOffset(base, part)` (character, duel strip + guns + VS, total-win amount slot).
   Sketches and the poster PSD are exported as composites only (not used in game).

## Commands
| Command | What |
|---|---|
| `npm run dev` | Vite (port 5174). Served from localhost it talks to `http://localhost:3000` — start the engine: `cd C:\Projects\engine && npm run dev`. `?engine=<url>` overrides |
| `npm run build` / `npm run typecheck` | `npm run atlas && tsc -b && vite build` / `tsc -b` |
| `npm run atlas [sheet]` | pack `src/assets/<sheet>/` into `public/assets/atlas/<sheet>.{webp,json}` (`scripts/build-atlas.mjs`) |
| `npm run audio` | build `public/assets/audio/audioSprite.{mp3,json}` from `src/audio/` (`scripts/build-audio.mjs`, ffmpeg-static) |
| `npm run verify:engine [url] [rounds]` | every rig, buy, Bonus Bet + plain rounds; asserts money, line sums/cells/multipliers, sticky/held reels, FS sums, cap |
| `npm run art:theme` | rebuild the theme from `art/psd-export` |
| `npm run preview:build` / `preview:serve` | headless preview without Vite (esbuild + the real engine class); `scripts/preview/shoot.mjs <url> w h base\|power\|freespins\|buypower` |

URL params: `?engine=`, `?playerId=`, `?gameId=`, `?cheats=1` (RIG button + `window.__game`).

## Folders

Sources only in `src/assets` and `src/audio`, no code: `src/assets/<sheet>/` holds the images of each Pixi sheet
(`ui` the kit control bar) and `npm run atlas` packs them; `src/audio/` holds the sounds and `npm run audio` builds the
sprite (key = file stem; loop / volume in `SPRITE_SOUNDS`, `src/resources/sounds.ts`). The theme art (`public/assets/theme/`)
stays one file per sprite. Build tools live in `scripts/`, the asset and sound code in `src/resources/`. Generated
outputs are in `public/assets`.

## Architecture
```
resources/    assets.ts theme loader (theme.json, rigs, partOffset), gold text style, generated glow/gradient; sounds.ts catalog; AudioManager
game/states/  the flow above; spinPresentation.ts shared helpers
panel/        PanelView (5x5, overlays, counters, wins) · ReelView · SymbolView · ExpandedReelView (the duel) · ReelFrame (saloon doors) · PaylineView
views/        BackgroundView (saloon / burning bank, flicker overlays, motes) · RoseView (rigged character, draws on wins)
              CountersView · FreeSpinsHud · WinPresenter (BIG/SUPER/MEGA, rose-coin fountain) · BonusPopups (FS intro, total win) · LogoView · FxLayer
features/game.ts  symbol names, prices, modes (presentation + labels only)
ui/           UIView / HistoryView (kit re-exports) · GameRules (Paytable / Features / Rules pages from the kit's info builders)
```

## UI (slot-kit 0.5)
Control bar, Bonus Bet button, Bonus Buy popup (picture cards + confirm), info popup with 4 tabs (Paytable / Features /
Rules / History) and the replay banner come from `@naskistudios/slot-kit`. The saloon-wood look is the kit `theme` set in
`main.ts` (`configureKit`); the buy cards (`StateBoot` `BUY_CARD`) use theme art: bank `SC`, orange VS `EXP_ORANGE_VS`,
red VS seed `WE`. History badges (`server/history.ts` `kind`): Spin / Bonus Bet / Power Free Spins / "Buy 100x"
(Free Spins and Power Spin share the 100x price and cannot be told apart from a history row).

## Conventions (from the kit — don't break)
**Connected while loading** (slot-kit 0.2.0 rule): `main.ts` runs `loadAndConnect()` — game bundle, sounds and
the engine's `/init` behind the loading bar; the intro only shows once connected (a failed `/init` stays on the
loading screen with tap-to-retry). StateBoot's `connector.init()` gets that answer without a second request.
States own their subscriptions/timers; every `await` is followed by `if (this.exited) return;`.
Views present, states decide. No `setTimeout` (gsap timing). Never name Container members `name`/`label`.
A tween that returns to a resting scale must use a stored base scale (re-reading the current scale compounds).

## Known gaps (first playable)
- Sounds are the kit's (3-dynasties) set; text uses Germania One (OFL) under the kit's `UIFont`.
- Panel x1.25 (`PANEL_SCALE`) and Wild Rose 1060 tall (`ROSE_H_LANDSCAPE`) in GameScene; the logo / free spins sign sit top-right in landscape. Portrait has no room for her beside the reels: landscape only.
- Tested headless (esbuild bundle + swiftshader), not yet with Vite on Windows; engine wild-rose is not deployed.
- `_obsolete/` holds the copied 3-dynasties src and `_tmp/` transfer files — safe to delete.
