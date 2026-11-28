"""Build the Tikun font family.

  Tikun Chumash        block letters, vowels + te'amim        (from Ezra SIL, OFL)
  Tikun Chumash Safe   same, divine names substituted          (from Ezra SIL, OFL)
  Tikun Scroll         STaM letters only; marks/sof pasuk      (from Stam Ashkenaz CLM,
                       hidden, maqaf -> word space              GPL2 + font exception)
  Tikun Scroll Safe    same, divine names substituted
  Tikun Trope          every word -> one equal-size block, te'amim + punctuation only
  Tikun Trope Letters  every letter -> one equal-width block (shows word length and
                       where the accent falls), te'amim + punctuation only

Every font accepts the *same* fully pointed Unicode text; switching the font
switches the view. All behaviour is in GSUB/GPOS, applied through 'ccmp' so it
runs in browsers, Word, LibreOffice, InDesign, etc.

Run:  python tools/build_fonts.py      (sources in build/fontsrc, output in docs/fonts)
"""
import os
import sys
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import otTables
from fontTools import subset

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC = os.path.join(ROOT, "build", "fontsrc")
OUT = os.path.join(ROOT, "docs", "fonts")
EZRA = os.path.join(SRC, "ezra", "EzraSIL2.51", "SILEOT.ttf")
STAM = os.path.join(SRC, "culmus", "culmus-0.140", "StamAshkenazCLM.ttf")
NOTO = os.path.join(SRC, "noto", "NotoSerifHebrew", "unhinted", "ttf", "NotoSerifHebrew-Regular.ttf")
NOTO_SCALE = 2.5     # Noto upm 1000 -> Ezra 2048, enlarged to Ezra's mark size
VERSION = "1.000"

LETTERS = list(range(0x05D0, 0x05EB)) + [0x05F0, 0x05F1, 0x05F2]
ALL_MARKS = [c for c in range(0x0591, 0x05C8) if c not in (0x05BE, 0x05C0, 0x05C3, 0x05C6)]
VOWELS_ETC = [c for c in range(0x05B0, 0x05C8) if c in ALL_MARKS] + [0x05AF]

# te'amim placement classes (used by the Trope fonts)
ABOVE_C = [0x0593, 0x0594, 0x0595, 0x0597, 0x059C, 0x059D, 0x059E, 0x059F, 0x05A1, 0x05A8, 0x05AB, 0x05AC]
BELOW_C = [0x0591, 0x0596, 0x059B, 0x05A2, 0x05A3, 0x05A4, 0x05A5, 0x05A6, 0x05A7, 0x05AA]
POST = [0x0592, 0x0598, 0x0599, 0x05A9, 0x05AE]       # postpositive: above, left end of word
PRE_ABOVE = [0x05A0]                                   # telisha gedola: above, right end
PRE_BELOW = [0x059A, 0x05AD]                           # yetiv, dehi: below, right end
DOUBLING_POST = [0x0598, 0x0599, 0x05A9, 0x05AE]       # repeated on the stressed letter
MARK_SCALE = 1.35                                      # te'amim enlargement in the Trope fonts

LICENSE_OFL = ("This Font Software is licensed under the SIL Open Font License, Version 1.1. "
               "Derived from Ezra SIL 2.51 (c) SIL International; Hebrew layout (c) Ralph Hancock "
               "and John Hudson (MIT). Cantillation marks from Noto Serif Hebrew (c) 2022 The Noto "
               "Project Authors. Modifications (c) 2026 the Tikun contributors.")
LICENSE_GPL = ("GNU General Public License v2 with font exception. Derived from Stam Ashkenaz CLM "
               "(c) 2007-2010 Yoram Gnat, Culmus project. Modifications (c) 2026 the Tikun contributors. "
               "As a special exception, if you create a document which uses this font, and "
               "embed this font or unaltered portions of this font into the document, this font does "
               "not by itself cause the resulting document to be covered by the GNU General Public "
               "License.")


# ----------------------------------------------------------------------------
# helpers
# ----------------------------------------------------------------------------

def rename(font, family, license_text, license_url, description):
    name = font["name"]
    keep = []
    for rec in name.names:
        if rec.nameID in (0, 7, 8, 9, 11, 12):
            keep.append(rec)
    name.names = keep
    ps = family.replace(" ", "") + "-Regular"
    for nid, val in [(1, family), (2, "Regular"), (3, f"{VERSION};TIKUN;{ps}"), (4, family),
                     (5, f"Version {VERSION}"), (6, ps), (10, description), (13, license_text),
                     (14, license_url), (16, family), (17, "Regular")]:
        name.setName(val, nid, 3, 1, 0x409)
        name.setName(val, nid, 1, 0, 0)
    font["head"].fontRevision = float(VERSION)
    if "CFF " in font:
        raise ValueError("expected TrueType outlines")


def add_empty_glyph(font, gname, advance=0, glyph_class=1):
    if gname in font.getGlyphOrder():
        return
    order = font.getGlyphOrder() + [gname]
    font.setGlyphOrder(order)
    font["glyf"].glyphs[gname] = TTGlyphPen(None).glyph()
    font["glyf"].glyphOrder = order
    font["hmtx"].metrics[gname] = (advance, 0)
    set_gdef_class(font, gname, glyph_class)


