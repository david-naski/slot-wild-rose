/**
 * ReelFrame — the saloon-door frame around the 5x5 grid ("Wild Rose - Panel.psd").
 * Two layers the owner stacks around its symbols:
 *
 *   back   the dark plank wall (REEL_BACK) filling the window, behind the
 *          symbols, with faint cell dividers
 *   front  the FRAME sprite (posts, rope, horseshoe, skulls), scaled so its
 *          transparent window (`inner` in theme.json, measured by
 *          build_theme.py) sits exactly on the grid — a new frame drop needs
 *          no re-tuning.
 *
 * Both are centred on the grid centre.
 */
import * as PIXI from "pixi.js";
import { theme, themeEntry } from "../resources/assets";
import { REELS, ROWS } from "../features/game";

/** The frame art's window overlaps the grid by this much on each side (hides the wall's edge). */
const OVERLAP = 4;

function innerOf(gridW: number, gridH: number): { inner: [number, number, number, number]; w: number; h: number } {
  const e = themeEntry("FRAME");
  const inner = e?.inner ?? [0, 0, e?.w ?? gridW, e?.h ?? gridH];
  return { inner, w: e?.w ?? gridW, h: e?.h ?? gridH };
}

/** The frame art's outer box around a `gridW` x `gridH` grid (grid centred on 0,0). */
export function reelFrameBox(gridW: number, gridH: number): { w: number; h: number; top: number; bottom: number; left: number; right: number } {
  const { inner, w, h } = innerOf(gridW, gridH);
  const sx = (gridW + 2 * OVERLAP) / (inner[2] - inner[0]);
  const sy = (gridH + 2 * OVERLAP) / (inner[3] - inner[1]);
  const cx = (inner[0] + inner[2]) / 2;
  const cy = (inner[1] + inner[3]) / 2;
  return { w: w * sx, h: h * sy, top: -cy * sy, bottom: (h - cy) * sy, left: -cx * sx, right: (w - cx) * sx };
}

export function buildReelFrame(gridW: number, gridH: number): { back: PIXI.Container; front: PIXI.Sprite } {
  const back = new PIXI.Container();
  const wall = new PIXI.Sprite(theme("REEL_BACK"));
  wall.anchor.set(0.5);
  wall.width = gridW + 2 * OVERLAP + 24;
  wall.height = gridH + 2 * OVERLAP + 24;
  const shade = new PIXI.Graphics().rect(-gridW / 2, -gridH / 2, gridW, gridH).fill({ color: 0x000000, alpha: 0.28 });
  const lines = new PIXI.Graphics();
  for (let i = 1; i < REELS; i++) {
    const x = -gridW / 2 + (gridW / REELS) * i;
    lines.moveTo(x, -gridH / 2).lineTo(x, gridH / 2);
  }
  for (let j = 1; j < ROWS; j++) {
    const y = -gridH / 2 + (gridH / ROWS) * j;
    lines.moveTo(-gridW / 2, y).lineTo(gridW / 2, y);
  }
  lines.stroke({ color: 0x000000, width: 2, alpha: 0.25 });
  back.addChild(wall, shade, lines);

  const front = new PIXI.Sprite(theme("FRAME"));
  const { inner } = innerOf(gridW, gridH);
  const sx = (gridW + 2 * OVERLAP) / (inner[2] - inner[0]);
  const sy = (gridH + 2 * OVERLAP) / (inner[3] - inner[1]);
  front.scale.set(sx, sy);
  front.position.set(-((inner[0] + inner[2]) / 2) * sx, -((inner[1] + inner[3]) / 2) * sy);
  return { back, front };
}
