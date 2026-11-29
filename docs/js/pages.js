// Static-ish pages: Fonts and About.
import { book } from './data.js';
import { phraseText, placeholderWord, esc } from './text.js';

const FONT_INFO = [
  { file: 'TikunChumash', fam: 'Tikun Chumash', cls: 'f-chumash', title: 'Chumash',
    lic: 'SIL Open Font License · from Ezra SIL, trope from Noto Serif Hebrew',
    desc: 'Block letters with vowels and te’amim, the way the text looks in a printed Chumash.' },
  { file: 'TikunChumashSafe', fam: 'Tikun Chumash Safe', cls: 'f-chumash-safe', title: 'Chumash, God’s names substituted',
    lic: 'SIL Open Font License · from Ezra SIL, trope from Noto Serif Hebrew',
    desc: 'The same, but the font itself draws יהוה as יקוק, אלהים as אלקים, אֵל as א-ל, שַׁדַּי as שד-י, אֲדֹנָי as אד-ני, יָהּ as י-ה, and אֶהְיֶה (Ex 3:14) as א-היה. The vowels and trope stay on the letters, so it still works for leyning practice. It reads the context, so words that only look like a divine name are left alone: the rare הָאֵל that means “these” (short for הָאֵלֶּה, as in Gen 19:8) and לְאֵל יָדִי (“in my power”, Gen 31:29).' },
  { file: 'TikunScroll', fam: 'Tikun Scroll', cls: 'f-scroll', title: 'Scroll',
    lic: 'GPL v2 + font exception · from Stam Ashkenaz CLM',
    desc: 'Torah-scroll (STaM) letters with tagin. Vowels, te’amim, and sof pasuk disappear. A maqaf becomes an ordinary word space, and the space before a paseq is swallowed, so word spacing matches a scroll. The inverted nuns of Numbers 10 appear as they do in a sefer Torah.' },
  { file: 'TikunScrollSafe', fam: 'Tikun Scroll Safe', cls: 'f-scroll-safe', title: 'Scroll, God’s names substituted',
    lic: 'GPL v2 + font exception · from Stam Ashkenaz CLM',
    desc: 'Scroll letters with the same divine-name substitutions as Chumash Safe.' },
  { file: 'TikunTrope', fam: 'Tikun Trope', cls: 'f-trope', title: 'Trope',
    lic: 'SIL Open Font License · from Ezra SIL, trope from Noto Serif Hebrew',
    desc: 'Every word becomes one equal-size block, so only the trope sequence shows. Maqaf, paseq, and sof pasuk stay. Postpositive marks (pashta, segol, zarka, telisha ketana) sit at the end of the word, prepositive ones (telisha gedola, yetiv) at the start. A meteg shows only when it is the silluq on the last word of the verse.' },
  { file: 'TikunTropeLetters', fam: 'Tikun Trope Letters', cls: 'f-tropeL', title: 'Trope letters',
    lic: 'SIL Open Font License · from Ezra SIL, trope from Noto Serif Hebrew',
    desc: 'Every letter becomes an equal-width block, so you can see how long each word is and which syllable carries the trope, still without the letters.' },
];

/**
 * Set each Hebrew word or phrase in English text apart, so "יהוה as יקוק, אלהים as אלקים"
 * keeps its order on screen (otherwise the browser runs "יקוק, אלהים" together right to left).
 */
const isolateHebrew = s => s.replace(/[\u0590-\u05FF](?:[\u0590-\u05FF\s-]*[\u0590-\u05FF])?/g, m => `<bdi lang="he">${m}</bdi>`);