def set_gdef_class(font, gname, cls):
    if "GDEF" in font and font["GDEF"].table.GlyphClassDef is not None:
        font["GDEF"].table.GlyphClassDef.classDefs[gname] = cls


def set_glyph(font, gname, pen_fn, advance):
    """(Re)define glyph outline via a drawing function taking a pen."""
    order = font.getGlyphOrder()
    if gname not in order:
        order = order + [gname]
        font.setGlyphOrder(order)
        font["glyf"].glyphOrder = order
    tt = TTGlyphPen(None)
    pen_fn(Cu2QuPen(tt, max_err=1.0, reverse_direction=True))
    font["glyf"].glyphs[gname] = tt.glyph()
    font["hmtx"].metrics[gname] = (advance, 0)


def copy_glyph(font, src, dst, transform=None, advance=None):
    gs = font.getGlyphSet()
    rec = DecomposingRecordingPen(gs)
    gs[src].draw(rec)

    def draw(pen):
        target = TransformPen(pen, transform) if transform else pen
        rec.replay(target)
    tt = TTGlyphPen(None)
    draw(tt)
    order = font.getGlyphOrder()
    if dst not in order:
        order = order + [dst]
        font.setGlyphOrder(order)
        font["glyf"].glyphOrder = order
    font["glyf"].glyphs[dst] = tt.glyph()
    font["hmtx"].metrics[dst] = (advance if advance is not None else font["hmtx"][src][0], 0)


def bounds(font, gname):
    gs = font.getGlyphSet()
    bp = BoundsPen(gs)
    gs[gname].draw(bp)
    return bp.bounds


def curve_marks(font):
    """Swap Ezra's straight-stroke te'amim for Noto Serif Hebrew's curved ones.
    Each new mark keeps the old one's horizontal centre and the edge that faces
    the letter (bottom for marks above, top for marks below), so Ezra's own
    mark positioning still applies."""
    noto = TTFont(NOTO)
    ncm, cm = noto.getBestCmap(), font.getBestCmap()
    ngs = noto.getGlyphSet()
    targets = {cm[c]: ncm[c] for c in range(0x0591, 0x05AF) if c in cm and c in ncm}
    old = {g: bounds(font, g) for g in targets}      # before any composite loses its parts
    for g, n in targets.items():
        rec = DecomposingRecordingPen(ngs)
        ngs[n].draw(rec)
        bp = BoundsPen(None)
        rec.replay(TransformPen(bp, Transform().scale(NOTO_SCALE)))
        nb, ob = bp.bounds, old[g]
        dx = (ob[0] + ob[2]) / 2 - (nb[0] + nb[2]) / 2
        dy = ob[1] - nb[1] if ob[1] >= 0 else ob[3] - nb[3]
        tt = TTGlyphPen(None)
        rec.replay(TransformPen(tt, Transform().translate(dx, dy).scale(NOTO_SCALE)))
        glyph = tt.glyph()
        glyph.recalcBounds(font["glyf"])
        font["glyf"].glyphs[g] = glyph
        font["hmtx"].metrics[g] = (font["hmtx"][g][0], glyph.xMin)


def rounded_rect(pen, x0, y0, x1, y1, r, round_left=True, round_right=True):
    """Clockwise-in-y-up (TrueType outer) rounded rectangle drawn with cubics."""
    k = 0.5523 * r
    rl = r if round_left else 0
    rr = r if round_right else 0
    pen.moveTo((x0 + rl, y0))
    pen.lineTo((x1 - rr, y0))
    if rr:
        pen.curveTo((x1 - rr + k, y0), (x1, y0 + rr - k), (x1, y0 + rr))
    pen.lineTo((x1, y1 - rr))
    if rr:
        pen.curveTo((x1, y1 - rr + k), (x1 - rr + k, y1), (x1 - rr, y1))
    pen.lineTo((x0 + rl, y1))
    if rl:
        pen.curveTo((x0 + rl - k, y1), (x0, y1 - rl + k), (x0, y1 - rl))
    pen.lineTo((x0, y0 + rl))
    if rl:
        pen.curveTo((x0, y0 + rl - k), (x0 + rl - k, y0), (x0 + rl, y0))
    pen.closePath()


def rounded_rect_reversed(pen, x0, y0, x1, y1, r, round_left=True, round_right=True):
    """Same rectangle, opposite winding (a hole)."""
    k = 0.5523 * r
    rl = r if round_left else 0
    rr = r if round_right else 0
    pen.moveTo((x0 + rl, y0))
    if rl:
        pen.curveTo((x0 + rl - k, y0), (x0, y0 + rl - k), (x0, y0 + rl))
    pen.lineTo((x0, y1 - rl))
    if rl:
        pen.curveTo((x0, y1 - rl + k), (x0 + rl - k, y1), (x0 + rl, y1))
    pen.lineTo((x1 - rr, y1))
    if rr:
        pen.curveTo((x1 - rr + k, y1), (x1, y1 - rr + k), (x1, y1 - rr))
    pen.lineTo((x1, y0 + rr))
    if rr:
        pen.curveTo((x1, y0 + rr - k), (x1 - rr + k, y0), (x1 - rr, y0))
    pen.lineTo((x0 + rl, y0))
    pen.closePath()


