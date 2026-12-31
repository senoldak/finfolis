// Kaynak: mecmua/site-ortak/baslik/baslik-harf.mjs. Burada düzenleme; kaynağı düzenleyip node site-ortak/kopyala.mjs çalıştır.
// Headline capitalisation (31 December 2026, owner's decision): Turkish follows TDK (every word capital; ve, ile, ya,
// veya, yahut, ki, da, de, mı/mi/mu/mü stay small unless first), English follows Chicago title case. Norwegian keeps
// sentence case. Only raises first letters (plus a few conjunctions lowered), so brands with inner capitals
// (iPhone, xAI), abbreviations (TL'nin) and proper names survive; running it twice changes nothing.

const KUCUK = {
  tr: new Set(['ve', 'ile', 'ya', 'veya', 'yahut', 'ki', 'da', 'de', 'mı', 'mi', 'mu', 'mü', 'vs', 'vs.']),
  en: new Set([
    'a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'as', 'at', 'by', 'in', 'of', 'off', 'on', 'per', 'to', 'up', 'via',
    'from', 'with', 'than', 'into', 'onto', 'over', 'upon', 'like', 'near', 'amid', 'atop', 'out', 'down', 'vs', 'vs.', 'v.',
  ]),
};
// Capitalised in the input, these are never part of a name, so they are lowered too.
const HEP_KUCUK = { tr: new Set(['ve', 'ile', 'veya']), en: new Set(['and', 'or', 'of', 'the']) };
// English particles that belong to the verb are capitalised ("Cracks Down"), except before these words.
const EDAT_ESI = { up: new Set(['to']), out: new Set(['of']), down: new Set(['the']), off: new Set(['the']) };
// Verbs whose following "in", "on" or "over" is a particle, not a preposition.
const DEYIM = new Set(['take over', 'takes over', 'took over', 'taking over', 'turn on', 'turns on', 'step in', 'steps in', 'opt in', 'opts in', 'log in', 'logs in', 'hand over', 'hands over']);
// Names written with a small first letter. Words like "n8n", "e2vc", "a16z" or "v1.3" are caught by KODLU.
const MARKA = new Set(['micro1', 'npm', 'watsonx', 'iyzico', 'bunq', 'kifobu', 'finfolis', 'jendume', 'tidsrost']);
// Abbreviations some older headlines carry in lower case.
const KISALTMA = new Set(['abd', 'etf', 'gsyh', 'kdv', 'tüfe', 'üfe', 'imf', 'tcmb', 'bist', 'spk', 'lng']);
const KODLU = /^\p{Ll}\d/u;
// Small words of foreign names inside a Turkish headline ("Bank of America", "Made in EU", "Bab el-Mandeb").
const YABANCI_KUCUK = new Set(['of', 'and', 'for', 'the', 'el']);
const YABANCI_ARA = new Set(['at', 'in', 'by', 'to']);
// Foreign words that start with a plain I in a Turkish headline.
const YABANCI_I = /^(insurtech|influencer|inside|insider|instagram|intel$|inference|injection|indicator|intelligence|industries|inter-|index|(inc\.?|iot|ipo|in|is|it|i)$)/;
// Units that stay small after a number.
const BIRIM = new Set(['km', 'm', 'mm', 'cm', 'kg', 'g', 'ml', 'l', 'kr', 'bn', 'x', 'm²', 'km²', 'km/s', 'km/h']);

