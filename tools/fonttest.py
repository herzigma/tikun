"""Render sample verses in every Tikun font (HarfBuzz + FreeType) for visual QA."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from render import render
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
FONTS = ["TikunChumash", "TikunChumashSafe", "TikunScroll", "TikunScrollSafe", "TikunTrope", "TikunTropeLetters"]
_books = {}


def verse_text(book, c, v, mode="qere"):
    if book not in _books:
        _books[book] = json.load(open(os.path.join(ROOT, "docs/data/books", book + ".json"), encoding="utf-8"))
    out = []
    for t in _books[book]["chapters"][c - 1][v - 1]:
        if isinstance(t, str):
            out.append(re.sub(r"</?(big|small)>", "", t))
        elif t[0] == "|":
            out.append("׀")
        elif t[0] == "k":
            w = t[1] if mode == "ketiv" else t[2]
            out.append((t[3] if len(t) > 3 else "") + w)
        elif t[0] == "n":
            out.append("׆")
    return " ".join(out)


def sheet(lines, out, size=40, fonts=FONTS):
    imgs = [Image.open(render(os.path.join(ROOT, "docs/fonts", f + ".ttf"), lines,
                              os.path.join(ROOT, "build/test", f"_{f}.png"), size=size, label=f)) for f in fonts]
    W = max(i.width for i in imgs)
    canvas = Image.new("L", (W, sum(i.height for i in imgs)), 255)
    y = 0
    for i in imgs:
        canvas.paste(i, (W - i.width, y)); y += i.height
    canvas.save(out)
    return out


if __name__ == "__main__":
    refs = [a.split(":") for a in sys.argv[2:]]
    lines = [verse_text(b, int(c), int(v)) for b, c, v in refs]
    sheet(lines, sys.argv[1])
