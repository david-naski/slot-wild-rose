"""
Wild Rose theme pack: Photoshop layer exports -> game-resolution sprites.

Input : art/psd-export/<doc>/<node>.png + manifest.json   (scripts/psd/export_layers.jsx, run in Photoshop)
Output: public/assets/theme/*.webp|jpg + theme.json, art/preview/contact.jpg

Every sprite is one or more PSD nodes composited at their document positions
(bottom -> top as listed), scaled by its DOCUMENT's factor `k` (one factor per
rig, so parts of the same rig keep their relative size), trimmed. theme.json
records `src` = [x, y, w, h] of the trimmed sprite in document pixels and `k`,
so the client can place parts of one rig relative to each other:

    part.position = (part.src.x - rig.src.x) * k   (output px; the client scales)

`_rigs` lists the z-order of the multi-part assemblies.

    python3 scripts/art/build_theme.py            (run from the project root)
"""
import json
import os
import sys

from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "art", "psd-export")
OUT = os.path.join(ROOT, "public", "assets", "theme")
PREVIEW = os.path.join(ROOT, "art", "preview")

# doc -> scale factor (document px -> output px), chosen for ~1.5-2x the logical on-screen size.
K = {
    "symbols": 0.55,
    "character": 0.42,
    "coin_sequence": 0.26,
    "counter": 0.2,
    "logo": 0.4,
    "panel": 0.55,
    "win_messages": 0.6,
    "pop_up_messages": 0.45,
    "main_background": 0.4,
    "main_background_mobile": 0.38,
    "bonus_background": 0.4,
    "bonus_background_mobile": 0.38,
}

# name: (doc, [nodes bottom -> top], format)
S = {}
def add(name, doc, nodes, fmt="webp"):
    S[name] = (doc, nodes if isinstance(nodes, list) else [nodes], fmt)

# ── symbols (engine ids) ────────────────────────────────────────────────────
for sym, node in {
    "H1": "money_bag", "H2": "dynamite", "H3": "sheriff_star", "H4": "whisky", "BILLS": "bills_stack",
    "L1": "a", "L2": "k", "L3": "q", "L4": "j", "L5": "10",
    "W": "wild", "SC": "scatter", "WE": "vs",
}.items():
    add(sym, "symbols", node)
# expanded reel, base game (red) and sticky free-spins version (orange): parts for the reveal animation
add("EXP_RED", "symbols", ["vs_extended__stein", "vs_extended__scene"])
add("EXP_RED_GUN_L", "symbols", "vs_extended__gun_left")
add("EXP_RED_GUN_R", "symbols", "vs_extended__gun_right")
add("EXP_RED_VS", "symbols", "vs_extended__vs")
o = "vs_extended_orange__vs_extended_orange__"
add("EXP_ORANGE", "symbols", [o + "orage_stein", o + "scene"])
add("EXP_ORANGE_GUN_L", "symbols", o + "pistols__pistol_left")
add("EXP_ORANGE_GUN_R", "symbols", o + "pistols__pistol_right")
add("EXP_ORANGE_VS", "symbols", o + "vs")
add("BULLET", "symbols", o + "bulets__bullets")
add("EXP_GLOW", "symbols", "vs_extended_orange__effect_2")

# ── panel ───────────────────────────────────────────────────────────────────
add("REEL_BACK", "panel", "panel__back")
add("FRAME", "panel", ["panel__frame", "rope", "nail", "horse_shoe", "skull_top", "skull_bottom"])
add("COUNTER", "counter", "counter")
add("LOGO", "logo", "logo_copy")
for i in range(1, 13):
    add(f"COIN_{i:02d}", "coin_sequence", f"{i:02d}")

# ── backgrounds (+ the animated overlays, same factor so they sit on the bg) ──
add("BG_MAIN", "main_background", ["folder_1_copy", "items", "flames"], "jpg")
add("BG_MAIN_FLAMES", "main_background", "flames")
add("BG_MAIN_P", "main_background_mobile", ["bg", "flames", "glass_shards", "bullet_floor", "bottle_floor", "bag", "map", "dynamites"], "jpg")
add("BG_MAIN_P_FLAMES", "main_background_mobile", "flames")
for suf, doc, base in (("", "bonus_background", "base_building_copy"), ("_P", "bonus_background_mobile", "base_building")):
    add(f"BG_BONUS{suf}", doc, [base, "destructed_building_copy", "door_right_copy", "fire_copy", "door_left_copy", "safe_copy"], "jpg")
    add(f"BG_BONUS{suf}_FIRE", doc, "fire_copy")

# ── Wild Rose (rig parts) ───────────────────────────────────────────────────
CHAR_PARTS = ["coat", "right_arm", "torso", "jacket_left", "bandolier", "handkerchief", "head", "waist", "left_arm", "right_leg", "left_leg"]
for p in CHAR_PARTS:
    add("CHAR_" + p.upper(), "character", p)
add("CHAR_SHOOT_ARM", "character", ["shooting_arm__arm", "shooting_arm__hand"])
add("CHAR_BLAST", "character", "shooting_arm__blast")
add("CHAR", "character", CHAR_PARTS)

