"""Build the site's data files from the downloaded sources.

Inputs (downloaded by tools/fetch_sources.sh into build/raw/):
  {Book}_mam.json      Sefaria API v3 text, version "Miqra according to the Masorah"
  {Book}_index.json    Sefaria index (Hebrew parasha names)
  hebcal_aliyot.json   hebcal-leyning aliyah table (full kriyah + weekday)

Outputs (docs/data/):
  books/{id}.json      tokens per verse + trope-combination analysis
  parashot.json        parasha / aliyah ranges
  trope.json           trope + card + combination tables
"""
import html
import json
import os
import re
import sys
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(__file__))
from trope_defs import (CARDS, CP2TROPE, DISJUNCTIVE_RANK, DOUBLE_ACCENT_VERSES,
                        FAMILIES, FAMILY_OF, TROPE, TROPES)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW = os.path.join(ROOT, "build", "raw")
OUT = os.path.join(ROOT, "docs", "data")

BOOKS = [
    ("Genesis", "genesis", "בראשית"),
    ("Exodus", "exodus", "שמות"),
    ("Leviticus", "leviticus", "ויקרא"),
    ("Numbers", "numbers", "במדבר"),
    ("Deuteronomy", "deuteronomy", "דברים"),
]

PARASHA_HE = (
    "בראשית נח|לך לך|וירא|חיי שרה|תולדות|ויצא|וישלח|וישב|מקץ|ויגש|ויחי|"
    "שמות|וארא|בא|בשלח|יתרו|משפטים|תרומה|תצוה|כי תשא|ויקהל|פקודי|"
    "ויקרא|צו|שמיני|תזריע|מצורע|אחרי מות|קדושים|אמור|בהר|בחקתי|"
    "במדבר|נשא|בהעלתך|שלח|קרח|חקת|בלק|פינחס|מטות|מסעי|"
    "דברים|ואתחנן|עקב|ראה|שפטים|כי תצא|כי תבוא|נצבים|וילך|האזינו|וזאת הברכה"
).replace("בראשית נח", "בראשית|נח").split("|")
assert len(PARASHA_HE) == 54

MAQAF, SOF_PASUQ, METEG, PASEQ ="־", "׃", "ֽ", "׀"

# --------------------------------------------------------------------------
# Parsing MAM HTML into tokens
# --------------------------------------------------------------------------
# A verse is a list of tokens:
#   "word"                    a word or maqaf-joined word group (may contain
#                             <big>/<small> markup around single letters)
#   ["|", "L"|"P"]            paseq: L = legarmeh-type (MAM bold), P = plain
#   ["k", ketiv, qere]        ketiv/qere: ketiv is unpointed, qere is pointed
#   ["b", "P"|"S"]            petucha / setuma section break
#   ["n"]                     inverted nun


def parse_verse(raw):
    s = raw
    s = re.sub(r'<sup class="footnote-marker">.*?</sup><i class="footnote">.*?</i>', "", s)
    specials = []

    def keep(tok):
        specials.append(tok)
        return f" \x01{len(specials) - 1}\x01 "

    # ketiv/qere, in either order; a maqaf-joined prefix word ("אֶת־") is kept
    # as a 4th element so it renders without a space.
    def kq(m, k, q):
        tok = ["k", m.group(k), m.group(q)]
        if m.group("pre"):
            tok.append(m.group("pre"))
        return keep(tok)
    pre = r"(?P<pre>\S+־)?"
    s = re.sub(pre + r'<span class="mam-kq"><span class="mam-kq-k">\((.*?)\)</span>\s*<span class="mam-kq-q">\[(.*?)\]</span></span>',
               lambda m: kq(m, 2, 3), s)
    s = re.sub(pre + r'<span class="mam-kq"><span class="mam-kq-q">\[(.*?)\]</span>\s*<span class="mam-kq-k">\((.*?)\)</span></span>',
               lambda m: kq(m, 3, 2), s)
    s = re.sub(r'<span class="mam-kq-trivial">(.*?)</span>', r"\1", s)
    s = re.sub(r"(?:&thinsp;)?<b>׀</b>(?:&thinsp;)?", lambda m: keep(["|", "L"]), s)
    s = re.sub(r"(?:&thinsp;)?<small>׀</small>(?:&thinsp;)?", lambda m: keep(["|", "P"]), s)
    s = re.sub(r'<span class="mam-spi-pe">\{פ\}</span>', lambda m: keep(["b", "P"]), s)
    s = re.sub(r'<span class="mam-spi-samekh">\{ס\}</span>', lambda m: keep(["b", "S"]), s)
    s = re.sub(r'<span class="mam-spi-invnun">׆</span>', lambda m: keep(["n"]), s)
    s = s.replace("<br>", " ")
    s = s.replace("&nbsp;", " ").replace("&thinsp;", " ")
    s = html.unescape(s)
    if re.search(r"<(?!/?(big|small)>)", s):   # after unescaping, so &lt;tag&gt; is caught too
        raise ValueError("unhandled markup: " + s)
    toks = []
    for w in s.split():
        m = re.fullmatch("\x01(\\d+)\x01", w)
        if w == SOF_PASUQ and toks and isinstance(toks[-1], list) and toks[-1][0] == "k":
            # a sof pasuk right after a ketiv/qere belongs to that word
            toks[-1] = ["k", toks[-1][1] + w, toks[-1][2] + w] + toks[-1][3:]
            continue
        toks.append(specials[int(m.group(1))] if m else w)
    if any(isinstance(t, str) and "\x01" in t for t in toks):
        raise ValueError("special token glued to a word: " + raw)
    return toks