def outlined_box(x0, y0, x1, y1, r, stroke, round_left=True, round_right=True, open_left=False, open_right=False):
    """Pen function for a rounded outline box. open_* draws only the top and
    bottom rails on that side (so neighbouring glyphs join into one long box)."""
    def draw(pen):
        if not open_left and not open_right:
            rounded_rect(pen, x0, y0, x1, y1, r, round_left, round_right)
            rounded_rect_reversed(pen, x0 + stroke, y0 + stroke, x1 - stroke, y1 - stroke,
                                  max(r - stroke, 1), round_left, round_right)
            return
        # rails
        lx = x0 if open_left else x0 + r
        rx = x1 if open_right else x1 - r
        for (a, b) in ((y0, y0 + stroke), (y1 - stroke, y1)):
            pen.moveTo((lx, a)); pen.lineTo((rx, a)); pen.lineTo((rx, b)); pen.lineTo((lx, b)); pen.closePath()
        # caps
        if not open_right:
            cap(pen, x1 - 2 * r, y0, x1, y1, r, stroke, side="right")
        if not open_left:
            cap(pen, x0, y0, x0 + 2 * r, y1, r, stroke, side="left")
    return draw


def cap(pen, x0, y0, x1, y1, r, stroke, side):
    """One rounded end of an outlined box: a stroked half-stadium of width r."""
    k = 0.5523 * r
    ri = max(r - stroke, 1)
    ki = 0.5523 * ri
    if side == "right":
        cx = x1 - r
        pen.moveTo((cx, y0))
        pen.curveTo((cx + k, y0), (x1, y0 + r - k), (x1, y0 + r))
        pen.lineTo((x1, y1 - r))
        pen.curveTo((x1, y1 - r + k), (cx + k, y1), (cx, y1))
        pen.lineTo((cx, y1 - stroke))
        pen.curveTo((cx + ki, y1 - stroke), (cx + ri, y1 - r + ki), (cx + ri, y1 - r))
        pen.lineTo((cx + ri, y0 + r))
        pen.curveTo((cx + ri, y0 + r - ki), (cx + ki, y0 + stroke), (cx, y0 + stroke))
        pen.closePath()
    else:
        cx = x0 + r
        pen.moveTo((cx, y1))
        pen.curveTo((cx - k, y1), (x0, y1 - r + k), (x0, y1 - r))
        pen.lineTo((x0, y0 + r))
        pen.curveTo((x0, y0 + r - k), (cx - k, y0), (cx, y0))
        pen.lineTo((cx, y0 + stroke))
        pen.curveTo((cx - ki, y0 + stroke), (cx - ri, y0 + r - ki), (cx - ri, y0 + r))
        pen.lineTo((cx - ri, y1 - r))
        pen.curveTo((cx - ri, y1 - r + ki), (cx - ki, y1 - stroke), (cx, y1 - stroke))
        pen.closePath()


def save(font, fname, woff2=True):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, fname + ".ttf")
    font.save(path)
    if woff2:
        f2 = TTFont(path)
        f2.flavor = "woff2"
        f2.save(os.path.join(OUT, fname + ".woff2"))
    print("wrote", path)
    return path


def glyph_names(font, cps):
    cm = font.getBestCmap()
    return [cm[c] for c in cps if c in cm]


def fea_class(names):
    return "[" + " ".join(names) + "]"


# ----------------------------------------------------------------------------
# Divine-name substitution (the "Safe" fonts)
# ----------------------------------------------------------------------------
#
#   יהוה  -> יקוק     (anywhere, incl. prefixes ליהוה, ויהוה, ...)
#   אלהי* -> אלקי*    (אלהים, אלהיך, לאלהים, האלהים, ...)
#   אלוה  -> אלוק ;  אלהּ (with mappiq) -> אלק
#   אֵל   -> א-ל      (tsere; whole word, optional one-letter prefix)
#   אֲדֹנָי -> אד-ני  (qamats under nun; whole word)
#   שַׁדַּי -> שד-י    (dagesh in dalet; whole word)
#   יָהּ   -> י-ה      (mappiq; whole word)
#   אֶהְיֶה אֲשֶׁר אֶהְיֶה / אֶהְיֶה שְׁלָחַנִי (Ex 3:14) -> א-היה
#
# Vowel/trope marks stay attached, so the substituted forms keep their te'amim.
# Two-stage trick for vowel-dependent names: stage 1 (marks ignored) tags a
# whole-word candidate by swapping one letter for a temporary clone; stage 2
# (mark-filtered) checks the vowel and inserts the dash; stage 3 reverts any
# remaining clones. All of it finishes inside GSUB, so the clones never need
# positioning data.

