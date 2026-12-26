"""The picture that WhatsApp, Instagram and other apps show for a link to a workshop.

It is drawn from the database, so a new date or fee in admin changes the picture too.
The background (picture/base.png) is base.svg, saved as a picture of 1200 x 630.
"""
import hashlib
import io
import re
from functools import lru_cache
from pathlib import Path
from typing import NamedTuple

from PIL import Image, ImageDraw, ImageFont

from .models import Workshop

FILES = Path(__file__).parent / "picture"
SIZE = (1200, 630)
TITLE, FACTS = "BricolageGrotesque-ExtraBold.ttf", "IBMPlexMono-Medium.ttf"
# The same colours as in frontend/src/styles.css
INK, PANEL, WHITE, LAVENDER, YELLOW = "#1e1033", "#2d1b4e", "#ffffff", "#c9b8f4", "#ffe04a"
LEFT, WIDTH = 56, 824  # the place for text. The tube stands on the right.
NOT_IN_FONT = re.compile(r"[^ -~\u00a1-\u017e–—‘’“”•…₹]")  # for example emojis


class Texts(NamedTuple):
    """Everything that is written on the picture."""
    hook: str
    date: str = ""
    time: str = ""
    note: str = ""  # the fee, or "Full"


WEBSITE = Texts("Live online AI healthcare workshops")  # for pages that are not about one workshop


def rupees(amount: int) -> str:
    """1499 -> "₹1,499" and 100000 -> "₹1,00,000" """
    lakhs, rest = divmod(amount, 100_000)
    return f"₹{lakhs},{rest // 1000:02},{rest % 1000:03}" if lakhs else f"₹{rest:,}"


def clock(minutes: int) -> str:
    hour, minute = divmod(minutes % 1440, 60)
    return f"{hour % 12 or 12}:{minute:02} {'AM' if hour < 12 else 'PM'}"


def texts(w: Workshop, state: str) -> Texts:
    """The same words as on the website (frontend/src/app/shared/format.ts)."""
    time = "" if state == "completed" else "Time will be announced soon"
    if w.start_time:
        hour, minute = map(int, w.start_time.split(":"))
        start = hour * 60 + minute
        zone = "IST" if w.timezone == "Asia/Kolkata" else f"({w.timezone.replace('_', ' ')})"
        time = f"{clock(start)} to {clock(start + w.duration_minutes)} {zone}"
    amounts = [fee["amount"] for fee in w.fees]
    fee = ("from " if len(set(amounts)) > 1 else "") + rupees(min(amounts)) if amounts else ""
    hook = " ".join(NOT_IN_FONT.sub("", w.hook).split()) or " ".join(NOT_IN_FONT.sub("", w.title).split())
    return Texts(hook=hook, date=f"{w.date:%a}, {w.date.day} {w.date:%b} {w.date.year}", time=time,
                 note={"upcoming": fee, "full": "Full", "completed": "Completed"}[state])


def address(w: Workshop, state: str) -> str:
    """Apps keep a picture for a long time. After a change it has a new address, so they get the new one."""
    version = hashlib.sha256("\n".join(texts(w, state)).encode()).hexdigest()[:10]
    return f"/api/workshops/{w.slug}/link-picture.png?v={version}"


@lru_cache(maxsize=200)
def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    # "Basic" gives the same result on every computer.
    return ImageFont.truetype(FILES / name, size, layout_engine=ImageFont.Layout.BASIC)


def fit(text: str, name: str, size: int, width: float) -> ImageFont.FreeTypeFont:
    """The font in this size, or smaller if the text is too long."""
    while size > 12 and font(name, size).getlength(text) > width:
        size -= 1
    return font(name, size)


def split_hook(hook: str) -> tuple[list[str], list[str]]:
    """The last words get the yellow highlighter (the same rule as splitHook on the website)."""
    words = hook.split()
    count = 2 if len(words) > 1 and len(words[-2]) > 3 else 1
    return words[:-count], words[-count:]


