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
    ("etnachta",       0x0591, "Etnachta",          "אֶתְנַחְתָּ֑א",             "D", "below"),
    ("segol",          0x0592, "Segol",             "סֶגּוֹל֒",               "D", "post"),
    ("shalshelet",     0x0593, "Shalshelet",        "שַׁלְשֶׁ֓לֶת",              "D", "above"),
    ("zakef_katan",    0x0594, "Zakef Katan",       "זָקֵף־קָטֹ֔ן",            "D", "above"),
    ("zakef_gadol",    0x0595, "Zakef Gadol",       "זָקֵף־גָּד֕וֹל",           "D", "above"),
    ("tipcha",         0x0596, "Tipcha",            "טִפְּחָ֖א",               "D", "below"),
    ("revia",          0x0597, "Revia",             "רְבִ֗יעַ",               "D", "above"),
    ("zarka",          0x05AE, "Zarka",             "זַרְקָא֮",               "D", "post"),
    ("pashta",         0x0599, "Pashta",            "פַּשְׁטָא֙",               "D", "post"),
    ("yetiv",          0x059A, "Yetiv",             "יְ֚תִיב",               "D", "pre"),
    ("tevir",          0x059B, "Tevir",             "תְּבִ֛יר",               "D", "below"),
    ("geresh",         0x059C, "Geresh",            "גֵּ֜רֵשׁ",                "D", "above"),
    ("azla",           0x059C, "Azla",              "אַזְלָ֜א",               "D", "above"),
    ("gershayim",      0x059E, "Gershayim",         "גֵּרְשַׁ֞יִם",             "D", "above"),
    ("karnei_parah",   0x059F, "Karnei Parah",      "קַרְנֵי־פָרָ֟ה",           "D", "above"),
    ("telisha_gedola", 0x05A0, "Telisha Gedola",    "תְּ֠לִישָׁא־גְדוֹלָה",        "D", "pre"),
    ("pazer",          0x05A1, "Pazer",             "פָּזֵ֡ר",                "D", "above"),
    ("legarmeh",       0x05A3, "Munach Legarmeh",   "מֻנַּ֣ח ׀",             "D", "below"),
    ("sof_pasuk",      0x05BD, "Sof Pasuk",         "סוֹף־פָּסֽוּק׃",          "D", "below"),
    ("munach",         0x05A3, "Munach",            "מֻנַּ֣ח",               "C", "below"),
    ("mahpach",        0x05A4, "Mahpach",           "מַהְפַּ֤ךְ",               "C", "below"),
    ("mercha",         0x05A5, "Mercha",            "מֵרְכָ֥א",               "C", "below"),
    ("mercha_kefula",  0x05A6, "Mercha Kefula",     "מֵרְכָא־כְפוּלָ֦ה",         "C", "below"),
    ("darga",          0x05A7, "Darga",             "דַּרְגָּ֧א",               "C", "below"),
    ("kadma",          0x05A8, "Kadma",             "קַדְמָ֨א",               "C", "above"),
    ("telisha_ketana", 0x05A9, "Telisha Ketana",    "תְּלִישָׁא־קְטַנָּה֩",         "C", "post"),
    ("yerach",         0x05AA, "Yerach ben Yomo",   "יֶרַח־בֶּן־יוֹמ֪וֹ",        "C", "below"),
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
    ("etnachta", "Etnachta family", "אֶתְנַחְתָּא"),
    ("sof_pasuk", "Sof Pasuk family", "סוֹף פָּסוּק"),
    ("katan", "Zakef Katan family", "זָקֵף קָטֹן"),
    ("tevir", "Tevir family", "תְּבִיר"),
    ("revia", "Revia family", "רְבִיעַ"),
    ("azla", "Kadma v'Azla / Geresh", "קַדְמָא וְאַזְלָא"),
    ("gershayim", "Gershayim", "גֵּרְשַׁיִם"),
    ("segol", "Segol family", "סֶגּוֹל"),
    ("zakef_gadol", "Zakef Gadol", "זָקֵף גָּדוֹל"),
    ("pazer", "Pazer", "פָּזֵר"),
    ("telisha", "Telishot", "תְּלִישָׁא"),
    ("shalshelet", "Shalshelet", "שַׁלְשֶׁלֶת"),
]

# Verses whose MAM text carries two accent systems at once (ta'am elyon /
# ta'am tachton). They render fine, but are left out of pattern statistics.
DOUBLE_ACCENT_VERSES = {
    ("Genesis", 35, 22),
    *(("Exodus", 20, v) for v in range(2, 15)),
    *(("Deuteronomy", 5, v) for v in range(6, 19)),
}
