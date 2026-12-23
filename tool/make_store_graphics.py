"""Play Store graphics: the 512 px icon and the 1024x500 feature graphic.

Uses the droplet-and-heart mark only (never the Rotary wheel, see the
readiness checklist C9). Run from the repo root after make_app_icons.py:

    python tool/make_store_graphics.py <Newsreader.ttf> <Barlow-Medium.ttf>

Both fonts are the app's own (Google Fonts, OFL); download them once from
github.com/google/fonts (ofl/newsreader, ofl/barlow). Outputs go to
docs/publishing/store-assets/.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(__file__))
from make_app_icons import BG, extract_mark, fit  # noqa: E402

INK = (36, 20, 19)        # AppColors text, #241413
RED = (184, 30, 20)       # AppColors.brandRed, #B81E14
MUTED = (107, 83, 78)     # #6B534E
OUT = 'docs/publishing/store-assets'


def main(display_font: str, ui_font: str) -> None:
    os.makedirs(OUT, exist_ok=True)
    Image.open('assets/branding/app-icon-1024.png').resize((512, 512), Image.LANCZOS).save(f'{OUT}/play-icon-512.png')

    g = Image.new('RGB', (1024, 500), BG[:3])
    mark = fit(extract_mark(), 300, 0.92)
    g.paste(mark, (90, 100), mark)
    d = ImageDraw.Draw(g)
    title = ImageFont.truetype(display_font, 76)
    try:
        title.set_variation_by_name('SemiBold')
    except (OSError, ValueError):
        pass  # a static font file
    d.text((430, 158), 'Rakta Bandhan', font=title, fill=INK)
    d.text((434, 262), 'Blood donors near you, when it matters', font=ImageFont.truetype(ui_font, 32), fill=MUTED)
    d.rounded_rectangle((434, 322, 434 + 120, 328), radius=3, fill=RED)
    g.save(f'{OUT}/feature-graphic-1024x500.png')
    print(f'wrote {OUT}/play-icon-512.png and {OUT}/feature-graphic-1024x500.png')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