Line = list[tuple[str, bool]]  # words, and if they are highlighted


def wrap(words: Line, f: ImageFont.FreeTypeFont, width: float) -> list[Line]:
    lines: list[Line] = [[]]
    for word in words:
        if lines[-1] and f.getlength(" ".join(w for w, _ in [*lines[-1], word])) > width:
            lines.append([])
        lines[-1].append(word)
    return lines


def headline(hook: str, height: int) -> tuple[ImageFont.FreeTypeFont, list[Line]]:
    """The largest letters that fit, in lines of about the same length."""
    start, key = split_hook(hook)
    for size in range(116, 20, -4):
        f = font(TITLE, size)
        together = f.getlength(" ".join(key)) <= WIDTH
        words = [(w, False) for w in start] + [(w, True) for w in ([" ".join(key)] if together else key)]
        widest = max(f.getlength(w) for w, _ in words)
        lines = wrap(words, f, WIDTH)
        if widest <= WIDTH and len(lines) * size * 1.1 <= height:
            break
    for width in range(WIDTH, int(widest), -10):
        narrower = wrap(words, f, width)
        if len(narrower) > len(lines):
            break
        lines = narrower
    return f, lines


def tile(image: Image.Image, box: tuple[int, int, int, int], colour: str) -> None:
    """Pillow draws round corners with small steps. Drawing them 4 times larger removes the steps."""
    size = (box[2] - box[0], box[3] - box[1])
    mask = Image.new("L", (size[0] * 4, size[1] * 4))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] * 4 - 1, size[1] * 4 - 1), 88, fill=255)
    image.paste(colour, box, mask.resize(size, Image.Resampling.LANCZOS))


@lru_cache(maxsize=32)
def draw(t: Texts) -> bytes:
    image = Image.open(FILES / "base.png").convert("RGB")
    pen = ImageDraw.Draw(image)

    if t.hook:
        top, height = 146, 296 if t.date else 438
        f, lines = headline(t.hook, height)
        step = f.size * 1.1
        baseline = top + (height - step * len(lines)) / 2 + f.size * 0.88
        rows = []
        for number, line in enumerate(lines):
            y = baseline + number * step
            plain, key = (" ".join(w for w, marked in line if marked == want) for want in (False, True))
            edge = f.size * 0.12
            x = LEFT + (f.getlength(plain + " ") + edge * 0.8 if plain and key else 0)
            if key:
                pen.rectangle((x - edge, y - f.size * 0.81, x + f.getlength(key) + edge, y + f.size * 0.175),
                              fill=YELLOW)
            rows += [(LEFT, y, plain, WHITE), (x, y, key, INK)]
        for x, y, text, colour in rows:  # after all yellow boxes, so they cover no letters
            pen.text((x, y), text, colour, f, anchor="ls")

    top, bottom, space, right = 462, 584, 28, LEFT - 10
    if t.date:
        date, time = font(FACTS, 46), fit(t.time, FACTS, 30, 500)
        right = LEFT + 2 * space + round(max(date.getlength(t.date), time.getlength(t.time)))
        tile(image, (LEFT, top, right, bottom), LAVENDER)
        pen.text((LEFT + space, top + (56 if t.time else 77)), t.date, INK, date, anchor="ls")
        pen.text((LEFT + space, top + 97), t.time, INK, time, anchor="ls")
    if t.note:
        note = fit(t.note, FACTS, 56, LEFT + WIDTH - right - 10 - 2 * space)
        box = (right + 10, top, right + 10 + 2 * space + round(note.getlength(t.note)), bottom)
        tile(image, box, PANEL)
        pen.text((box[0] + space, (top + bottom) / 2), t.note, WHITE, note, anchor="lm")

    file = io.BytesIO()
    image.save(file, "PNG", optimize=True)
    return file.getvalue()