# ── win banners and popups ──────────────────────────────────────────────────
add("WIN_BIG", "win_messages", "big_win")
add("WIN_SUPER", "win_messages", "super_win")
add("WIN_MEGA", "win_messages", "mega_win")
add("FS_POPUP", "pop_up_messages", "won_free_spins")
add("TOTAL_WIN", "pop_up_messages", ["total_win__poster", "total_win__money_1", "total_win__money_2", "total_win__character", "total_win__congratulations", "total_win__you_won"])
add("TOTAL_WIN_NUMBER", "pop_up_messages", "total_win__10000")  # placement of the amount only (drawn by code)

RIGS = {
    "CHAR": ["CHAR_" + p.upper() for p in CHAR_PARTS],
    "EXP_RED": ["EXP_RED", "EXP_RED_GUN_L", "EXP_RED_GUN_R", "EXP_RED_VS"],
    "EXP_ORANGE": ["EXP_ORANGE", "EXP_ORANGE_GUN_L", "EXP_ORANGE_GUN_R", "EXP_ORANGE_VS"],
}

manifests = {}
def node_info(doc, node):
    if doc not in manifests:
        manifests[doc] = json.load(open(os.path.join(SRC, doc, "manifest.json")))
        manifests[doc]["by"] = {n["file"][:-4]: n for n in manifests[doc]["nodes"]}
    n = manifests[doc]["by"].get(node)
    if not n:
        sys.exit(f"missing node {doc}/{node}")
    return n


def build(name, doc, nodes, fmt):
    infos = [node_info(doc, n) for n in nodes]
    x0 = min(i["x"] for i in infos); y0 = min(i["y"] for i in infos)
    x1 = max(i["x"] + i["w"] for i in infos); y1 = max(i["y"] + i["h"] for i in infos)
    canvas = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
    for n, i in zip(nodes, infos):
        im = Image.open(os.path.join(SRC, doc, n + ".png")).convert("RGBA")
        if i.get("opacity", 100) < 100:
            a = im.getchannel("A").point(lambda v: v * i["opacity"] // 100); im.putalpha(a)
        layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        layer.paste(im, (i["x"] - x0, i["y"] - y0))
        canvas = Image.alpha_composite(canvas, layer)
    bbox = canvas.getchannel("A").getbbox() or (0, 0, 1, 1)
    canvas = canvas.crop(bbox)
    sx, sy = x0 + bbox[0], y0 + bbox[1]
    k = K[doc]
    w, h = max(1, round(canvas.width * k)), max(1, round(canvas.height * k))
    out = canvas.resize((w, h), Image.LANCZOS)
    fname = f"{name}.{fmt}"
    if fmt == "jpg":
        out.convert("RGB").save(os.path.join(OUT, fname), quality=86, optimize=True)
    else:
        out.save(os.path.join(OUT, fname), "WEBP", quality=90, method=5)
    return out, {"file": fname, "w": w, "h": h, "doc": doc, "k": k, "src": [sx, sy, canvas.width, canvas.height]}


def reel_window(frame_entry, back_entry, frame_img):
    """The transparent hole of the frame around its centre, in FRAME output pixels."""
    a = frame_img.getchannel("A")
    w, h = a.size
    cx, cy = w // 2, h // 2
    # walk out from the centre along both axes until the frame becomes opaque
    def run(dx, dy):
        x, y = cx, cy
        while 0 <= x < w and 0 <= y < h and a.getpixel((x, y)) < 128:
            x += dx; y += dy
        return x, y
    left = run(-1, 0)[0]; right = run(1, 0)[0]; top = run(0, -1)[1]; bottom = run(0, 1)[1]
    return [left, top, right, bottom]


def main():
    os.makedirs(OUT, exist_ok=True); os.makedirs(PREVIEW, exist_ok=True)
    theme, imgs = {}, {}
    for name, (doc, nodes, fmt) in S.items():
        img, entry = build(name, doc, nodes, fmt)
        theme[name] = entry; imgs[name] = img
        print(f"{name:20s} {entry['w']:5d}x{entry['h']:<5d} {fmt}")
    # the reel grid = the frame's hole (FRAME pixels); REEL_BACK fills it from behind
    theme["FRAME"]["inner"] = reel_window(theme["FRAME"], theme["REEL_BACK"], imgs["FRAME"])
    theme["_rigs"] = RIGS
    json.dump(theme, open(os.path.join(OUT, "theme.json"), "w"), indent=1)
    print("FRAME inner", theme["FRAME"]["inner"], "of", theme["FRAME"]["w"], theme["FRAME"]["h"])

    # contact sheet on a dark background
    tiles = [(n, im) for n, im in imgs.items()]
    cell = 260
    cols = 10
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell, rows * (cell + 18)), (28, 22, 30))
    d = ImageDraw.Draw(sheet)
    for i, (n, im) in enumerate(tiles):
        t = im.copy(); t.thumbnail((cell - 10, cell - 10))
        x, y = (i % cols) * cell, (i // cols) * (cell + 18)
        sheet.paste(t, (x + (cell - t.width) // 2, y + (cell - t.height) // 2), t if t.mode == "RGBA" else None)
        d.text((x + 4, y + cell + 2), n, fill=(255, 220, 120))
    sheet.save(os.path.join(PREVIEW, "contact.jpg"), quality=85)


if __name__ == "__main__":
    main()
