#!/usr/bin/env python3
"""
TapMythos v3.6 Asset Pipeline:
1. Converts assets/bg/*.png -> assets/bg/*.webp (q=84, method=6)
2. Converts assets/icons/*.png -> assets/icons/*.webp (q=86, method=6, exact=False)
3. Packs 53 battle sprites into 3 WebP sprite atlases (<= 2048x2048, 4px padding):
   - assets/atlas/atlas_titans.{webp,json} (6 sprites)
   - assets/atlas/atlas_mobs.{webp,json}   (21 sprites)
   - assets/atlas/atlas_combat.{webp,json} (26 sprites)
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import List, Tuple

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "assets"
BG_DIR = ASSETS_DIR / "bg"
ICONS_DIR = ASSETS_DIR / "icons"
SPRITES_DIR = ASSETS_DIR / "sprites"
ATLAS_DIR = ASSETS_DIR / "atlas"

PADDING = 4
MAX_ATLAS_DIM = 2048

ATLAS_SPECS = {
    "atlas_titans": [
        ("titan_wood_asura", SPRITES_DIR / "titan_wood_asura.png"),
        ("titan_storm_asura", SPRITES_DIR / "titan_storm_asura.png"),
        ("titan_flame_asura", SPRITES_DIR / "titan_flame_asura.png"),
        ("titan_frost_asura", SPRITES_DIR / "titan_frost_asura.png"),
        ("titan_chaos_god", SPRITES_DIR / "titan_chaos_god.png"),
        ("asura_defeated", SPRITES_DIR / "asura_defeated.png"),
    ],
    "atlas_mobs": [
        ("asura_titan", SPRITES_DIR / "asura_titan.png"),
        ("tengu", SPRITES_DIR / "tengu.png"),
        ("minion", SPRITES_DIR / "minion.png"),
        ("mob_c1_pine_goblin", SPRITES_DIR / "mob_c1_pine_goblin.png"),
        ("mob_c1_bamboo_spirit", SPRITES_DIR / "mob_c1_bamboo_spirit.png"),
        ("mob_c2_umibozu", SPRITES_DIR / "mob_c2_umibozu.png"),
        ("mob_c2_wave_crab", SPRITES_DIR / "mob_c2_wave_crab.png"),
        ("mob_c3_lava_imp", SPRITES_DIR / "mob_c3_lava_imp.png"),
        ("mob_c3_cinder_oni", SPRITES_DIR / "mob_c3_cinder_oni.png"),
        ("mob_c4_snow_demon", SPRITES_DIR / "mob_c4_snow_demon.png"),
        ("mob_c4_ice_fox", SPRITES_DIR / "mob_c4_ice_fox.png"),
        ("mob_c5_void_tengu", SPRITES_DIR / "mob_c5_void_tengu.png"),
        ("mob_c5_thunder_guard", SPRITES_DIR / "mob_c5_thunder_guard.png"),
        ("mob_new_hyakume", SPRITES_DIR / "mob_new_hyakume.png"),
        ("mob_new_orochi", SPRITES_DIR / "mob_new_orochi.png"),
        ("mob_new_kasa", SPRITES_DIR / "mob_new_kasa.png"),
        ("mob_new_gashadokuro", SPRITES_DIR / "mob_new_gashadokuro.png"),
        ("mob_new_karakuri", SPRITES_DIR / "mob_new_karakuri.png"),
        ("chesterson", SPRITES_DIR / "chesterson.png"),
        ("portar", SPRITES_DIR / "portar.png"),
        ("manni_mana", SPRITES_DIR / "manni_mana.png"),
    ],
    "atlas_combat": [
        ("swordmaster_idle", SPRITES_DIR / "swordmaster_idle.png"),
        ("swordmaster_slash", SPRITES_DIR / "swordmaster_slash.png"),
        ("swordmaster_uppercut", SPRITES_DIR / "swordmaster_uppercut.png"),
        ("swordmaster_thrust", SPRITES_DIR / "swordmaster_thrust.png"),
        ("swordmaster_spin", SPRITES_DIR / "swordmaster_spin.png"),
        *[
            (f"hero_{i}", SPRITES_DIR / f"hero_{i}.png")
            for i in range(1, 11)
        ],
        ("hero_shadow_clone", SPRITES_DIR / "hero_shadow_clone.png"),
        ("floating_rock_1", SPRITES_DIR / "floating_rock_1.png"),
        ("floating_rock_2", SPRITES_DIR / "floating_rock_2.png"),
        ("floating_rock_3", SPRITES_DIR / "floating_rock_3.png"),
        ("coin_pixel", SPRITES_DIR / "coin.png"),
        ("ink_splash", SPRITES_DIR / "ink_splash.png"),
        ("fairy", ICONS_DIR / "fairy.png"),
        ("pet_fluffer", ICONS_DIR / "pet_fluffer.png"),
        ("equip_weapon", ICONS_DIR / "weapon.png"),
        ("equip_head", ICONS_DIR / "head.png"),
        ("equip_charm", ICONS_DIR / "charm.png"),
    ],
}


def shelf_pack(items: List[Tuple[str, Image.Image]], padding: int, max_dim: int):
    """Deterministic shelf bin-packer trying tight widths up to max_dim."""
    ordered = sorted(items, key=lambda kv: (-kv[1].height, -kv[1].width, kv[0]))
    total_area = sum((im.width + padding) * (im.height + padding) for _, im in ordered)
    max_item_w = max(im.width + padding * 2 for _, im in ordered)

    candidate_widths = []
    # Try compact multiples of 64 starting from sqrt(area), plus standard POT widths
    est = max(max_item_w, int((total_area * 1.05) ** 0.5))
    for w in sorted(set([
        est,
        ((est + 63) // 64) * 64,
        1024,
        1280,
        1408,
        1536,
        1664,
        1792,
        1920,
        max_dim,
    ])):
        if max_item_w <= w <= max_dim:
            candidate_widths.append(w)

    best = None
    for target_w in candidate_widths:
        x = padding
        y = padding
        shelf_h = 0
        placements = []
        used_w = 0
        ok = True
        for key, im in ordered:
            w, h = im.size
            if x + w + padding > target_w:
                x = padding
                y += shelf_h + padding
                shelf_h = 0
            if y + h + padding > max_dim:
                ok = False
                break
            placements.append((key, im, x, y, w, h))
            x += w + padding
            used_w = max(used_w, x)
            shelf_h = max(shelf_h, h)
        if not ok:
            continue
        used_h = y + shelf_h + padding
        # Round slightly to even dims for clean WebP encoding
        final_w = min(max_dim, used_w + (used_w % 2))
        final_h = min(max_dim, used_h + (used_h % 2))
        area = final_w * final_h
        if best is None or area < best[0]:
            best = (area, final_w, final_h, placements)

    if best is None:
        raise RuntimeError(f"Could not pack {len(items)} sprites within {max_dim}x{max_dim}")
    return best[1], best[2], best[3]


def convert_backgrounds() -> Tuple[int, int, int]:
    files = sorted(BG_DIR.glob("*.png"))
    orig = 0
    comp = 0
    for src in files:
        dst = src.with_suffix(".webp")
        orig += src.stat().st_size
        with Image.open(src) as im:
            rgb = im.convert("RGB")
            rgb.save(dst, format="WEBP", quality=84, method=6)
        comp += dst.stat().st_size
    return len(files), orig, comp


def convert_icons() -> Tuple[int, int, int]:
    files = sorted(ICONS_DIR.glob("*.png"))
    orig = 0
    comp = 0
    for src in files:
        dst = src.with_suffix(".webp")
        orig += src.stat().st_size
        with Image.open(src) as im:
            rgba = im.convert("RGBA")
            rgba.save(dst, format="WEBP", quality=86, method=6, exact=False)
        comp += dst.stat().st_size
    return len(files), orig, comp


def build_atlases() -> Tuple[int, int, int]:
    ATLAS_DIR.mkdir(parents=True, exist_ok=True)
    total_sprites = 0
    orig_bytes = 0
    atlas_bytes = 0
    counted_sources = set()

    for atlas_name, spec in ATLAS_SPECS.items():
        loaded: List[Tuple[str, Image.Image]] = []
        for key, src in spec:
            if not src.exists():
                raise FileNotFoundError(f"Missing source sprite for {atlas_name}:{key} -> {src}")
            if src not in counted_sources:
                counted_sources.add(src)
                orig_bytes += src.stat().st_size
            im = Image.open(src).convert("RGBA")
            loaded.append((key, im))

        atlas_w, atlas_h, placements = shelf_pack(loaded, PADDING, MAX_ATLAS_DIM)
        canvas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
        frames = {}

        for key, im, x, y, w, h in placements:
            canvas.paste(im, (x, y))
            frames[key] = {
                "frame": {"x": x, "y": y, "w": w, "h": h},
                "rotated": False,
                "trimmed": False,
                "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h},
                "sourceSize": {"w": w, "h": h},
            }

        webp_path = ATLAS_DIR / f"{atlas_name}.webp"
        json_path = ATLAS_DIR / f"{atlas_name}.json"
        canvas.save(webp_path, format="WEBP", quality=85, method=6)
        meta = {
            "frames": frames,
            "meta": {
                "app": "TapMythos build_assets.py",
                "image": webp_path.name,
                "format": "RGBA8888",
                "size": {"w": atlas_w, "h": atlas_h},
                "scale": "1",
            },
        }
        json_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

        w_sz = webp_path.stat().st_size
        j_sz = json_path.stat().st_size
        atlas_bytes += w_sz + j_sz
        total_sprites += len(loaded)
        print(
            f"  {atlas_name:14s}: {len(loaded):2d} sprites | {atlas_w}x{atlas_h} | "
            f"{w_sz / 1024:7.1f} KB webp + {j_sz / 1024:4.1f} KB json"
        )

        for _, im in loaded:
            im.close()

    return total_sprites, orig_bytes, atlas_bytes


def main() -> int:
    bg_count, bg_orig, bg_comp = convert_backgrounds()
    icon_count, icon_orig, icon_comp = convert_icons()
    print(f"Backgrounds: {bg_count} files | {bg_orig/1024/1024:.2f} MB -> {bg_comp/1024/1024:.2f} MB")
    print(f"Icons      : {icon_count} files | {icon_orig/1024/1024:.2f} MB -> {icon_comp/1024/1024:.2f} MB")
    print("Atlases:")
    spr_count, spr_orig, atlas_comp = build_atlases()

    assert bg_count == 5, f"Expected 5 backgrounds, got {bg_count}"
    assert icon_count == 29, f"Expected 29 icons, got {icon_count}"
    assert spr_count == 53, f"Expected 53 atlas sprites, got {spr_count}"

    total_orig_mb = (bg_orig + icon_orig + sum(p.stat().st_size for p in SPRITES_DIR.glob("*.png"))) / 1024 / 1024
    total_new_mb = (bg_comp + icon_comp + atlas_comp) / 1024 / 1024
    saved_pct = (1 - total_new_mb / total_orig_mb) * 100
    print(f"\nTOTAL assets: {total_orig_mb:.2f} MB PNG -> {total_new_mb:.2f} MB WebP+Atlas ({saved_pct:.1f}% saved)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