const ON = /^[("“«‘'[*_~%$€£₺+\-–]*/u;
const SON = /[)\]"”»’'*_~,.;:!?]+$/u;
const BOLUM = /[:—–·?!|]["”»’')\]]*$/u;

const harf = (w, dil) => w.charAt(0).toLocaleUpperCase(dil === 'tr' && !YABANCI_I.test(w) ? 'tr-TR' : 'en-US') + w.slice(1);

// One hyphen or slash part: untouched when it carries an inner capital, a dot inside (address) or is a known brand.
function parcaHarfle(p, dil) {
  if (!/^\p{Ll}/u.test(p) || /\p{Lu}/u.test(p.slice(1))) return p;
  const sade = p.replace(SON, '');
  if (MARKA.has(sade) || KODLU.test(sade) || /[\p{L}\p{N}]\.\p{L}/u.test(sade) || /^https?:/.test(sade)) return p;
  const kok = sade.split(/['’]/)[0];
  if (dil === 'tr' && KISALTMA.has(kok)) return kok.toLocaleUpperCase(/^(tüfe|üfe)$/.test(kok) ? 'tr-TR' : 'en-US') + p.slice(kok.length);
  return harf(p, dil);
}

function kelimeHarfle(govde, dil, kucukKalsin) {
  const parcalar = govde.split(/([-/])/);
  if (parcalar.length === 1) return parcaHarfle(govde, dil);
  // Addresses and file paths are not words.
  if (/^https?:|[\p{L}\p{N}]\.\p{L}/u.test(govde)) return govde;
  return parcalar
    .map((p, i) => (i % 2 ? p : i && kucukKalsin.has(p.replace(SON, '')) ? p : parcaHarfle(p, dil)))
    .join('');
}

/** @param {string} baslik @param {{ dil?: 'tr' | 'en' | 'nb' }} secenek */
export function baslikHarfleri(baslik, { dil = 'tr' } = {}) {
  if (typeof baslik !== 'string' || !(dil in KUCUK)) return baslik;
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-US';
  const parcalar = baslik.split(/(\s+)/);
  const sira = parcalar.map((p, i) => (/[\p{L}\p{N}]/u.test(p) ? i : -1)).filter((i) => i >= 0);
  const sade = (i) => (parcalar[i] ?? '').replace(ON, '').replace(SON, '');
  let bolumBasi = true;
  let k = 0;
  return parcalar
    .map((ham, i) => {
      if (/^\s*$/.test(ham)) return ham;
      if (i !== sira[k]) {
        if (BOLUM.test(ham) || /^[-–—·|]$/.test(ham)) bolumBasi = true;
        return ham;
      }
      const sira_ = k++;
      const ilk = bolumBasi;
      const son = dil === 'en' && (sira_ === sira.length - 1 || BOLUM.test(ham));
      // A list number ("2.") does not count as the first word.
      bolumBasi = BOLUM.test(ham) || (ilk && /^\d+[.)]$/.test(ham));
      const on = ham.match(ON)[0];
      const govde = ham.slice(on.length);
      if (!govde) return ham;
      const yalin = govde.replace(SON, '');
      const kucuk = yalin.toLocaleLowerCase(yerel);
      const onceki = sira_ ? sade(sira[sira_ - 1]).toLocaleLowerCase(yerel) : '';
      const sonraki = sira_ + 1 < sira.length ? sade(sira[sira_ + 1]).toLocaleLowerCase(yerel) : '';
      const acan = on.includes('(') || on.includes('“') || on.includes('"');
      // "el-Mandeb": the small first part of a hyphenated foreign name.
      if (dil === 'tr' && !ilk && /^el-\p{Lu}/u.test(yalin)) return ham;
      if (dil === 'tr' && !ilk && yalin === kucuk) {
        const buyuk = (n) => /^\p{Lu}/u.test(sade(sira[n]));
        if (YABANCI_KUCUK.has(kucuk)) return ham;
        if (YABANCI_ARA.has(kucuk) && buyuk(sira_ - 1) && sira_ + 1 < sira.length && buyuk(sira_ + 1)) return ham;
      }
      if (!ilk && !acan && /^\d/.test(onceki) && BIRIM.has(yalin)) return ham;
      if (!ilk && !son && !acan && KUCUK[dil].has(kucuk)) {
        const fiileBagli = dil === 'en' && (DEYIM.has(`${onceki} ${kucuk}`)
          || (EDAT_ESI[kucuk] && !EDAT_ESI[kucuk].has(sonraki)));
        if (!fiileBagli) {
          if (yalin === kucuk || HEP_KUCUK[dil].has(kucuk)) return on + govde.replace(yalin, kucuk);
          return ham;
        }
      }
      return on + kelimeHarfle(govde, dil, KUCUK[dil]);
    })
    .join('');
}

// Inline markdown that is not prose: link and image targets, code spans, autolinks, HTML tags.
const KORUNAN = /(\]\([^)]*\)|`[^`]*`|<[^>]*>)/;

// A heading line: cased as one headline, with protected spans swapped out for placeholders.
function satirHarfle(metin, dil) {
  const sakli = [];
  const acik = metin.replace(new RegExp(KORUNAN, 'g'), (m) => {
    sakli.push(m);
    return m.startsWith('](') ? `\u0001${sakli.length - 1}\u0001` : ` \u0001${sakli.length - 1}\u0001 `;
  });
  return baslikHarfleri(acik, { dil })
    .replace(/ \u0001(\d+)\u0001 /g, (_, n) => sakli[n])
    .replace(/\u0001(\d+)\u0001/g, (_, n) => sakli[n]);
}

/** ##–#### headings of a markdown body; fenced code is skipped. */
export function araBasliklariHarfle(govde, dil) {
  if (typeof govde !== 'string' || !(dil in KUCUK)) return govde;
  let kod = false;
  return govde
    .split('\n')
    .map((satir) => {
      if (/^\s*(```|~~~)/.test(satir)) kod = !kod;
      const m = !kod && /^(#{2,4}[ \t]+)(.*?)([ \t]*\r?)$/.exec(satir);
      return m ? m[1] + satirHarfle(m[2], dil) + m[3] : satir;
    })
    .join('\n');
}