def plain(word):
    return re.sub(r"</?(big|small)>", "", word)


# --------------------------------------------------------------------------
# Trope analysis
# --------------------------------------------------------------------------

def word_trope(word, next_tok):
    """Return the trope id for one word/maqaf group (or None)."""
    w = plain(word)
    accents = [CP2TROPE[ord(c)] for c in w if ord(c) in CP2TROPE]
    if w.endswith(SOF_PASUQ) and METEG in w:
        accents.append("sof_pasuk")
    if not accents:
        return None
    uniq = list(dict.fromkeys(accents))
    if len(uniq) == 1:
        t = uniq[0]
    else:
        disj = [a for a in uniq if TROPE[a]["kind"] == "D"]
        if disj:
            t = min(disj, key=DISJUNCTIVE_RANK.index)
        else:
            t = uniq[-1]
    if t == "munach" and isinstance(next_tok, list) and next_tok[:2] == ["|", "L"]:
        t = "legarmeh"
    return t


def verse_tropes(tokens):
    """[(token_index, trope_id)] for each word that carries an accent."""
    out = []
    for i, tok in enumerate(tokens):
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        if isinstance(tok, str):
            t = word_trope(tok, nxt)
        elif tok[0] == "k":
            # a qere can be two words (Gen 30:11 בָּ֣א גָ֑ד): each gets its own trope
            parts = tok[2].split()
            for j, part in enumerate(parts):
                pt = word_trope(part, nxt if j == len(parts) - 1 else None)
                if pt:
                    out.append((i, pt))
            continue
        else:
            continue
        if t:
            out.append((i, t))
    # kadma + geresh -> kadma v'azla
    for j in range(1, len(out)):
        if out[j][1] == "geresh" and out[j - 1][1] == "kadma":
            out[j] = (out[j][0], "azla")
    return out


MERGE = {  # (preceding phrase's disjunctive, this phrase's disjunctive)
    ("tipcha", "etnachta"), ("tipcha", "sof_pasuk"),
    ("pashta", "zakef_katan"), ("yetiv", "zakef_katan"),
    ("zarka", "segol"), ("legarmeh", "revia"),
}


def combos(tr):
    """Split a verse's trope sequence into teaching combinations.

    A phrase is any run of conjunctives closed by a disjunctive. A phrase
    closed by a 'servant' disjunctive (tipcha, pashta, yetiv, zarka, legarmeh)
    is merged with the phrase that follows it, matching how trope families
    are taught (e.g. mercha tipcha munach etnachta).
    """
    phrases, cur = [], []
    for idx, t in tr:
        cur.append((idx, t))
        # telisha ketana is grammatically a conjunctive, but it is taught (and
        # carded) as a stand-alone unit, so it closes its own phrase.
        if TROPE[t]["kind"] == "D" or t == "telisha_ketana":
            phrases.append(cur)
            cur = []
    if cur:
        phrases.append(cur)  # trailing conjunctives (shouldn't happen)
    merged = []
    for ph in phrases:
        if merged and (merged[-1][-1][1], ph[-1][1]) in MERGE:
            merged[-1] = merged[-1] + ph
        else:
            merged.append(ph)
    return merged


# --------------------------------------------------------------------------

def load_book(name):
    with open(os.path.join(RAW, f"{name}_mam.json"), encoding="utf-8") as f:
        return json.load(f)["versions"][0]["text"]


