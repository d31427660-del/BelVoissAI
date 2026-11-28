"""Generate all Voxi.by favicon, PWA, Apple Touch, and social avatar assets
from the canonical 1024x1024 brand mark (public/voxi-logo-mark.png).
"""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
SOURCE = PUBLIC / "voxi-logo-mark.png"
OBSIDIAN_BG = (10, 10, 10, 255)


def make_full_bleed(src: Image.Image, size: int, inner_scale: float = 1.0) -> Image.Image:
    """Place the inner Voxi mark seamlessly onto a solid #0A0A0A square canvas
    (cropping out the outer squircle rim so iOS/Android/social masks have no
    visible inner frame).
    """
    w, h = src.size
    trim = round(w * 0.12)  # clears squircle corner radius & rim while keeping full mark
    inner = src.crop((trim, trim, w - trim, h - trim))
    # Preserve visual scale relative to original 1024x1024 canvas
    effective_scale = inner_scale * (1.0 - 2 * 0.12)
    canvas = Image.new("RGBA", (size, size), OBSIDIAN_BG)
    inner_size = round(size * effective_scale)
    resized = inner.resize((inner_size, inner_size), Image.Resampling.LANCZOS)
    offset = (size - inner_size) // 2
    canvas.alpha_composite(resized, (offset, offset))
    return canvas.convert("RGB")


def main() -> None:
    if not SOURCE.exists():
        raise FileNotFoundError(f"Canonical logo mark not found: {SOURCE}")

    src = Image.open(SOURCE).convert("RGBA")

    # Transparent-corner squircle PNGs for browsers, Google Search, and PWA "any"
    for filename, size in [
        ("favicon-16x16.png", 16),
        ("favicon-32x32.png", 32),
        ("favicon-48x48.png", 48),
        ("voxi-favicon.png", 192),
        ("icon-512.png", 512),
    ]:
        out = src.resize((size, size), Image.Resampling.LANCZOS)
        out.save(PUBLIC / filename, "PNG", optimize=True)

    # Multi-resolution favicon.ico (16, 32, 48)
    ico_base = src.resize((48, 48), Image.Resampling.LANCZOS)
    ico_base.save(
        PUBLIC / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )

    # Apple Touch Icon (180x180, solid #0A0A0A background — iOS applies its own mask)
    apple_icon = make_full_bleed(src, 180, inner_scale=0.96)
    apple_icon.save(PUBLIC / "apple-touch-icon.png", "PNG", optimize=True)

    # PWA Maskable Icon (512x512, 82% safe-zone inner mark on solid #0A0A0A)
    maskable = make_full_bleed(src, 512, inner_scale=0.82)
    maskable.save(PUBLIC / "icon-512-maskable.png", "PNG", optimize=True)

    # Social Avatar (512x512, solid #0A0A0A square)
    social = make_full_bleed(src, 512, inner_scale=0.94)
    social.save(PUBLIC / "voxi-avatar-social.png", "PNG", optimize=True)

    print("Generated all Voxi.by favicon & PWA icon assets successfully!")


if __name__ == "__main__":
    main()
