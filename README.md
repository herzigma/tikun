# Tikun (תיקון)

Typefaces and a small website for learning to leyn (chant Torah).

The idea: take **one** fully pointed Hebrew text and change only the font to get each of these views.

| Font | What you see |
|---|---|
| **Tikun Chumash** | Block letters with vowels and trope, as in a printed Chumash |
| **Tikun Chumash Safe** | The same, with God's names drawn as יקוק, אלקים, א-ל, שד-י, אד-ני, י-ה, א-היה (trope kept) |
| **Tikun Scroll** | Torah-scroll (STaM) letters only. Vowels, trope, and sof pasuk vanish; maqaf becomes a word space |
| **Tikun Scroll Safe** | Scroll letters with God's names substituted |
| **Tikun Trope** | Every word is an equal-size block; only the trope marks and punctuation show |
| **Tikun Trope Letters** | Every letter is an equal-width block (word length and accent position stay visible) |

All of it is done inside the fonts with OpenType rules, so it works in browsers, Word, LibreOffice, and so on. Download the `.ttf` files from [`docs/fonts`](docs/fonts) or from the site's Fonts page.

## The website

`docs/` is a static site at **[tikun.fyi](https://tikun.fyi)**. GitHub Pages publishes it from `docs/` on `main`, and a small Cloudflare Worker (`cloudflare/`) serves that on tikun.fyi (Cloudflare manages the domain's DNS and HTTPS certificate). The old herzigma.github.io/tikun address forwards there. Redeploy the Worker only if `cloudflare/` changes: `cd cloudflare && npx wrangler deploy`.

What it does:

- **Layout**: a button at the top chooses the reading (by parasha and aliyah, by date, or by chapter), and the Read, Practice and Flash cards tabs all work on it; one Print button prints whichever is showing. "Aa" holds the typeface, layout and size; Settings (the gear) holds what you set once: full kriyah or triennial, the Diaspora or Israel calendar, God's names, and colors.
- **Read**: any parasha, aliyah (with maftir and the weekday aliyot), or chapter/verse range, in any typeface or two side by side, ready to print. Scroll views can be zoomed up to the full window width and print across the full page width; Chumash and Trope text keeps a readable width. God's names are substituted unless you turn it off in Settings; that choice is remembered in your browser rather than carried in links.
- **By date**: pick the day you're reading on and see that day's reading: the Shabbat parasha, the Monday/Thursday aliyot, or the holiday, Rosh Chodesh, Chanukah or fast-day reading, including a special maftir from a second scroll. It covers the Diaspora and Israel schedules from Rosh Hashana 5786 (Sept 2025) to Sept 2045.
- **Triennial cycle**: the Rabbinical Assembly's triennial aliyot (chosen in Settings), by date or by parasha and cycle year, as well as full kriyah.
- **Scroll lines**: wherever scroll letters appear, each line breaks exactly where it does in a standard Torah scroll, at any text size (the text shrinks to fit rather than wrap), so you practice the line breaks you'll see. The Scroll typeface on its own shows those lines with verse numbers in the margin.
- **Scroll, line for line** (beside the Chumash, under "Aa") is laid out like a tikun: the scroll side breaks its lines exactly where a standard Torah scroll does (245 columns of 42 lines, each opening with a vav, with setuma gaps and the Song of the Sea and Ha'azinu set out as written), and the Chumash runs line for line beside it, with verse numbers. Only the lines that hold your reading are shown, and a thin rule marks each new scroll column. "Scroll, verse by verse" keeps the one-row-per-verse grid. The site opens in this view, with God's names substituted; both are one click to change, and your choices are remembered.
- **Colors**: light, dark, or automatic (following the device), in Settings; your choice is remembered, and printouts are always black on white.
- **Practice**: every trope combination that really occurs in the reading, grouped by family, with counts and every place it occurs. Drills use whole verses from the reading, or new verses built only from combination-to-combination transitions found in the Torah.
- **Flash cards**: the 29 standard combination cards, single symbols, or the combinations and phrases of your reading, for 5×3 index cards or letter paper (two-sided or fold-over).

## Building

Requires Python 3.10+ with `fonttools brotli uharfbuzz freetype-py pillow`, and Node 18+ for the reading calendar.

```sh
pip install fonttools brotli uharfbuzz freetype-py pillow
python tools/fetch_sources.py   # downloads text, aliyot and source fonts into build/
python tools/build_data.py      # -> docs/data/
python tools/build_columns.py   # -> docs/data/columns.json (scroll line breaks)
npm ci --prefix tools/calendar && node tools/calendar/build_calendar.mjs   # -> docs/data/calendar.json
python tools/build_fonts.py     # -> docs/fonts/
python tools/qa_fonts.py        # shapes the whole Torah with HarfBuzz and checks the fonts
python tools/serve.py           # preview at http://127.0.0.1:8765
```

`build_calendar.mjs` runs hebcal's own reading-schedule libraries (pinned in `tools/calendar/package-lock.json`) at build time and writes plain JSON, so the site itself needs no Node. To cover more years, change `LAST_YEAR` there.

`build_columns.py` takes only the line breaks from tikkun.io's layout and matches them word for word to our own text; it fails if any word is left off a line or placed twice.

`qa_fonts.py` checks that every divine name is substituted (and lists every substituted form so false positives can be reviewed), that the trope fonts never show a letter or vowel, that every verse has exactly one silluq, and that no glyph is missing.

## How the fonts work

- **Scroll**: Stam Ashkenaz CLM already draws all points as empty glyphs. Tikun adds an inverted nun, a GDEF that classes the points as marks, and a ligature that swallows the space before a paseq.
- **Safe**: contextual GSUB lookups run before the font's own. `יהוה` and `אלהי*` match on letters alone. Names that depend on vowels (אֵל vs. אֶל, אֲדֹנָי vs. אֲדֹנִי, שַׁדַּי, יָהּ, אֱלֹהַּ) first tag a whole-word candidate with a temporary glyph, then check the vowel with a mark-filtering-set lookup, then insert the dash or swap ה for ק. Context rules separate הָאֵל "these" from הָאֵל "the God", and leave לְאֵל יָדִי ("in my power") and the name לָאֵל alone.
- **Trope**: letters become blocks via contextual substitution (per word: the first letter becomes the block, the rest zero-width; per letter: initial, medial, final, and isolated pieces of one long box). Doubled pashta and telishot are moved to the stressed position. A meteg shows only when it is followed by sof pasuk within the same word (the silluq). When two marks sit on the same side of one word, the first moves right so they don't collide.

## Sources and licenses

- Torah text: [Miqra according to the Masorah](https://he.wikisource.org/wiki/%D7%9E%D7%A9%D7%AA%D7%9E%D7%A9:Dovi/%D7%9E%D7%A7%D7%A8%D7%90_%D7%A2%D7%9C_%D7%A4%D7%99_%D7%94%D7%9E%D7%A1%D7%95%D7%A8%D7%94), CC BY-SA, via the [Sefaria](https://www.sefaria.org) API. `docs/data/` is CC BY-SA as well.
- Aliyot: [hebcal-leyning](https://github.com/hebcal/hebcal-leyning), BSD-2-Clause.
- Reading calendar and triennial aliyot: generated at build time with [@hebcal/leyning](https://github.com/hebcal/hebcal-leyning) and [@hebcal/triennial](https://github.com/hebcal/hebcal-triennial) (BSD-2-Clause) on top of [@hebcal/core](https://github.com/hebcal/hebcal-es6) (GPL-2.0). None of their code ships in the site; `docs/data/calendar.json` is their output.
- Scroll column layout: [tikkun.io](https://github.com/akivajgordon/tikkun.io) (Akiva Gordon), MIT. See [`docs/data/columns-LICENSE.txt`](docs/data/columns-LICENSE.txt).
- Tikun Chumash / Trope fonts: derived from [Ezra SIL](https://software.sil.org/ezra/) 2.51, with trope marks from [Noto Serif Hebrew](https://github.com/notofonts/hebrew) 2.004; both SIL Open Font License 1.1. See [`docs/fonts/OFL.txt`](docs/fonts/OFL.txt).
- Tikun Scroll fonts: derived from Stam Ashkenaz CLM (Yoram Gnat, [Culmus](https://culmus.sourceforge.io/)), GPL v2 with the font exception. See [`docs/fonts/GPL-2.0.txt`](docs/fonts/GPL-2.0.txt).
- Code (site and tools): MIT, see [`LICENSE`](LICENSE).