def divine_name_fea(font, hyphen):
    cm = font.getBestCmap()
    g = lambda cp: cm[cp]
    A, D, H, V, Y, L, N, Q, SH, R = (g(0x05D0), g(0x05D3), g(0x05D4), g(0x05D5), g(0x05D9),
                                     g(0x05DC), g(0x05E0), g(0x05E7), g(0x05E9), g(0x05E8))
    TSERE, QAMATS, DAGESH = g(0x05B5), g(0x05B8), g(0x05BC)
    LET = fea_class(glyph_names(font, LETTERS))
    PREFIX = fea_class(glyph_names(font, [0x05D5, 0x05D4, 0x05DC, 0x05D1, 0x05DB, 0x05DE]))  # not ש: שֹׁאֵל "asks"
    NONPREFIX = fea_class([n for n in glyph_names(font, LETTERS) if n not in PREFIX[1:-1].split()])
    SPACE = cm[0x20]
    HET = g(0x05D7)
    KAF, BET, FNUN, MAQAF, TAV = g(0x05DB), g(0x05D1), g(0x05DF), g(0x05BE), g(0x05EA)
    # temporary clones
    clones = {"L.c": L, "N.c": N, "Y.c": Y, "H.c": H}
    return clones, f"""
@LET = {LET};
@PREFIX = {PREFIX};
@NONPREFIX = {NONPREFIX};
@SM_TSERE = [{TSERE}];
@SM_QAMATS = [{QAMATS}];
@SM_DAGESH = [{DAGESH}];

lookup TOQOF {{ sub {H} by {Q}; }} TOQOF;
lookup DASH_BEFORE_L {{ sub L.c by {hyphen} {L}; }} DASH_BEFORE_L;
lookup DASH_BEFORE_N {{ sub N.c by {hyphen} {N}; }} DASH_BEFORE_N;
lookup DASH_BEFORE_Y {{ sub Y.c by {hyphen} {Y}; }} DASH_BEFORE_Y;
lookup DASH_BEFORE_H {{ sub H.c by {hyphen} {H}; }} DASH_BEFORE_H;
lookup DASH_PLAIN_H {{ sub {H} by {hyphen} {H}; }} DASH_PLAIN_H;
lookup HC_TOQOF {{ sub H.c by {Q}; }} HC_TOQOF;

# --- stage 0: consonant-only names ---------------------------------------
lookup NAMES_PLAIN {{
  lookupflag IgnoreMarks;
  sub {Y} {H}' lookup TOQOF {V}' {H}' lookup TOQOF;          # YHVH
  sub {A} {L} {H}' lookup TOQOF {Y};                         # Elohim family
  sub {A} {L} {V} {H}' lookup TOQOF {Y};                      # plene Elohim (outside the Torah)
  ignore sub @LET @LET {A} {L} {V} {H}';                       # whole word, optional prefix
  ignore sub @NONPREFIX {A} {L} {V} {H}';
  ignore sub {A} {L} {V} {H}' @LET;
  sub {A} {L} {V} {H}' lookup TOQOF;                          # Eloah
  # Ehyeh asher ehyeh / ehyeh shelachani (Ex 3:14)
  # (the second occurrence sees the dash already inserted in the first)
  sub {A} {H}' lookup DASH_PLAIN_H {Y} {H} {SPACE} {A} {SH} {R};
  sub {A} {hyphen} {H} {Y} {H} {SPACE} {A} {SH} {R} {SPACE} {A} {H}' lookup DASH_PLAIN_H {Y} {H};
  sub {A} {H}' lookup DASH_PLAIN_H {Y} {H} {SPACE} {SH} {L} {HET} {N} {Y};
}} NAMES_PLAIN;

# --- stage 1: tag whole-word candidates (marks ignored) ---------------------
lookup TAG_L {{ sub {L} by L.c; }} TAG_L;
lookup TAG_N {{ sub {N} by N.c; }} TAG_N;
lookup TAG_Y {{ sub {Y} by Y.c; }} TAG_Y;
lookup TAG_H {{ sub {H} by H.c; }} TAG_H;
lookup NAMES_TAG {{
  lookupflag IgnoreMarks;
  # El: [prefix] alef lamed, whole word
  ignore sub @LET @LET {A} {L}';
  # ha'el is usually "these" (ha-arim ha-el); it is the Name after anochi or
  # before a he- adjective (ha-el ha-ne'eman, ha-el ha-gadol).
  ignore sub @LET {H} {A} {L}';
  sub {A} {N} {KAF} {Y} {SPACE} {H} {A} {L}' lookup TAG_L;
  sub {H} {A} {L}' lookup TAG_L {SPACE} {H};
  ignore sub {H} {A} {L}';
  # le-el yadi / le-el yadecha = "in (my) power"; ben-la'el is a name (Num 3:24)
  ignore sub {L} {A} {L}' {SPACE} {Y} {D};
  ignore sub {BET} {FNUN} {MAQAF} {L} {A} {L}';
  # Beth-El is a place name (written out in full as a town name today)
  ignore sub {BET} {Y} {TAV} {MAQAF} {A} {L}';
  ignore sub @NONPREFIX {A} {L}';
  ignore sub {A} {L}' @LET;
  sub {A} {L}' lookup TAG_L;
  # Adonai: alef dalet nun yod, whole word
  ignore sub @LET {A} {D} {N}' {Y};
  ignore sub {A} {D} {N}' {Y} @LET;
  sub {A} {D} {N}' lookup TAG_N {Y};
  # Shaddai: shin dalet yod, whole word
  ignore sub @LET {SH} {D} {Y}';
  ignore sub {SH} {D} {Y}' @LET;
  sub {SH} {D} {Y}' lookup TAG_Y;
  # Yah: yod he, whole word
  ignore sub @LET {Y} {H}';
  ignore sub {Y} {H}' @LET;
  sub {Y} {H}' lookup TAG_H;
  # Eloah without vav: alef lamed he, whole word (needs mappiq, checked below)
  ignore sub @LET {A} {L} {H}';
  ignore sub {A} {L} {H}' @LET;
  sub {A} {L} {H}' lookup TAG_H;
}} NAMES_TAG;

# --- stage 2: vowel checks --------------------------------------------------
lookup NAMES_EL {{
  lookupflag UseMarkFilteringSet @SM_TSERE;
  sub {A} {TSERE} L.c' lookup DASH_BEFORE_L;
}} NAMES_EL;
lookup NAMES_ADONAI {{
  lookupflag UseMarkFilteringSet @SM_QAMATS;
  sub {A} {D} N.c' lookup DASH_BEFORE_N {QAMATS} {Y};
}} NAMES_ADONAI;
lookup NAMES_DAGESH {{
  lookupflag UseMarkFilteringSet @SM_DAGESH;
  sub {SH} {D} {DAGESH} Y.c' lookup DASH_BEFORE_Y;            # Shaddai
  sub {A} {L} H.c' lookup HC_TOQOF {DAGESH};                  # Eloah (mappiq)
  sub {Y} H.c' lookup DASH_BEFORE_H {DAGESH};                 # Yah (mappiq)
}} NAMES_DAGESH;

# --- stage 3: revert untouched candidates ----------------------------------
lookup NAMES_REVERT {{
  sub L.c by {L};
  sub N.c by {N};
  sub Y.c by {Y};
  sub H.c by {H};
}} NAMES_REVERT;

feature ccmp {{
  lookup NAMES_PLAIN;
  lookup NAMES_TAG;
  lookup NAMES_EL;
  lookup NAMES_ADONAI;
  lookup NAMES_DAGESH;
  lookup NAMES_REVERT;
}} ccmp;
"""


