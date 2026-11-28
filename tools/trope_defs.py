"""Shared trope (te'amim) definitions used by the data builder and the font builder.

Each trope has:
  id     - stable ASCII id used in data files
  cp     - Unicode code point(s) of the accent
  en     - common Ashkenazi-style English name
  he     - the trope's own name, written with its own mark (as on a trope chart)
  kind   - 'D' disjunctive (pausal) or 'C' conjunctive
  pos    - where the mark sits: above / below / post (postpositive, above-left)
           / pre (prepositive) -- used by the font builder
"""

TROPES = [
    # id,              cp,       en,                he,                     kind, pos
    ("etnachta",       0x0591, "Etnachta",          "אתנחת֑א",             "D", "below"),
    ("segol",          0x0592, "Segol",             "סגו֒ל",               "D", "post"),
    ("shalshelet",     0x0593, "Shalshelet",        "שלשל֓ת",              "D", "above"),
    ("zakef_katan",    0x0594, "Zakef Katan",       "זקף־קט֔ן",            "D", "above"),
    ("zakef_gadol",    0x0595, "Zakef Gadol",       "זקף־גד֕ול",           "D", "above"),
    ("tipcha",         0x0596, "Tipcha",            "טפח֖א",               "D", "below"),
    ("revia",          0x0597, "Revia",             "רב֗יע",               "D", "above"),
    ("zarka",          0x05AE, "Zarka",             "זרקא֮",               "D", "post"),
    ("pashta",         0x0599, "Pashta",            "פשטא֙",               "D", "post"),
    ("yetiv",          0x059A, "Yetiv",             "י֚תיב",               "D", "pre"),
    ("tevir",          0x059B, "Tevir",             "תב֛יר",               "D", "below"),
    ("geresh",         0x059C, "Geresh",            "גר֜ש",                "D", "above"),
    ("azla",           0x059C, "Azla",              "אזל֜א",               "D", "above"),
    ("gershayim",      0x059E, "Gershayim",         "גרשי֞ים",             "D", "above"),
    ("karnei_parah",   0x059F, "Karnei Parah",      "קרני־פר֟ה",           "D", "above"),
    ("telisha_gedola", 0x05A0, "Telisha Gedola",    "תלישא־ג֠דולה",        "D", "pre"),
    ("pazer",          0x05A1, "Pazer",             "פז֡ר",                "D", "above"),
    ("legarmeh",       0x05A3, "Munach Legarmeh",   "מונ֣ח ׀",             "D", "below"),
    ("sof_pasuk",      0x05BD, "Sof Pasuk",         "סוף־פסֽוק׃",          "D", "below"),
    ("munach",         0x05A3, "Munach",            "מונ֣ח",               "C", "below"),
    ("mahpach",        0x05A4, "Mahpach",           "מהפ֤ך",               "C", "below"),
    ("mercha",         0x05A5, "Mercha",            "מרכ֥א",               "C", "below"),
    ("mercha_kefula",  0x05A6, "Mercha Kefula",     "מרכא־כפול֦ה",         "C", "below"),
    ("darga",          0x05A7, "Darga",             "דרג֧א",               "C", "below"),
    ("kadma",          0x05A8, "Kadma",             "קדמ֨א",               "C", "above"),
    ("telisha_ketana", 0x05A9, "Telisha Ketana",    "תלישא־קטנה֩",         "C", "post"),
    ("yerach",         0x05AA, "Yerach ben Yomo",   "ירח־בן־יומ֪ו",        "C", "below"),
]

TROPE = {t[0]: dict(id=t[0], cp=t[1], en=t[2], he=t[3], kind=t[4], pos=t[5]) for t in TROPES}

# code point -> trope id (for classification). U+0598 (zarqa) and U+05AE (zinor)
# are both the prose "zarka"; U+05A3 munach becomes legarmeh when followed by a
# legarmeh paseq; U+059C geresh is "azla" when preceded by kadma.
CP2TROPE = {
    0x0591: "etnachta", 0x0592: "segol", 0x0593: "shalshelet", 0x0594: "zakef_katan",
    0x0595: "zakef_gadol", 0x0596: "tipcha", 0x0597: "revia", 0x0598: "zarka",
    0x05AE: "zarka", 0x0599: "pashta", 0x059A: "yetiv", 0x059B: "tevir",
    0x059C: "geresh", 0x059D: "geresh", 0x059E: "gershayim", 0x059F: "karnei_parah",
    0x05A0: "telisha_gedola", 0x05A1: "pazer", 0x05A3: "munach", 0x05A4: "mahpach",
    0x05A5: "mercha", 0x05A6: "mercha_kefula", 0x05A7: "darga", 0x05A8: "kadma",
    0x05A9: "telisha_ketana", 0x05AA: "yerach",
}