def main():
    os.makedirs(os.path.join(OUT, "books"), exist_ok=True)
    combo_index, combo_list = {}, []
    combo_count = Counter()
    combo_example = {}
    trope_count = Counter()
    multi = Counter()
    trans = defaultdict(Counter)   # combo -> next combo ("S" start, "E" end of verse)

    book_meta = []
    for name, bid, he in BOOKS:
        chapters = load_book(name)
        out_ch, out_tr = [], []
        for ci, ch in enumerate(chapters, 1):
            vs, ts = [], []
            for vi, raw in enumerate(ch, 1):
                toks = parse_verse(raw)
                vs.append(toks)
                if (name, ci, vi) in DOUBLE_ACCENT_VERSES:
                    ts.append(None)
                    continue
                tr = verse_tropes(toks)
                for _, t in tr:
                    trope_count[t] += 1
                for tok in toks:
                    if isinstance(tok, str):
                        acc = [c for c in plain(tok) if ord(c) in CP2TROPE]
                        if len(set(acc)) > 1:
                            multi["+".join(sorted({CP2TROPE[ord(c)] for c in acc}))] += 1
                vc = []
                prev = "S"
                for ph in combos(tr):
                    seq = tuple(t for _, t in ph)
                    if seq not in combo_index:
                        combo_index[seq] = len(combo_list)
                        combo_list.append(seq)
                    k = combo_index[seq]
                    combo_count[k] += 1
                    combo_example.setdefault(k, [bid, ci, vi])
                    vc.append([ph[0][0], ph[-1][0], k])
                    trans[prev][k] += 1
                    prev = k
                trans[prev]["E"] += 1
                ts.append(vc)
            out_ch.append(vs)
            out_tr.append(ts)
        book = {"id": bid, "name": name, "he": he, "chapters": out_ch, "combos": out_tr}
        with open(os.path.join(OUT, "books", f"{bid}.json"), "w", encoding="utf-8") as f:
            json.dump(book, f, ensure_ascii=False, separators=(",", ":"))
        book_meta.append({"id": bid, "name": name, "he": he,
                          "verses": [len(c) for c in out_ch]})
        print(f"{name}: {len(out_ch)} chapters, {sum(len(c) for c in out_ch)} verses")

    # ---- trope tables -------------------------------------------------------
    card_seqs = [tuple(c) for c in CARDS]
    combos_out = []
    for k, seq in enumerate(combo_list):
        fam = FAMILY_OF.get(seq[-1], seq[-1])
        combos_out.append({
            "seq": list(seq), "n": combo_count[k], "fam": fam,
            "card": card_seqs.index(seq) if seq in card_seqs else None,
            "ex": combo_example[k],
        })
    trope_out = {
        "tropes": [dict(TROPE[t[0]], n=trope_count[t[0]]) for t in TROPES],
        "families": [{"id": f, "en": en, "he": he} for f, en, he in FAMILIES],
        "cards": [{"seq": c, "fam": FAMILY_OF.get(c[-1], c[-1])} for c in CARDS],
        "combos": combos_out,
        # real transitions between combinations, for generating practice verses
        "trans": {str(a): [[b, n] for b, n in nxt.most_common()] for a, nxt in trans.items()},
    }
    with open(os.path.join(OUT, "trope.json"), "w", encoding="utf-8") as f:
        json.dump(trope_out, f, ensure_ascii=False, separators=(",", ":"))

    # ---- parashot ------------------------------------------------------------
    hebcal = json.load(open(os.path.join(RAW, "hebcal_aliyot.json"), encoding="utf-8"))
    he_names = PARASHA_HE
    parashot = []

    def rng(pair):
        (c1, v1), (c2, v2) = (map(int, pair[0].split(":")), map(int, pair[1].split(":")))
        return [c1, v1, c2, v2]

    for key, p in hebcal.items():
        nums = p["num"] if isinstance(p["num"], list) else [p["num"]]
        he = "־".join(he_names[n - 1] for n in nums)
        fk = p["fullkriyah"]
        aliyot = [rng(fk[str(i)]) for i in range(1, 8)]
        entry = {
            "id": re.sub(r"[^a-z]+", "-", key.lower()).strip("-"),
            "name": key, "he": he, "num": nums, "book": BOOKS[p["book"] - 1][1],
            "aliyot": aliyot,
            "range": [aliyot[0][0], aliyot[0][1], aliyot[6][2], aliyot[6][3]],
        }
        if "M" in fk:
            entry["maftir"] = rng(fk["M"])
        if "weekday" in p:
            entry["weekday"] = [rng(p["weekday"][str(i)]) for i in range(1, 4)]
        parashot.append(entry)
    with open(os.path.join(OUT, "parashot.json"), "w", encoding="utf-8") as f:
        json.dump({"books": book_meta, "parashot": parashot}, f, ensure_ascii=False, indent=1)

    # ---- report ---------------------------------------------------------------
    print("parashot:", len(parashot))
    print("distinct combos:", len(combo_list), "total:", sum(combo_count.values()))
    covered = sum(combo_count[k] for k, s in enumerate(combo_list) if s in card_seqs)
    print(f"card coverage: {covered / sum(combo_count.values()):.1%} of combinations match one of the 29 cards")
    print("top combos:")
    for k, n in combo_count.most_common(40):
        mark = "*" if combo_list[k] in card_seqs else " "
        print(f"  {mark}{n:5d}  {' '.join(combo_list[k])}")
    print("multi-accent words:", multi.most_common(15))
    print("tropes:", trope_count.most_common())


if __name__ == "__main__":
    main()
