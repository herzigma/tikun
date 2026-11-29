"""Lay our text out in the columns of a standard Torah scroll.

Inputs:
  build/tikkunio/torah/{1..245}.json   tikkun.io's scroll layout (MIT): 245 columns
                                       of 42 lines, each column opening with a vav,
                                       with the Song of the Sea and Ha'azinu set out
  docs/data/books/{id}.json            our tokens (tools/build_data.py)
Output:
  docs/data/columns.json

Only tikkun.io's line breaks are used; every word shown comes from our own text.

A "unit" is one written word of the scroll. Tokens are split after each maqaf
(the maqaf stays on the left part), since a scroll line may end inside a
maqaf group. A ketiv/qere token gives its maqaf prefix's parts, then the ketiv.
A paseq or an inverted nun is a unit of its own; section breaks are not units.
docs/js/columns.js enumerates units the same way.

columns.json:
  {"books": [book ids], "cols": [col, ...]}
  col  = [line, ...]               42 lines (a column holding the Song of the Sea has 40)
  line = [open, half, ...]         open = 1 when the rest of the line is left blank
                                   (a petucha); a blank line has no halves
  half = [frag, ...]               Ha'azinu lines have two halves; a setuma gap or
                                   the Song's spacing splits a half into fragments
  frag = [book, first unit, last unit]
"""
import difflib
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC = os.path.join(ROOT, "build", "tikkunio", "torah")
OUT = os.path.join(ROOT, "docs", "data")
BOOKS = ["genesis", "exodus", "leviticus", "numbers", "deuteronomy"]
NCOLS = 245
MAQAF, INVNUN, PASEQ = "־", "׆", "׀"


def split_maqaf(s):
    return [p for p in re.split(f"(?<={MAQAF})", s) if p]


def key(s):
    if s == PASEQ:
        return "|"
    if s == INVNUN:
        return "N"
    return re.sub(r"[^א-ת]", "", re.sub(r"</?(big|small)>", "", s))


def our_units(book):
    """Keys of a book's units, in order."""
    keys = []
    for ch in book["chapters"]:
        for toks in ch:
            for t in toks:
                if isinstance(t, str):
                    keys += [key(p) for p in split_maqaf(t)]
                elif t[0] == "k":
                    keys += [key(p) for p in split_maqaf(t[3])] if len(t) > 3 else []
                    keys.append(key(t[1]))
                elif t[0] == "|":
                    keys.append("|")
                elif t[0] == "n":
                    keys.append("N")
    return keys


def their_units(text):
    """Keys of the scroll words in one tikkun.io fragment."""
    s = text.replace("#(פ)", "").replace("͏", "")
    s = s.replace(f"({INVNUN})#", f"{INVNUN} ").replace(f"#({INVNUN})", f" {INVNUN}")
    words, group = [], None
    for w in s.split():
        if group is not None:          # inside a multi-word qere: "ketiv#[qere1 qere2]"
            group += " " + w
            if "]" in w:
                words.append(group)
                group = None
        elif "#[" in w and "]" not in w:
            group = w
        else:
            words.append(w)
    if group is not None:
        raise ValueError("unclosed ketiv/qere: " + text)
    # a word can follow the closing bracket directly: "לך#[לְכָה־ ]נָּ֨א" (Num 23:13)
    words = [p for w in words for p in re.split(r"(?<=\])(?=.)", w)]
    keys = []
    for w in words:
        written = w.split("#")[0]       # "ketiv#[qere]": the scroll has the ketiv
        keys += [key(p) for p in split_maqaf(written)]
    return [k for k in keys if k]       # a lone sof pasuk after "]" is not a word


def load_columns():
    cols = []
    for n in range(1, NCOLS + 1):
        with open(os.path.join(SRC, f"{n}.json"), encoding="utf-8") as f:
            lines = json.load(f)
        # tikkun.io leaves five blank lines between books; a scroll leaves four
        blank = [i for i, l in enumerate(lines) if not "".join(sum(l["text"], [])).strip()]
        runs = [i for i in blank if i + 4 in blank and all(i + k in blank for k in range(5))]
        for i in reversed(runs):
            del lines[i]
        cols.append(lines)
    return cols


