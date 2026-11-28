"""Corpus-wide QA for the Tikun fonts: shape every verse of the Torah with HarfBuzz.

Checks
  Safe fonts   every divine name is substituted; lists every substituted word
               form so false positives can be reviewed.
  Trope fonts  no letter glyph survives, vowels never show, exactly one silluq
               per verse, every accent in the text produces a visible mark.
  All fonts    no .notdef glyphs.
Exit status is non-zero if any hard check fails.
"""
import json
import os
import re
import sys
from collections import Counter, defaultdict

import uharfbuzz as hb
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))
from fonttest import verse_text  # noqa: E402
from trope_defs import DOUBLE_ACCENT_VERSES  # noqa: E402

BOOKS = ["genesis", "exodus", "leviticus", "numbers", "deuteronomy"]
BOOKNAME = {"genesis": "Genesis", "exodus": "Exodus", "leviticus": "Leviticus", "numbers": "Numbers",
            "deuteronomy": "Deuteronomy"}


class Shaper:
    def __init__(self, name):
        path = os.path.join(ROOT, "docs", "fonts", name + ".ttf")
        self.font = hb.Font(hb.Face(hb.Blob.from_file_path(path)))
        tt = TTFont(path)
        self.order = tt.getGlyphOrder()
        self.cmap = tt.getBestCmap()
        self.gdef = tt["GDEF"].table.GlyphClassDef.classDefs
        self.hmtx = tt["hmtx"]
        self.glyf = tt["glyf"]

    def shape(self, text):
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        hb.shape(self.font, buf, {})
        return [self.order[i.codepoint] for i in buf.glyph_infos], buf.glyph_infos

    def inked(self, g):
        gl = self.glyf[g]
        return gl.numberOfContours != 0


def all_verses():
    for b in BOOKS:
        data = json.load(open(os.path.join(ROOT, "docs/data/books", b + ".json"), encoding="utf-8"))
        for c, ch in enumerate(data["chapters"], 1):
            for v in range(1, len(ch) + 1):
                yield b, c, v


def consonants(s):
    return re.sub(r"[^א-ת\s־-]", "", s)


def main():
    fails = 0
    reg, safe = Shaper("TikunChumash"), Shaper("TikunChumashSafe")
    sreg, ssafe = Shaper("TikunScroll"), Shaper("TikunScrollSafe")
    trope, tropeL = Shaper("TikunTrope"), Shaper("TikunTropeLetters")
    letter_names = {reg.cmap[c] for c in range(0x05D0, 0x05EB)}
    srev = {n: chr(c) for c, n in ssafe.cmap.items() if 0x05D0 <= c <= 0x05EA}
    changed = Counter()
    changed_ex = {}
    misses = []
    notdef = Counter()
    silluq_bad = []
    trope_letters_left = 0
    hidden_accent = Counter()
    scroll_mismatch = 0

    for b, c, v in all_verses():
        text = verse_text(b, c, v)
        for sh in (reg, safe, sreg, ssafe, trope, tropeL):
            names, _ = sh.shape(text)
            if ".notdef" in names:
                notdef[sh] += 1
        # --- Safe: whole-verse shaping (some rules look at neighbouring words) --
        def read_back(names):   # scroll font has no ligatures, so glyphs map 1:1
            return "".join("-" if g == "hyphen" else " " if g in ("afii57645", "space") else srev.get(g, "")
                           for g in reversed(names)).split()
        orig = [consonants(w) for w in text.replace("׀", " ").replace("־", " ").split()]
        orig = [w for w in orig if w]
        t2 = text.replace("͏", "")   # CGJ: absent from Stam, HarfBuzz hides it as a space glyph
        plain_out = read_back(sreg.shape(t2)[0])
        safe_out = read_back(ssafe.shape(t2)[0])
        assert plain_out == orig, (b, c, v, plain_out, orig)
        assert len(safe_out) == len(orig), (b, c, v)
        for w, o in zip(orig, safe_out):
            if w != o:
                changed[(w, o)] += 1
                changed_ex.setdefault((w, o), f"{b} {c}:{v}")
            if ("יהוה" in w or "אלהי" in w) and w == o:
                misses.append((w, f"{b} {c}:{v}"))
        # Chumash-safe and Scroll-safe share the rules; confirm word by word.
        for word in text.split(" "):
            if (reg.shape(word)[0] != safe.shape(word)[0]) != (sreg.shape(word)[0] != ssafe.shape(word)[0]):
                scroll_mismatch += 1
        # --- Trope -----------------------------------------------------------
        if (BOOKNAME[b], c, v) in DOUBLE_ACCENT_VERSES:
            continue
        for sh in (trope, tropeL):
            names, _ = sh.shape(text)
            trope_letters_left += sum(1 for n in names if n in letter_names)
            sil = names.count("silluq")
            if text.rstrip().endswith("׃") and sil != 1:
                silluq_bad.append((sh is tropeL, f"{b} {c}:{v}", sil))
            # every accent char -> an inked glyph
            n_acc = sum(1 for ch in text if 0x0591 <= ord(ch) <= 0x05AE)
            n_ink_marks = sum(1 for n in names if sh.gdef.get(n) == 3 and sh.inked(n) and n != "silluq")
            if n_acc != n_ink_marks:
                hidden_accent[sh is tropeL] += 1

    print("== Safe fonts: substituted word forms (consonants -> rendered) ==")
    for (k, out), n in sorted(changed.items(), key=lambda x: -x[1]):
        print(f"  {n:4d}  {k:16s} -> {out:16s}  e.g. {changed_ex[(k, out)]}")
    print(f"  total substituted words: {sum(changed.values())}")
    print(f"== Missed YHVH/Elohim words: {len(misses)}", misses[:20])
    print(f"== Scroll-safe words not matching Chumash-safe: {scroll_mismatch}")
    print(f"== .notdef: { {s.order[0] if False else k: n for k, n in notdef.items()} if notdef else 0 }")
    print(f"== Trope: letters left = {trope_letters_left}; silluq problems = {len(silluq_bad)} {silluq_bad[:10]}")
    print(f"== Trope: verses where accent count != visible mark count: {dict(hidden_accent)}")
    fails += len(misses) + scroll_mismatch + sum(notdef.values()) + trope_letters_left + len(silluq_bad) + sum(hidden_accent.values())
    print("FAIL" if fails else "PASS", fails)
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
