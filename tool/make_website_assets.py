"""Brand images for the website (website/), made from the approved logo.

    python tool/make_website_assets.py

Writes the droplet-and-heart mark (never the Rotary wheel, whose use still
needs the club's written approval), the browser and phone icons, the About
picture and the link previews that WhatsApp shows (one per article). App
screens come from integration_test/marketing_screens_test.dart: when
build/marketing/ exists they are cropped and compressed too.
"""
import glob
import os
import re
import sys

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(__file__))
from make_app_icons import extract_mark  # noqa: E402

PUBLIC = 'website/public'
ASSETS = 'website/src/assets'
SHOTS = 'build/marketing'


def icons():
    mark = extract_mark()
    mark = mark.crop(mark.getbbox())
    small = mark.copy()
    small.thumbnail((400, 400), Image.LANCZOS)
    small.save(f'{ASSETS}/mark.png', optimize=True)

    icon = Image.open('assets/branding/app-icon-1024.png').convert('RGB')
    # The icon has wide margins for Android's mask; a browser tab needs less.
    tight = icon.crop((112, 92, 912, 892))
    tight.resize((48, 48), Image.LANCZOS).save(f'{PUBLIC}/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
    tight.resize((192, 192), Image.LANCZOS).save(f'{PUBLIC}/icon-192.png', optimize=True)
    icon.resize((180, 180), Image.LANCZOS).save(f'{PUBLIC}/apple-touch-icon.png', optimize=True)
    icon.resize((512, 512), Image.LANCZOS).save(f'{PUBLIC}/icon-512.png', optimize=True)


def hands():
    """The two hands from the app, without the caption baked into the bottom."""
    im = Image.open('assets/illustrations/hands_heart.png').convert('RGB')
    im = im.crop((0, 330, im.width, 1050))
    im.save(f'{ASSETS}/hands.png', optimize=True)


def previews():
    """1200 x 630 link previews: the title, the mark and the address."""
    os.makedirs(f'{PUBLIC}/og', exist_ok=True)
    titles = {'home': 'Need blood? See who can give.', 'need-blood': 'Need blood now: what to do first'}
    for path in glob.glob('website/src/content/blog/*.md'):
        with open(path, encoding='utf-8') as f:
            title = re.search(r'^title: *"?(.+?)"?$', f.read(), re.M).group(1)
        titles[f'blog-{os.path.splitext(os.path.basename(path))[0]}'] = title
    fonts = 'assets/google_fonts'
    small = ImageFont.truetype(f'{fonts}/Barlow-Medium.ttf', 32)
    mark = Image.open(f'{ASSETS}/mark.png').convert('RGBA')
    mark.thumbnail((400, 330), Image.LANCZOS)
    for name, title in titles.items():
        im = Image.new('RGB', (1200, 630), '#FCF8F2')
        d = ImageDraw.Draw(im)
        for size in range(92, 40, -4):
            font = ImageFont.truetype(f'{fonts}/Newsreader-SemiBold.ttf', size)
            lines, line = [], ''
            for word in title.split():
                if d.textlength(f'{line} {word}'.strip(), font=font) > 740:
                    lines.append(line)
                    line = word
                else:
                    line = f'{line} {word}'.strip()
            lines.append(line)
            if len(lines) <= 4:
                break
        step = round(size * 1.1)
        top = 290 - step * len(lines) // 2
        for n, text in enumerate(lines):
            d.text((80, top + n * step), text, font=font, fill='#241413')
        d.text((80, 536), 'raktabandhan.com', font=small, fill='#B81E14')
        im.paste(mark, (1120 - mark.width, 315 - mark.height // 2), mark)
        im.save(f'{PUBLIC}/og/{name}.png', optimize=True)


def screens():
    """Phone screens at twice the size they are shown, without the system bars."""
    if not os.path.isdir(SHOTS):
        print(f'no {SHOTS}/, screens left as they are')
        return
    os.makedirs(f'{ASSETS}/screens', exist_ok=True)
    # The five that components/Steps.astro shows, from a 1080x2400 phone.
    for name in ('m1_new_request', 'm4_near_you', 'm6_accepted', 'm8_chat', 'm9_thank_you'):
        im = Image.open(f'{SHOTS}/{name}.png').convert('RGB').crop((0, 110, 1080, 2340))
        im = im.resize((720, round(im.height * 720 / im.width)), Image.LANCZOS)
        im.save(f'{ASSETS}/screens/{name.split("_", 1)[1]}.png', optimize=True)


if __name__ == '__main__':
    icons()
    hands()
    previews()
    screens()
    print('done')