def prepend_gsub(font, fea_text, clones):
    """Compile fea_text and run its lookups *before* the font's own GSUB."""
    for clone in clones:
        add_empty_glyph(font, clone, 0, glyph_class=1)
    tmp = TTFont()
    tmp.setGlyphOrder(font.getGlyphOrder())
    tmp["GDEF"] = newTable("GDEF")
    tmp["GDEF"].table = otTables.GDEF()
    tmp["GDEF"].table.Version = 0x00010000
    addOpenTypeFeaturesFromString(tmp, fea_text, tables={"GSUB", "GDEF"})
    new = tmp["GSUB"].table
    n_new = len(new.LookupList.Lookup)
    gsub = font["GSUB"].table

    def shift(lookup):
        for st in lookup.SubTable:
            for attr in ("SubstLookupRecord", "SubstLookupRecords"):
                for rec in getattr(st, attr, None) or []:
                    rec.LookupListIndex += n_new
            for attr in ("SubRuleSet", "SubClassSet", "ChainSubRuleSet", "ChainSubClassSet"):
                for rs in getattr(st, attr, None) or []:
                    if rs is None:
                        continue
                    for r in getattr(rs, "SubRule", None) or getattr(rs, "SubClassRule", None) or \
                            getattr(rs, "ChainSubRule", None) or getattr(rs, "ChainSubClassRule", None) or []:
                        for rec in r.SubstLookupRecord:
                            rec.LookupListIndex += n_new
            if lookup.LookupType == 7:
                raise NotImplementedError("extension lookups")

    for lk in gsub.LookupList.Lookup:
        shift(lk)
    for fr in gsub.FeatureList.FeatureRecord:
        fr.Feature.LookupListIndex = [i + n_new for i in fr.Feature.LookupListIndex]
    gsub.LookupList.Lookup = list(new.LookupList.Lookup) + list(gsub.LookupList.Lookup)
    gsub.LookupList.LookupCount = len(gsub.LookupList.Lookup)
    my_ccmp = [fr.Feature.LookupListIndex for fr in new.FeatureList.FeatureRecord if fr.FeatureTag == "ccmp"][0]
    found = False
    for fr in gsub.FeatureList.FeatureRecord:
        if fr.FeatureTag == "ccmp":
            fr.Feature.LookupListIndex = my_ccmp + fr.Feature.LookupListIndex
            fr.Feature.LookupCount = len(fr.Feature.LookupListIndex)
            found = True
    assert found, "font has no ccmp feature"
    # mark filtering sets
    tg = tmp["GDEF"].table
    if getattr(tg, "MarkGlyphSetsDef", None):
        gdef = font["GDEF"].table
        assert not getattr(gdef, "MarkGlyphSetsDef", None)
        gdef.MarkGlyphSetsDef = tg.MarkGlyphSetsDef
        gdef.Version = 0x00010002


# ----------------------------------------------------------------------------
# Fonts
# ----------------------------------------------------------------------------

