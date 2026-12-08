#!/usr/bin/env python3
"""
Studio-grade chroma-key cutout (including interior pockets!), despill,
optional 2x2 grid splitting, tight crop, resize & WebP compressor
for 《剑吞八荒》 2.5D Guoman game sprites.

Usage:
  Single:
    uvx --with pillow python3 scripts/process_sprites.py single <src> <dst> <w> <h> [pad_pct]
  2x2 Grid Sheet (TL, TR, BL, BR):
    uvx --with pillow python3 scripts/process_sprites.py grid2x2 <src> <dst_tl> <dst_tr> <dst_bl> <dst_br> <w> <h> [pad_pct]
"""
import collections
import math
import os
import sys
from PIL import Image


def median_bg_color(pixels, w: int, h: int):
    samples = []
    step_x = max(1, w // 24)
    step_y = max(1, h // 24)
    for x in range(0, w, step_x):
        samples.append(pixels[x, 0][:3])
        samples.append(pixels[x, h - 1][:3])
    for y in range(0, h, step_y):
        samples.append(pixels[0, y][:3])
        samples.append(pixels[w - 1, y][:3])
    rs = sorted(c[0] for c in samples)
    gs = sorted(c[1] for c in samples)
    bs = sorted(c[2] for c in samples)
    mid = len(samples) // 2
    return (rs[mid], gs[mid], bs[mid])


def color_dist(c1, c2):
    dr = c1[0] - c2[0]
    dg = c1[1] - c2[1]
    db = c1[2] - c2[2]
    return math.sqrt(dr * dr + dg * dg + db * db)


def cut_image_obj(im: Image.Image, dst_path: str, target_w: int, target_h: int, pad_pct: float = 0.04, forced_bg=None):
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()

    bg = forced_bg if forced_bg is not None else median_bg_color(px, w, h)
    is_green_key = bg[1] > 170 and bg[0] < 120 and bg[2] < 120
    is_magenta_key = bg[0] > 170 and bg[2] > 170 and bg[1] < 120
    is_cyan_key = bg[1] > 170 and bg[2] > 170 and bg[0] < 120
    is_chroma = is_green_key or is_magenta_key or is_cyan_key

    hard_thresh = 88.0 if is_chroma else 42.0
    soft_thresh = 148.0 if is_chroma else 82.0

    if is_chroma:
        # Global chroma-key cutout (cleanly removes interior gaps between legs, arms, halos!)
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                d = color_dist((r, g, b), bg)
                dom_green = is_green_key and (g - max(r, b) > 55) and g > 130
                dom_magenta = is_magenta_key and (min(r, b) - g > 55) and r > 130 and b > 130
                dom_cyan = is_cyan_key and (min(g, b) - r > 55) and g > 130 and b > 130
                if d <= hard_thresh or dom_green or dom_magenta or dom_cyan:
                    px[x, y] = (0, 0, 0, 0)
                elif d <= soft_thresh:
                    t = max(0.0, min(1.0, (d - hard_thresh) / max(1.0, soft_thresh - hard_thresh)))
                    new_a = int(a * t)
                    if is_green_key:
                        g = min(g, max(r, b))
                    elif is_magenta_key:
                        cap = g + 18
                        r = min(r, cap)
                        b = min(b, cap)
                    elif is_cyan_key:
                        cap = r + 18
                        g = min(g, cap)
                        b = min(b, cap)
                    px[x, y] = (r, g, b, new_a)

        # 1-pixel despill pass on opaque edge pixels adjacent to transparency
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_bg = (
                    px[x - 1, y][3] < 50
                    or px[x + 1, y][3] < 50
                    or px[x, y - 1][3] < 50
                    or px[x, y + 1][3] < 50
                )
                if touches_bg:
                    if is_green_key and g > max(r, b) + 8:
                        px[x, y] = (r, max(r, b), b, a)
                    elif is_magenta_key and r > g + 20 and b > g + 20:
                        cap = g + 14
                        px[x, y] = (min(r, cap), g, min(b, cap), a)
                    elif is_cyan_key and g > r + 20 and b > r + 20:
                        cap = r + 14
                        px[x, y] = (r, min(g, cap), min(b, cap), a)
    else:
        # Border-seeded BFS for neutral/white backgrounds
        visited = bytearray(w * h)
        q = collections.deque()

        def try_seed(x, y):
            idx = y * w + x
            if visited[idx]:
                return
            if color_dist(px[x, y][:3], bg) <= soft_thresh:
                visited[idx] = 1
                q.append((x, y))

        for x in range(w):
            try_seed(x, 0)
            try_seed(x, h - 1)
        for y in range(h):
            try_seed(0, y)
            try_seed(w - 1, y)

        while q:
            x, y = q.popleft()
            r, g, b, a = px[x, y]
            d = color_dist((r, g, b), bg)
            if d <= hard_thresh:
                px[x, y] = (0, 0, 0, 0)
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        nidx = ny * w + nx
                        if not visited[nidx] and color_dist(px[nx, ny][:3], bg) <= soft_thresh:
                            visited[nidx] = 1
                            q.append((nx, ny))
            else:
                t = max(0.0, min(1.0, (d - hard_thresh) / max(1.0, soft_thresh - hard_thresh)))
                px[x, y] = (r, g, b, int(a * t))

    # Remove tiny isolated stray dust specks (alpha < 18) before bbox crop
    for y in range(h):
        for x in range(w):
            if px[x, y][3] < 18:
                px[x, y] = (0, 0, 0, 0)

    bbox = im.getbbox()
    if not bbox:
        raise RuntimeError(f"Empty image after cutout -> {dst_path}")
    cropped = im.crop(bbox)
    cw, ch = cropped.size

    usable_w = max(1, int(target_w * (1.0 - pad_pct * 2)))
    usable_h = max(1, int(target_h * (1.0 - pad_pct * 2)))
    scale = min(usable_w / cw, usable_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    ox = (target_w - nw) // 2
    oy = (target_h - nh) // 2
    out.paste(resized, (ox, oy), resized)

    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    out.save(dst_path, "WEBP", quality=90, method=6)
    size_kb = os.path.getsize(dst_path) / 1024.0
    print(f"OK: {os.path.basename(dst_path)} ({target_w}x{target_h}, {size_kb:.1f} KB, bg={bg})")


def main():
    mode = sys.argv[1]
    if mode == "single":
        src, dst, tw, th = sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
        pad = float(sys.argv[6]) if len(sys.argv) >= 7 else 0.04
        im = Image.open(src)
        cut_image_obj(im, dst, tw, th, pad)
    elif mode == "grid2x2":
        src = sys.argv[2]
        dsts = sys.argv[3:7]
        tw, th = int(sys.argv[7]), int(sys.argv[8])
        pad = float(sys.argv[9]) if len(sys.argv) >= 10 else 0.04
        flip_mask = sys.argv[10] if len(sys.argv) >= 11 else "0000"
        inset = int(sys.argv[11]) if len(sys.argv) >= 12 else 12
        im = Image.open(src).convert("RGBA")
        w, h = im.size
        # Sample background safely away from any center gridlines
        bg = median_bg_color(im.crop((inset, inset, w // 2 - inset, h // 2 - inset)).load(), w // 2 - 2 * inset, h // 2 - 2 * inset)
        mx, my = w // 2, h // 2
        boxes = [
            (inset, inset, mx - inset, my - inset),
            (mx + inset, inset, w - inset, my - inset),
            (inset, my + inset, mx - inset, h - inset),
            (mx + inset, my + inset, w - inset, h - inset),
        ]
        for idx, (box, dst) in enumerate(zip(boxes, dsts)):
            if dst == "-":
                continue
            cell = im.crop(box)
            if idx < len(flip_mask) and flip_mask[idx] == "1":
                cell = cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            cut_image_obj(cell, dst, tw, th, pad, forced_bg=bg)
    else:
        raise SystemExit(f"Unknown mode: {mode}")


if __name__ == "__main__":
    main()
