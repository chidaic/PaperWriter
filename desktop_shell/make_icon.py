"""Generate a crisp macOS Sequoia squircle AppIcon.icns and web favicon from app_icon_source.jpg."""
from __future__ import annotations

import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

SCRIPT_DIR = Path(__file__).resolve().parent
SOURCE_IMG = SCRIPT_DIR / "app_icon_source.jpg"
FAVICON_OUT = SCRIPT_DIR.parent / "frontend" / "app_icon.png"


def _render_squircle_image(src_path: Path, size: int, scale: float = 0.82) -> Image.Image:
    """Render `src_path` into a `size x size` macOS light-mode Sequoia squircle RGBA Image."""
    with Image.open(src_path) as im:
        im_rgb = im.convert("RGB")
        w0, h0 = im_rgb.size
        side = min(w0, h0)
        left = (w0 - side) // 2
        top = (h0 - side) // 2
        im_sq = im_rgb.crop((left, top, left + side, top + side))

        inner = max(12, min(size, int(round(size * scale))))
        pad = (size - inner) // 2
        resized = im_sq.resize((inner, inner), Image.Resampling.LANCZOS)
        rgb = np.asarray(resized, dtype=np.float32)
        h, w = rgb.shape[:2]

        # Canvas coordinates for optional soft Apple Dock drop shadow
        canvas = np.zeros((size, size, 4), dtype=np.float32)
        if scale <= 0.90 and size >= 32:
            cy_all, cx_all = np.mgrid[0:size, 0:size].astype(np.float32)
            half = max(inner * 0.5, 1.0)
            sh_cx = (size - 1) * 0.5
            sh_cy = (size - 1) * 0.5 + size * 0.018
            sx = np.abs((cx_all - sh_cx) / (half * 0.985))
            sy = np.abs((cy_all - sh_cy) / (half * 0.985))
            n = 4.8
            d_sh = (sx**n + sy**n) ** (1.0 / n)
            sh_a = np.where(
                d_sh <= 0.97,
                0.20,
                0.20 * np.exp(-((d_sh - 0.97) ** 2) / (2.0 * (0.042**2))),
            )
            sh_a = np.where(d_sh > 1.18, 0.0, sh_a)
            canvas[..., 0] = 15.0
            canvas[..., 1] = 23.0
            canvas[..., 2] = 42.0
            canvas[..., 3] = sh_a

        # Anti-aliased superellipse (Apple squircle, n=4.8) alpha mask
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        cx = (w - 1) * 0.5
        cy = (h - 1) * 0.5
        nx = np.abs((xx - cx) / max(cx, 1.0))
        ny = np.abs((yy - cy) / max(cy, 1.0))
        n = 4.8
        dist = (nx**n + ny**n) ** (1.0 / n)
        aa = 2.0 / max(inner, 16)
        fg_a = np.clip((1.0 - dist) / aa + 0.5, 0.0, 1.0)

        # Delicate Apple light-icon cool-slate hairline rim so bright pearl squircle stays crisp on light Docks
        rim_width = max(2.4 / max(inner, 24), 0.006)
        hairline = np.clip(1.0 - np.abs(dist - (1.0 - rim_width * 0.45)) / rim_width, 0.0, 1.0) * 0.13
        slate = np.array([15.0, 23.0, 42.0], dtype=np.float32)
        fg_rgb = rgb * (1.0 - hairline[..., None]) + slate * hairline[..., None]

        # Alpha-composite foreground squircle over soft drop shadow
        bg_region = canvas[pad : pad + h, pad : pad + w, :]
        bg_a = bg_region[..., 3]
        out_a = fg_a + bg_a * (1.0 - fg_a)
        safe_a = np.where(out_a > 1e-6, out_a, 1.0)
        out_rgb = (
            fg_rgb * fg_a[..., None] + bg_region[..., :3] * (bg_a * (1.0 - fg_a))[..., None]
        ) / safe_a[..., None]

        canvas[pad : pad + h, pad : pad + w, :3] = out_rgb
        canvas[pad : pad + h, pad : pad + w, 3] = out_a

        rgba_u8 = np.zeros((size, size, 4), dtype=np.uint8)
        rgba_u8[..., :3] = np.clip(np.round(canvas[..., :3]), 0, 255).astype(np.uint8)
        rgba_u8[..., 3] = np.clip(np.round(canvas[..., 3] * 255.0), 0, 255).astype(np.uint8)
        return Image.fromarray(rgba_u8, mode="RGBA")


def build_icns(output_icns: Path) -> None:
    if not SOURCE_IMG.exists():
        raise FileNotFoundError(f"Missing source artwork: {SOURCE_IMG}")

    sizes = [
        ("icon_16x16.png", 16),
        ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32),
        ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128),
        ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256),
        ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512),
        ("icon_512x512@2x.png", 1024),
    ]
    with tempfile.TemporaryDirectory() as td:
        iconset = Path(td) / "AppIcon.iconset"
        iconset.mkdir()
        for name, px in sizes:
            img = _render_squircle_image(SOURCE_IMG, px, scale=0.82)
            img.save(iconset / name, format="PNG")

        # Full-bleed crisp 128x128 squircle for web favicon
        FAVICON_OUT.parent.mkdir(parents=True, exist_ok=True)
        favicon_img = _render_squircle_image(SOURCE_IMG, 128, scale=0.98)
        favicon_img.save(FAVICON_OUT, format="PNG")

        output_icns.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["iconutil", "-c", "icns", str(iconset), "-o", str(output_icns)],
            check=True,
        )


if __name__ == "__main__":
    dest = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("AppIcon.icns")
    build_icns(dest)
    print(f"Generated {dest} and {FAVICON_OUT}")