export async function renderFonts() {
  const el = document.getElementById('view-fonts');
  const gen = await book('genesis');
  const sample = [1, 2, 3].map(v => phraseText(gen.chapters[0][v - 1], 'trope')).join(' ');  // no big/small markup
  const T = await (await import('./data.js')).tropeData();
  const legend = T.tropes.filter(t => t.n > 0 && t.id !== 'azla').map(t =>
    `<div><span class="g">${placeholderWord(t.id, 3)}</span><span><span class="f-chumash" style="font-size:20px">${t.he}</span><br><small>${esc(t.en)}</small></span></div>`).join('');
  el.innerHTML = `
  <div class="prose">
    <h1>The Tikun typefaces</h1>
    <p>Six fonts that all read the <strong>same</strong> fully pointed Hebrew text. Change the font and you change the view. Everything happens inside the font (OpenType <code>ccmp</code>/<code>mark</code> features), so it works anywhere OpenType does: browsers, Microsoft Word, LibreOffice, Pages, InDesign. Google Docs can’t load custom fonts.</p>
    <p><strong>To install:</strong> download a <code>.ttf</code>, open it, and click <em>Install</em>. Paste pointed text from this site, Sefaria, or any Tanakh into your document, then switch fonts.</p>
  </div>
  <label class="sr-only" for="try-text">Try your own text</label>
  <textarea id="try-text" class="try" rows="3">${sample}</textarea>
  <p class="hint">Edit the text above to try it in every font.</p>
  ${FONT_INFO.map(f => `
    <article class="font-card">
      <header><h3>${f.title} <small style="font-weight:400;color:var(--muted)">“${f.fam}”</small></h3>
        <a class="btn" href="fonts/${f.file}.ttf" download>Download .ttf</a></header>
      <div class="sample heb ${f.cls}" data-sample>${sample}</div>
      <p>${isolateHebrew(f.desc)}</p>
      <p class="lic">${f.lic}</p>
    </article>`).join('')}
  <div class="prose">
    <h2>Trope legend</h2>
    <p>Each trope, as the Trope font draws it on a word-block.</p>
  </div>
  <div class="panel legend">${legend}</div>
  <div class="prose">
    <h2>What a font can’t do</h2>
    <ul>
      <li><strong>Ketiv / qere.</strong> When the scroll spells a word differently from how it is read, the Chumash view shows the reading with the written form in small parentheses, and the Scroll view shows the written form. That choice is made by this site, not the font.</li>
      <li><strong>Open and closed sections</strong> (petuchot and setumot) are laid out by the page. Petucha starts a new paragraph; setuma leaves a gap.</li>
      <li><strong>Large and small letters</strong> (the big ב of Bereshit, and so on) are sized by the page.</li>
    </ul>
  </div>`;
  const ta = el.querySelector('#try-text');
  ta.addEventListener('input', () => {
    const t = ta.value.replace(/[<>&]/g, '');
    el.querySelectorAll('[data-sample]').forEach(s => { s.textContent = t; });
  });
}