// A YAML scalar on one line, keeping its quoting.
function degerHarfle(ham, dil) {
  const t = ham.trim();
  if (!t || /^[>|[{&*]/.test(t)) return ham;
  if (t.startsWith('"')) {
    try {
      const v = JSON.parse(t);
      const y = baslikHarfleri(v, { dil });
      return v === y ? ham : JSON.stringify(y);
    } catch {
      return ham;
    }
  }
  if (t.startsWith("'")) return `'${baslikHarfleri(t.slice(1, -1).replaceAll("''", "'"), { dil }).replaceAll("'", "''")}'`;
  return baslikHarfleri(t, { dil });
}

// Card titles (grafik:, tablo:) in either YAML form: inline JSON or an indented block.
const KART_JSON = /("(?:baslik|tittel)"\s*:\s*)("(?:[^"\\]|\\.)*")/g;
const kartHarfle = (metin, dil) => metin.replace(KART_JSON, (_, a, v) => a + degerHarfle(v, dil));

/** Whole article file: title, card titles, series name and body headings. Everything else stays byte for byte. */
export function yaziHarfle(md, dil) {
  if (!(dil in KUCUK)) return md;
  const m = /^(---\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/.exec(md);
  if (!m) return araBasliklariHarfle(md, dil);
  let blok = '';
  const fm = m[2]
    .split('\n')
    .map((satir) => {
      const cr = satir.endsWith('\r') ? '\r' : '';
      const s = cr ? satir.slice(0, -1) : satir;
      const ust = /^([A-Za-z_][\w-]*):/.exec(s)?.[1];
      if (ust) blok = ust;
      if (ust === 'grafik' || ust === 'tablo') return kartHarfle(s, dil) + cr;
      const alan = /^(title:[ \t]+)(.+)$/.exec(s)
        ?? (blok === 'grafik' || blok === 'tablo' ? /^([ \t]+(?:- )?(?:baslik|tittel):[ \t]+)(.+)$/.exec(s) : null)
        ?? (blok === 'dizi' ? /^([ \t]+ad:[ \t]+)(.+)$/.exec(s) : null);
      return alan ? alan[1] + degerHarfle(alan[2], dil) + cr : satir;
    })
    .join('\n');
  return m[1] + fm + m[3] + araBasliklariHarfle(md.slice(m[0].length), dil);
}

/** graf-N.json: only the chart title changes; the file's layout is kept. */
export function grafikBasligiHarfle(json, dil) {
  // The chart file's own language wins (bilingual sites keep both in one folder).
  const kendi = /"dil"\s*:\s*"(tr|en|nb)"/.exec(json)?.[1];
  if (kendi) dil = kendi;
  if (!(dil in KUCUK)) return json;
  return json.replace(/("tittel"\s*:\s*)("(?:[^"\\]|\\.)*")/, (_, a, v) => a + degerHarfle(v, dil));
}