def build_chumash(safe):
    f = TTFont(EZRA)
    curve_marks(f)
    fam = "Tikun Chumash Safe" if safe else "Tikun Chumash"
    desc = ("Torah text with vowels and te'amim" +
            (", with divine names substituted (yod-qof-vav-qof, Elokim, ...)." if safe else "."))
    rename(f, fam, LICENSE_OFL, "https://openfontlicense.org", desc)
    if safe:
        clones, fea = divine_name_fea(f, "hyphenminus")
        prepend_gsub(f, fea, clones)
    return save(f, fam.replace(" ", ""))


def build_scroll(safe):
    f = TTFont(STAM)
    fam = "Tikun Scroll Safe" if safe else "Tikun Scroll"
    desc = ("STaM (Torah scroll) letters. Vowels, te'amim and sof pasuk are hidden; maqaf becomes a "
            "word space, as in a scroll" + ("; divine names substituted." if safe else "."))
    rename(f, fam, LICENSE_GPL, "https://www.gnu.org/licenses/old-licenses/gpl-2.0.html", desc)
    cm = f.getBestCmap()
    # Inverted nun (Num 10:35-36): mirrored nun.
    nun, inv = cm[0x05E0], cm[0x05C6]
    adv = f["hmtx"][nun][0]
    copy_glyph(f, nun, inv, Transform(-1, 0, 0, 1, adv, 0), advance=adv)
    # GDEF: classify every point/accent as a mark so contextual rules can skip them.
    gdef = newTable("GDEF")
    gdef.table = otTables.GDEF()
    gdef.table.Version = 0x00010000
    cd = otTables.GlyphClassDef()
    cd.classDefs = {g: 1 for g in f.getGlyphOrder()}
    for c in ALL_MARKS:
        if c in cm:
            cd.classDefs[cm[c]] = 3
    gdef.table.GlyphClassDef = cd
    for attr in ("AttachList", "LigCaretList", "MarkAttachClassDef"):
        setattr(gdef.table, attr, None)
    f["GDEF"] = gdef
    # "word ׀ word": swallow the space before a paseq so the scroll shows one space.
    add_empty_glyph(f, "paseq.sp", 0)
    fea = f"""
lookup PASEQ_SPACE {{ sub {cm[0x20]} {cm[0x05C0]} by paseq.sp; }} PASEQ_SPACE;
feature ccmp {{ lookup PASEQ_SPACE; }} ccmp;
"""
    if safe:
        clones, names_fea = divine_name_fea(f, "hyphen")
        for c in clones:
            add_empty_glyph(f, c, 0)
        fea = names_fea + fea
    addOpenTypeFeaturesFromString(f, fea, tables={"GSUB", "GDEF"})
    # feaLib rebuilds (or drops) GDEF; put ours back, keeping its mark filtering sets.
    built = f["GDEF"].table if "GDEF" in f else None
    for g in f.getGlyphOrder():
        cd.classDefs.setdefault(g, 1)
    if built is not None and getattr(built, "MarkGlyphSetsDef", None):
        gdef.table.MarkGlyphSetsDef = built.MarkGlyphSetsDef
        gdef.table.Version = 0x00010002
    f["GDEF"] = gdef
    return save(f, fam.replace(" ", ""))