export function renderAbout() {
  document.getElementById('view-about').innerHTML = `
  <div class="prose">
    <h1>About Tikun</h1>
    <p>Tikun grew out of teaching kids to leyn. Learning to recognize trope is hard when the letters and vowels crowd the marks, so this site lets you take the same verses and switch between the Chumash, the scroll, and a trope-only view, then print what you need.</p>
    <h2>What’s here</h2>
    <ul>
      <li><strong>Finding your way</strong>: the button at the top (next to the name) chooses what you’re reading: a parasha and aliyah, a date, or a chapter. <strong>Read</strong>, <strong>Practice</strong> and <strong>Flash cards</strong> all work on that reading, and Print prints whichever one you’re on. <strong>Aa</strong> changes the typeface, layout and size. The gear holds the things you set once: your synagogue’s cycle, the Israel calendar, God’s names and colors.</li>
      <li><strong>Read</strong>: any parasha, aliyah (including maftir and the Monday/Thursday aliyot), or chapter and verse range, in any of the typefaces, or two of them side by side like a tikkun.</li>
      <li><strong>By date</strong>: choose the day you’re reading on and get that day’s reading: the Shabbat parasha, the Monday/Thursday aliyot, or a holiday, Rosh Chodesh, Chanukah or fast-day reading, including a special maftir from a second scroll. Diaspora or Israel, Sept 2025 to Sept 2045.</li>
      <li><strong>Triennial cycle</strong>: switch from full kriyah to the Rabbinical Assembly’s triennial aliyot in Settings; then choose by date, or by parasha and year of the cycle.</li>
      <li><strong>Scroll lines</strong>: wherever scroll letters appear, each line breaks exactly where it does in a standard Torah scroll, at any text size, so you practice the line breaks you’ll see on the bimah. The Scroll typeface on its own shows those lines with verse numbers in the margin.</li>
      <li><strong>Scroll, line for line</strong> (beside the Chumash, under Aa) is laid out like a tikun: the scroll side breaks its lines exactly where a standard Torah scroll does (including the Song of the Sea and Ha’azinu), and the Chumash runs line for line beside it. Only the lines that hold your reading are shown; words on those lines that aren’t part of it are greyed out. “Scroll, verse by verse” gives one row per verse instead.</li>
      <li><strong>Practice</strong>: every trope combination that actually occurs in the reading, grouped by family, with Torah-wide counts and every place it occurs. Drills give you whole verses from the reading, or new verses stitched together from transitions that really happen in the Torah.</li>
      <li><strong>Flash cards</strong>: your 29 combination cards, single symbols, or the combinations and real phrases from your reading, for index cards or letter paper.</li>
    </ul>
    <h2>How trope combinations are counted</h2>
    <p>Each word’s accent is read from the text. A phrase is a run of conjunctive (connecting) trope closed by a disjunctive (pausing) one. A phrase closed by tipcha, pashta, yetiv, zarka, or legarmeh is joined to the phrase after it, the way the families are taught (for example, mercha tipcha munach etnachta). Telisha ketana is counted on its own, as it is on the cards. Across the Torah that gives about 100 distinct combinations; the 29 cards cover about 84% of all occurrences. The Ten Commandments and Genesis 35:22, which carry two accent systems at once, are left out of the counts.</p>
    <h2>Sources and licenses</h2>
    <ul>
      <li>Torah text: <a href="https://he.wikisource.org/wiki/%D7%9E%D7%A9%D7%AA%D7%9E%D7%A9:Dovi/%D7%9E%D7%A7%D7%A8%D7%90_%D7%A2%D7%9C_%D7%A4%D7%99_%D7%94%D7%9E%D7%A1%D7%95%D7%A8%D7%94">Miqra according to the Masorah</a> (based on the Aleppo Codex), CC BY-SA, retrieved through the <a href="https://www.sefaria.org">Sefaria</a> API. The derived data files here are CC BY-SA too.</li>
      <li>Parasha and aliyah divisions: <a href="https://github.com/hebcal/hebcal-leyning">hebcal-leyning</a>, BSD-2-Clause. The reading calendar and triennial aliyot are worked out ahead of time with hebcal’s <a href="https://github.com/hebcal/hebcal-leyning">leyning</a> and <a href="https://github.com/hebcal/hebcal-triennial">triennial</a> libraries (BSD-2-Clause) and <a href="https://github.com/hebcal/hebcal-es6">@hebcal/core</a> (GPL-2.0); this site ships only their output.</li>
      <li>Scroll column layout (where each line of the scroll begins and ends): <a href="https://github.com/akivajgordon/tikkun.io">tikkun.io</a> by Akiva Gordon, MIT (<a href="data/columns-LICENSE.txt">license</a>). The words themselves come from the text above.</li>
      <li>Chumash and Trope fonts: derived from <a href="https://software.sil.org/ezra/">Ezra SIL</a> 2.51, SIL Open Font License 1.1 (Hebrew layout by Ralph Hancock and John Hudson, MIT). Their curved trope marks come from <a href="https://github.com/notofonts/hebrew">Noto Serif Hebrew</a> 2.004 (The Noto Project Authors), also SIL Open Font License 1.1.</li>
      <li>Scroll fonts: derived from Stam Ashkenaz CLM by Yoram Gnat, <a href="https://culmus.sourceforge.io/">Culmus project</a>, GPL v2 with the font exception (documents that use the font aren’t covered by the GPL).</li>
      <li>Site code and build scripts: MIT. Source, issues and the build tools are on <a href="https://github.com/herzigma/tikun">GitHub</a>.</li>
    </ul>
    <p>Always check your reading against a proper tikkun or a sefer Torah. Different communities divide some aliyot a little differently.</p>
  </div>`;
}