ACCENT_CPS = set(range(0x0591, 0x05AF))

# Strength order used when a single word carries two different accents: the
# dominant (rightmost-in-meaning) accent wins. Doubled marks (pashta, telishas)
# collapse naturally because they are the same accent.
DISJUNCTIVE_RANK = [
    "sof_pasuk", "etnachta", "segol", "shalshelet", "zakef_katan", "zakef_gadol",
    "tipcha", "revia", "zarka", "pashta", "yetiv", "tevir", "geresh", "azla",
    "gershayim", "pazer", "karnei_parah", "telisha_gedola", "legarmeh",
]

# The 29 combinations from Joshua's trope cards (Torah Trope.txt / Torah Trope
# Cards.pptx), in the original order, expressed as trope-id sequences.
CARDS = [
    ["mercha", "tipcha", "munach", "etnachta"],
    ["mercha", "tipcha", "etnachta"],
    ["tipcha", "munach", "etnachta"],
    ["tipcha", "etnachta"],
    ["mercha", "tipcha", "mercha", "sof_pasuk"],
    ["mercha", "tipcha", "sof_pasuk"],
    ["tipcha", "mercha", "sof_pasuk"],
    ["tipcha", "sof_pasuk"],
    ["kadma", "mahpach", "pashta", "munach", "zakef_katan"],
    ["kadma", "mahpach", "pashta", "zakef_katan"],
    ["mahpach", "pashta", "munach", "zakef_katan"],
    ["mahpach", "pashta", "zakef_katan"],
    ["pashta", "munach", "zakef_katan"],
    ["pashta", "zakef_katan"],
    ["yetiv", "munach", "zakef_katan"],
    ["darga", "tevir"],
    ["mercha", "tevir"],
    ["legarmeh", "munach", "revia"],
    ["munach", "revia"],
    ["revia"],
    ["kadma", "azla"],
    ["gershayim"],
    ["munach", "zarka", "munach", "segol"],
    ["munach", "segol"],
    ["segol"],
    ["zakef_gadol"],
    ["pazer"],
    ["telisha_ketana"],
    ["telisha_gedola"],
]

# Family = the dominant disjunctive that closes a combination.
FAMILY_OF = {
    "etnachta": "etnachta", "sof_pasuk": "sof_pasuk", "zakef_katan": "katan",
    "segol": "segol", "revia": "revia", "tevir": "tevir", "azla": "azla",
    "geresh": "azla", "gershayim": "gershayim", "zakef_gadol": "zakef_gadol",
    "pazer": "pazer", "telisha_gedola": "telisha", "telisha_ketana": "telisha",
    "shalshelet": "shalshelet", "karnei_parah": "pazer", "tipcha": "etnachta",
    "pashta": "katan", "yetiv": "katan", "zarka": "segol", "legarmeh": "revia",
}

FAMILIES = [
    ("etnachta", "Etnachta family", "אתנחתא"),
    ("sof_pasuk", "Sof Pasuk family", "סוף פסוק"),
    ("katan", "Zakef Katan family", "קטן"),
    ("tevir", "Tevir family", "תביר"),
    ("revia", "Revia family", "רביע"),
    ("azla", "Kadma v'Azla / Geresh", "קדמא ואזלא"),
    ("gershayim", "Gershayim", "גרשיים"),
    ("segol", "Segol family", "סגול"),
    ("zakef_gadol", "Zakef Gadol", "זקף גדול"),
    ("pazer", "Pazer", "פזר"),
    ("telisha", "Telishot", "תלישא"),
    ("shalshelet", "Shalshelet", "שלשלת"),
]

# Verses whose MAM text carries two accent systems at once (ta'am elyon /
# ta'am tachton). They render fine, but are left out of pattern statistics.
DOUBLE_ACCENT_VERSES = {
    ("Genesis", 35, 22),
    *(("Exodus", 20, v) for v in range(2, 15)),
    *(("Deuteronomy", 5, v) for v in range(6, 19)),
}
