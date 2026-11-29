/**
 * Asset manifest + loading. Everything goes through Pixi `Assets`.
 *
 * The game art is the Wild Rose theme pack: `public/assets/theme/` with its
 * `theme.json` (every sprite with its size and PSD position; the reel frame
 * with its inner window), built by `scripts/art/build_theme.py` from the
 * Photoshop layer export in `art/psd-export/` (`scripts/psd/export_layers.jsx`). A sprite is fetched by name with `theme("H1")`. Swapping the art
 * = re-running build_theme.py; no code change.
 *
 * Kept from the kit: the control-bar atlas (`ui`) and the bitmap win font.
 * Every text is set in Germania One (Google Fonts) under the kit's `UIFont` name. Audio loads separately through the AudioManager.
 *
 * Two phases: `loadLoadingAssets()` (what the loading scene draws) and
 * `loadGameAssets(progress)` (everything else, driving the loading bar).
 */
import { Assets, FillGradient, Texture, type Spritesheet, type TextStyleOptions } from "pixi.js";

const BASE = `${import.meta.env.BASE_URL}assets/`;
const THEME = `${BASE}theme/`;

export const SHEETS = {
  /** The kit's control-bar art (bottomBar, spin/stop, buttons). */
  ui: "uiAtlas",
} as const;
export type SheetKey = keyof typeof SHEETS;

export const FONTS = {
  ui: "UIFont",
  /** Display text (titles, coin values). */
  text: "UIFont",
  /** BMFont family name baked into winFont.xml. */
  win: "winFont",
} as const;

/** One entry of theme.json. */
export interface ThemeEntry {
  file: string;
  w: number;
  h: number;
  /** FRAME only: the transparent reel window [x0, y0, x1, y1] in its pixels. */
  inner?: [number, number, number, number];
  /** PSD document the sprite was cut from, its factor (doc px → sprite px) and its box there [x, y, w, h]. */
  doc?: string;
  k?: number;
  src?: [number, number, number, number];
}

/** Sprites the loading scene needs (the rest load behind the bar). */
const LOADING_SPRITES = ["BG_MAIN", "LOGO"];

let manifest: Record<string, ThemeEntry> = {};
let rigs: Record<string, string[]> = {};
let loadingLoaded = false;
let gameLoaded = false;

const alias = (name: string): string => `theme:${name}`;

export async function loadLoadingAssets(): Promise<void> {
  if (loadingLoaded) return;
  const json = (await (await fetch(`${THEME}theme.json`)).json()) as Record<string, unknown>;
  rigs = (json._rigs ?? {}) as Record<string, string[]>;
  delete json._rigs;
  manifest = json as Record<string, ThemeEntry>;
  Assets.addBundle("loading", [
    ...LOADING_SPRITES.map((n) => ({ alias: alias(n), src: THEME + manifest[n].file })),
    // Germania One (Google Fonts, OFL): the wild-west display face of every text in the game.
    { alias: FONTS.ui, src: `${BASE}fonts/GermaniaOne-Regular.ttf`, data: { family: FONTS.ui } },
  ]);
  await Assets.loadBundle("loading");
  loadingLoaded = true;
}

export async function loadGameAssets(onProgress?: (p: number) => void): Promise<void> {
  if (gameLoaded) return;
  const entries: { alias: string; src: string }[] = [
    { alias: SHEETS.ui, src: `${BASE}textures/uiAtlas.json` },
    { alias: FONTS.win, src: `${BASE}fonts/winFont.xml` },
  ];
  for (const [name, e] of Object.entries(manifest)) {
    if (!LOADING_SPRITES.includes(name)) entries.push({ alias: alias(name), src: THEME + e.file });
  }
  Assets.addBundle("game", entries);
  await Assets.loadBundle("game", onProgress);
  gameLoaded = true;
}

/** A theme sprite by name. Throws a readable error for a typo instead of rendering nothing. */
export function theme(name: string): Texture {
  const t = Assets.get<Texture>(alias(name));
  if (!t) throw new Error(`assets: theme sprite "${name}" is not loaded`);
  return t;
}

export function themeEntry(name: string): ThemeEntry {
  return manifest[name];
}

/** Parts of a multi-part assembly (character, expanded reel), bottom → top. */
export function rigParts(name: string): string[] {
  return rigs[name] ?? [];
}

/**
 * Where `part` sits relative to `base` (both cut from the same PSD), in the
 * BASE sprite's pixels, measured from the base's top-left corner.
 */
export function partOffset(base: string, part: string): { x: number; y: number } {
  const b = manifest[base];
  const p = manifest[part];
  if (!b?.src || !p?.src || !b.k) return { x: 0, y: 0 };
  return { x: (p.src[0] - b.src[0]) * b.k, y: (p.src[1] - b.src[1]) * b.k };
}

export function sheet(key: SheetKey): Spritesheet {
  return Assets.get<Spritesheet>(SHEETS[key]);
}

/** A frame from a spritesheet. Throws a readable error for a typo instead of rendering nothing. */
export function tex(key: SheetKey, frame: string): Texture {
  const t = sheet(key)?.textures[frame];
  if (!t) throw new Error(`assets: frame "${frame}" not in sheet "${key}"`);
  return t;
}

// ── generated textures ───────────────────────────────────────────────────────
const generated = new Map<string, Texture>();

/** A soft round glow (white, alpha falling off), for sparkles, trails and highlights. Tint it. */
export function glowTexture(): Texture {
  let t = generated.get("glow");
  if (!t) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.7)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    t = Texture.from(c);
    generated.set("glow", t);
  }
  return t;
}

/** A vertical gradient (top → bottom colours), e.g. the dark reel well behind the symbols. */
export function gradientTexture(key: string, top: string, bottom: string): Texture {
  let t = generated.get(key);
  if (!t) {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 256);
    t = Texture.from(c);
    generated.set(key, t);
  }
  return t;
}

// ── text styles ──────────────────────────────────────────────────────────────
const golds = new Map<string, FillGradient>();
/** Polished-gold fill (top light → bottom deep amber), the look of the art's lettering. */
export function goldFill(top = 0xfff3b0, mid = 0xf2b632, bottom = 0x9a5a12): FillGradient {
  const key = `${top}:${mid}:${bottom}`;
  let g = golds.get(key);
  if (!g) {
    g = new FillGradient({
      type: "linear",
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      textureSpace: "local",
      colorStops: [
        { offset: 0, color: top },
        { offset: 0.5, color: mid },
        { offset: 1, color: bottom },
      ],
    });
    golds.set(key, g);
  }
  return g;
}

/** Big gold display text (win amounts, multipliers). */
export function goldStyle(size: number, extra: Partial<TextStyleOptions> = {}): TextStyleOptions {
  return {
    fontFamily: FONTS.text,
    fontSize: size,
    fill: goldFill(),
    align: "center",
    stroke: { color: 0x3a1a05, width: Math.max(4, size * 0.12), join: "round" },
    dropShadow: { color: 0x000000, alpha: 0.7, blur: 4, distance: Math.max(2, size * 0.05), angle: Math.PI / 2 },
    ...extra,
  };
}