def build_trope(per_letter):
    f = TTFont(EZRA)
    curve_marks(f)
    fam = "Tikun Trope Letters" if per_letter else "Tikun Trope"
    desc = ("Te'amim practice: each " + ("letter" if per_letter else "word") +
            " becomes an equal-size block; only cantillation marks and punctuation show.")
    rename(f, fam, LICENSE_OFL, "https://openfontlicense.org", desc)
    cm = f.getBestCmap()
    for t in ("GSUB", "GPOS", "GDEF"):
        if t in f:
            del f[t]
    for t in ("hdmx", "LTSH", "VDMX", "kern"):
        if t in f:
            del f[t]

    letters = glyph_names(f, LETTERS)
    # presentation forms -> base letter (their built-in points are hidden anyway)
    import unicodedata
    for cp in range(0xFB1D, 0xFB50):
        if cp in cm:
            base = unicodedata.normalize("NFD", chr(cp))[0]
            if ord(base) in cm and 0x05D0 <= ord(base) <= 0x05F2:
                for tbl in f["cmap"].tables:
                    if cp in tbl.cmap:
                        tbl.cmap[cp] = cm[ord(base)]

    # geometry (upm 2048, Ezra letters stand 0..1444)
    Y0, Y1, R, S = 70, 1374, 300, 80
    ABOVE_Y, BELOW_Y = 1544, -154          # where Ezra marks normally sit
    if per_letter:
        W = 1000
        forms = {"blk.isol": dict(), "blk.init": dict(open_left=True),
                 "blk.medi": dict(open_left=True, open_right=True), "blk.fina": dict(open_right=True)}
        for gname, kw in forms.items():
            x0 = -6 if kw.get("open_left") else 60
            x1 = W + 6 if kw.get("open_right") else W - 60
            set_glyph(f, gname, outlined_box(x0, Y0, x1, Y1, R, S, **kw), W)
        blocks = list(forms)
    else:
        W = 2200
        set_glyph(f, "blk.word", outlined_box(60, Y0, W - 60, Y1, R, S), W)
        set_glyph(f, "blk.zero", lambda pen: None, 0)
        blocks = ["blk.word", "blk.zero"]
    for g in letters:   # fallback if GSUB is not applied: plain letter-size boxes
        set_glyph(f, g, outlined_box(60, Y0, 940, Y1, R, S), 1000)

    meteg = cm[0x05BD]
    silluq = "silluq"
    copy_glyph(f, meteg, silluq, advance=0)
    # hidden points (and the scroll-only inverted nun)
    hidden = [cm[c] for c in VOWELS_ETC if c in cm]
    for g in hidden:
        set_glyph(f, g, lambda pen: None, 0)
    set_glyph(f, cm[0x05C6], lambda pen: None, 0)

    # mark variants
    def clone(src_cp, suffix):
        src = cm[src_cp]
        dst = f"{src}.{suffix}"
        copy_glyph(f, src, dst, advance=0)
        return dst

    mid = {cm[c]: clone(c, "mid") for c in DOUBLING_POST}  # doubled postpositives -> center
    tg_mid = clone(0x05A0, "mid")

    above_c = [cm[c] for c in ABOVE_C] + list(mid.values()) + [tg_mid]
    below_c = [cm[c] for c in BELOW_C] + [silluq]
    post = [cm[c] for c in POST]
    pre_above = [cm[c] for c in PRE_ABOVE]
    pre_below = [cm[c] for c in PRE_BELOW]
    shifted_above, shifted_below = {}, {}
    if not per_letter:   # two marks on one side of one word: first moves right
        for g in above_c:
            shifted_above[g] = f"{g}.r"
            copy_glyph(f, g, f"{g}.r", advance=0)
        for g in below_c:
            shifted_below[g] = f"{g}.r"
            copy_glyph(f, g, f"{g}.r", advance=0)

    visible_marks = above_c + below_c + post + pre_above + pre_below + \
        list(shifted_above.values()) + list(shifted_below.values())
    # Bigger marks for young readers: scale each about its own centre.
    for g in sorted(set(visible_marks)):
        b = bounds(f, g)
        if b:
            cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
            copy_glyph(f, g, g, Transform().translate(cx, cy).scale(MARK_SCALE).translate(-cx, -cy), advance=0)
    # CGJ / ZWJ / ZWNJ must not split a word into two blocks: class them as marks
    joiners = [cm[c] for c in (0x034F, 0x200C, 0x200D) if c in cm]
    all_mark_glyphs = sorted(set(visible_marks + hidden + [meteg] + joiners))
    LET = fea_class(letters)
    sof, maq = cm[0x05C3], cm[0x05BE]
    fea = [f"@LET = {LET};"]
    fea.append(f"@DBLPOST = {fea_class(list(mid))};")
    fea.append(f"@DBLPOST_MID = {fea_class(list(mid.values()))};")
    fea.append(f"@SM_DBLPOST = {fea_class(list(mid))};")
    fea.append(f"@SM_TG = [{cm[0x05A0]}];")
    fea.append(f"@SM_METEG = [{meteg}];")
    # 1. doubled postpositive marks on a non-final letter -> centred
    fea.append(f"""lookup DOUBLED {{
  lookupflag UseMarkFilteringSet @SM_DBLPOST;
  sub @DBLPOST' @LET by @DBLPOST_MID;
}} DOUBLED;
lookup DOUBLED_TG {{
  lookupflag UseMarkFilteringSet @SM_TG;
  sub @LET @LET {cm[0x05A0]}' by {tg_mid};
}} DOUBLED_TG;""")
    # 2. silluq = the meteg on the last word before sof pasuk
    rules = "\n".join(f"  sub {meteg}' {' '.join(['@LET'] * k)} {sof} by {silluq};" for k in range(0, 14))
    fea.append(f"""lookup SILLUQ {{
  lookupflag UseMarkFilteringSet @SM_METEG;
{rules}
}} SILLUQ;""")
    lookups = ["DOUBLED", "DOUBLED_TG", "SILLUQ"]
    # 3. (per-word) two marks on the same side of one word: first moves right
    if not per_letter:
        fea.append(f"@AC = {fea_class(above_c)};")
        fea.append(f"@AC_R = {fea_class([shifted_above[g] for g in above_c])};")
        fea.append(f"@BC = {fea_class(below_c)};")
        fea.append(f"@BC_R = {fea_class([shifted_below[g] for g in below_c])};")
        for side in ("AC", "BC"):
            rules = "\n".join(f"  sub @{side}' {' '.join(['@LET'] * k)} @{side} by @{side}_R;" for k in range(0, 14))
            fea.append(f"""lookup SHIFT_{side} {{
  lookupflag UseMarkFilteringSet @{side};
{rules}
}} SHIFT_{side};""")
            lookups.append(f"SHIFT_{side}")
    # 4. letters -> blocks
    if per_letter:
        fea.append(f"""@ANYL = [{' '.join(letters + blocks)}];
lookup LETTER_FORMS {{
  lookupflag IgnoreMarks;
  sub @ANYL @LET' @LET by blk.medi;
  sub @ANYL @LET' by blk.fina;
  sub @LET' @LET by blk.init;
  sub @LET' by blk.isol;
}} LETTER_FORMS;""")
    else:
        fea.append(f"""@ANYL = [{' '.join(letters + blocks)}];
lookup WORD_FORMS {{
  lookupflag IgnoreMarks;
  sub @ANYL @LET' by blk.zero;
  sub @LET' by blk.word;
}} WORD_FORMS;""")
    lookups.append("LETTER_FORMS" if per_letter else "WORD_FORMS")
    fea.append("feature ccmp {\n" + "\n".join(f"  lookup {l};" for l in lookups) + "\n} ccmp;")

    # ---- GPOS -------------------------------------------------------------
    def mark_anchor(g, top):
        b = bounds(f, g)
        if b is None:
            return 0, 0
        return int((b[0] + b[2]) / 2), int(b[1] if top else b[3])

    cats = {"AC": above_c, "BC": below_c, "POST": post, "PREA": pre_above, "PREB": pre_below,
            "ACR": list(shifted_above.values()), "BCR": list(shifted_below.values())}
    is_top = {"AC": True, "BC": False, "POST": True, "PREA": True, "PREB": False, "ACR": True, "BCR": False}
    for cat, gl in cats.items():
        for g in gl:
            x, y = mark_anchor(g, is_top[cat])
            fea.append(f"markClass {g} <anchor {x} {y}> @M_{cat};")
    if per_letter:
        base_x = {"AC": W // 2, "BC": W // 2, "POST": 150, "PREA": W - 150, "PREB": W - 170}
    else:
        base_x = {"AC": W // 2, "BC": W // 2, "POST": 210, "PREA": W - 210, "PREB": W - 230,
                  "ACR": int(W * 0.74), "BCR": int(W * 0.74)}
    base_y = {"AC": ABOVE_Y, "ACR": ABOVE_Y, "POST": ABOVE_Y, "PREA": ABOVE_Y,
              "BC": BELOW_Y, "BCR": BELOW_Y, "PREB": BELOW_Y}
    mb = []
    bases = blocks + letters
    for cat, gl in cats.items():
        if not gl:
            continue
        for b in bases:
            bx = base_x[cat]
            if b in letters:
                bx = int(bx * 1000 / W) if not per_letter else bx
            mb.append(f"  pos base {b} <anchor {bx} {base_y[cat]}> mark @M_{cat};")
    fea.append("lookup MARKBASE {\n" + "\n".join(mb) + "\n} MARKBASE;")
    pos_lookups = ["MARKBASE"]
    if per_letter:   # stack two marks on one letter
        above_all = above_c + post + pre_above
        below_all = below_c + pre_below
        fea.append(f"@ABOVE_ALL = {fea_class(above_all)};")
        fea.append(f"@BELOW_ALL = {fea_class(below_all)};")
        mm_a, mm_b = [], []
        for g in above_all:
            b = bounds(f, g)
            if b:
                mm_a.append(f"  pos mark {g} <anchor {int((b[0] + b[2]) / 2)} {int(b[3]) + 90}> mark @M_AC;")
        for g in below_all:
            b = bounds(f, g)
            if b:
                mm_b.append(f"  pos mark {g} <anchor {int((b[0] + b[2]) / 2)} {int(b[1]) - 90}> mark @M_BC;")
        fea.append("lookup MKMK_A {\n  lookupflag UseMarkFilteringSet @ABOVE_ALL;\n" + "\n".join(mm_a) + "\n} MKMK_A;")
        fea.append("lookup MKMK_B {\n  lookupflag UseMarkFilteringSet @BELOW_ALL;\n" + "\n".join(mm_b) + "\n} MKMK_B;")
        pos_lookups += ["MKMK_A", "MKMK_B"]
    fea.append("feature mark {\n" + "\n".join(f"  lookup {l};" for l in pos_lookups if l == "MARKBASE") + "\n} mark;")
    if per_letter:
        fea.append("feature mkmk {\n  lookup MKMK_A;\n  lookup MKMK_B;\n} mkmk;")

    # ---- GDEF --------------------------------------------------------------
    base_glyphs = [g for g in f.getGlyphOrder() if g not in all_mark_glyphs]
    fea.append(f"table GDEF {{\n  GlyphClassDef {fea_class(base_glyphs)}, , {fea_class(all_mark_glyphs)}, ;\n}} GDEF;")
    fea_text = "languagesystem DFLT dflt;\nlanguagesystem hebr dflt;\n" + "\n".join(fea)
    with open(os.path.join(ROOT, "build", fam.replace(" ", "") + ".fea"), "w", encoding="utf-8") as fh:
        fh.write(fea_text)
    addOpenTypeFeaturesFromString(f, fea_text)

    # drop Ezra's now-unused ligature glyphs etc.
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    opts.notdef_outline = True
    opts.glyph_names = True
    opts.legacy_kern = False
    opts.hinting = False
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=list(f.getBestCmap().keys()))
    sub.subset(f)
    return save(f, fam.replace(" ", ""))


if __name__ == "__main__":
    which = sys.argv[1:] or ["chumash", "chumash-safe", "scroll", "scroll-safe", "trope", "trope-letters"]
    if "chumash" in which: build_chumash(False)
    if "chumash-safe" in which: build_chumash(True)
    if "scroll" in which: build_scroll(False)
    if "scroll-safe" in which: build_scroll(True)
    if "trope" in which: build_trope(False)
    if "trope-letters" in which: build_trope(True)