def main():
    books = []
    for b in BOOKS:
        with open(os.path.join(OUT, "books", f"{b}.json"), encoding="utf-8") as f:
            books.append(json.load(f))
    ours = []                       # (book, unit) for each of our units, whole Torah
    our_keys = []
    for bi, bk in enumerate(books):
        ks = our_units(bk)
        ours += [(bi, u) for u in range(len(ks))]
        our_keys += ks

    cols = load_columns()
    their_keys = []
    spans = []                      # per line: [[(start, end) into their_keys, ...] per half]
    for lines in cols:
        col = []
        for line in lines:
            halves = []
            for half in line["text"]:
                fr = []
                for text in half:
                    ks = their_units(text)
                    fr.append((len(their_keys), len(their_keys) + len(ks)))
                    their_keys += ks
                halves.append(fr)
            col.append((line, halves))
        spans.append(col)

    sm = difflib.SequenceMatcher(None, our_keys, their_keys, autojunk=False)
    to_ours = [None] * len(their_keys)
    problems = []
    for op, a0, a1, b0, b1 in sm.get_opcodes():
        if op == "equal":
            for k in range(b1 - b0):
                to_ours[b0 + k] = a0 + k
        else:
            problems.append((op, our_keys[a0:a1], their_keys[b0:b1], ours[a0] if a0 < len(ours) else None))
            for k in range(b1 - b0):     # map a differing stretch proportionally
                to_ours[b0 + k] = min(a0 + (k * max(a1 - a0, 1)) // max(b1 - b0, 1), max(a0, a1 - 1))

    print(f"differences from tikkun.io's text: {len(problems)}")
    for op, a, b, at in problems:
        print(f"  {op} at {BOOKS[at[0]] if at else '?'} unit {at[1] if at else '?'}: ours {a} theirs {b}")

    out = []
    for ci, col in enumerate(spans):
        oc = []
        for li, (line, halves) in enumerate(col):
            if all(s == e for fr in halves for s, e in fr):
                oc.append([0])            # blank line
                continue
            ol = [1 if line["isPetucha"] else 0]
            for fr in halves:
                oh = []
                for s, e in fr:
                    if s == e:
                        oh.append([])     # an empty fragment still holds its place
                        continue
                    (b0, u0), (b1, u1) = ours[to_ours[s]], ours[to_ours[e - 1]]
                    if b0 != b1:
                        raise ValueError(f"column {ci + 1} line {li + 1} spans two books")
                    oh.append([b0, u0, u1])
                ol.append(oh)
            oc.append(ol)
        out.append(oc)

    # every unit must land on exactly one line, in order
    flat = [(f[0], x) for col in out for line in col for half in line[1:] for f in half if f
            for x in range(f[1], f[2] + 1)]
    if flat != ours:
        bad = next((i for i, (x, y) in enumerate(zip(flat, ours)) if x != y), None)
        raise ValueError(f"layout does not cover the text exactly once "
                         f"({len(flat)} vs {len(ours)} units; first difference at {bad})")

    with open(os.path.join(OUT, "columns.json"), "w", encoding="utf-8") as f:
        json.dump({"books": BOOKS, "cols": out}, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(SRC, "..", "LICENSE"), encoding="utf-8") as f:
        notice = f.read()
    with open(os.path.join(OUT, "columns-LICENSE.txt"), "w", encoding="utf-8", newline="\n") as f:
        f.write("columns.json holds line breaks taken from the Torah-scroll layout of tikkun.io\n"
                "(https://github.com/akivajgordon/tikkun.io), used under this license:\n\n" + notice)
    print(f"columns: {len(out)}, lines: {sum(map(len, out))}, units: {len(ours)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
