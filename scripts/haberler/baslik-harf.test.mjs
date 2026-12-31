// Kaynak: mecmua/site-ortak/baslik/baslik-harf.test.mjs. Burada düzenleme; kaynağı düzenleyip node site-ortak/kopyala.mjs çalıştır.
import test from 'node:test';
import assert from 'node:assert/strict';
import { baslikHarfleri, araBasliklariHarfle, yaziHarfle, grafikBasligiHarfle } from './baslik-harf.mjs';

const tr = (s) => baslikHarfleri(s, { dil: 'tr' });
const en = (s) => baslikHarfleri(s, { dil: 'en' });

test('tr: every word capitalised with Turkish casing', () => {
  assert.equal(tr('ihracat için ılımlı iyimserlik'), 'İhracat İçin Ilımlı İyimserlik');
  assert.equal(tr("Kamu borcunda TL'nin payı dövizin payına eşitlendi"), "Kamu Borcunda TL'nin Payı Dövizin Payına Eşitlendi");
});

test('tr: TDK conjunctions and question particle stay lower case unless first', () => {
  assert.equal(tr('Hyundai ve Kia ile Ford ya da GM mi'), 'Hyundai ve Kia ile Ford ya da GM mi');
  assert.equal(tr('ya devlet başa ya kuzgun leşe'), 'Ya Devlet Başa ya Kuzgun Leşe');
  assert.equal(tr('Faiz Ve Kur'), 'Faiz ve Kur');
});

test('tr: a new segment starts with a capital', () => {
  assert.equal(tr('Piyasa bülteni · 30 Aralık 2026, kapanış'), 'Piyasa Bülteni · 30 Aralık 2026, Kapanış');
  assert.equal(tr('Nitelikli yatırımcı nedir: varlık eşiği'), 'Nitelikli Yatırımcı Nedir: Varlık Eşiği');
});

test('brands, abbreviations, numbers, units and addresses are left alone', () => {
  assert.equal(tr('micro1 ile iPhone ve xAI, n11.com üzerinden'), 'micro1 ile iPhone ve xAI, n11.com Üzerinden');
  assert.equal(tr("yüzde 1'den fazla, 3,5 km yol"), "Yüzde 1'den Fazla, 3,5 km Yol");
  assert.equal(tr('Ar-Ge ve Covid-19 sonrası e-ticaret'), 'Ar-Ge ve Covid-19 Sonrası E-Ticaret');
});

test('tr: foreign words starting with i take a plain I', () => {
  assert.equal(tr('insurtech girişimi influencer pazarı'), 'Insurtech Girişimi Influencer Pazarı');
});

test('quoted and bracketed words are capitalised inside the mark', () => {
  assert.equal(tr('“yeşil” tahvil (ilk kez) açıklandı'), '“Yeşil” Tahvil (İlk Kez) Açıklandı');
});

test('en: Chicago minor words, first and last word', () => {
  assert.equal(en('More Americans now expect AI to do harm'), 'More Americans Now Expect AI to Do Harm');
  assert.equal(en('What RLHF is: human preferences become a model\'s reward'), "What RLHF Is: Human Preferences Become a Model's Reward");
  assert.equal(en('Pinterest limits teen exposure to AI-generated content'), 'Pinterest Limits Teen Exposure to AI-Generated Content');
  assert.equal(en('A tool worth waiting for'), 'A Tool Worth Waiting For');
  assert.equal(en('State-of-the-art chips in the lab'), 'State-of-the-Art Chips in the Lab');
});

test('en: verb particles are capitalised, prepositions are not', () => {
  assert.equal(en('McKinsey cracks down on spending'), 'McKinsey Cracks Down on Spending');
  assert.equal(en('Google rolls out tools for up to 40 users'), 'Google Rolls Out Tools for up to 40 Users');
  assert.equal(en('OpenAI takes over the lab out of caution'), 'OpenAI Takes Over the Lab out of Caution');
});

test('nb keeps sentence case', () => {
  assert.equal(baslikHarfleri('Nitrogenutslippet fra avløp har økt', { dil: 'nb' }), 'Nitrogenutslippet fra avløp har økt');
});

test('idempotent, keeps spacing and never changes letters', () => {
  const ornekler = [
    'ihracat için ılımlı iyimserlik', 'What it is  and isn\'t', 'micro1 — “yeni” model: ve sonrası', "2026'da  AB'ye ihracat",
    'Set up to fail, or not?', 'İstanbul IŞIK ile', '', '   ', '— ·', 'e-ticaret/e-ihracat',
  ];
  for (const dil of ['tr', 'en']) {
    for (const s of ornekler) {
      const bir = baslikHarfleri(s, { dil });
      assert.equal(baslikHarfleri(bir, { dil }), bir, s);
      assert.equal(bir.toLocaleLowerCase(dil).replaceAll('ı', 'i'), s.toLocaleLowerCase(dil).replaceAll('ı', 'i'), s);
    }
  }
  assert.equal(tr(undefined), undefined);
});

test('markdown headings: link targets and code are untouched, body text too', () => {
  const md = '## yeni [rapor](https://example.com/yeni-rapor) ve `npm run build` komutu\n\nmetin ve devamı\n\n### ikinci başlık\n';
  assert.equal(araBasliklariHarfle(md, 'tr'),
    '## Yeni [Rapor](https://example.com/yeni-rapor) ve `npm run build` Komutu\n\nmetin ve devamı\n\n### İkinci Başlık\n');
});

test('markdown headings inside fenced code are not headings', () => {
  const md = '```\n# install the tool\n## run it\n```\n## run it\n';
  assert.equal(araBasliklariHarfle(md, 'en'), '```\n# install the tool\n## run it\n```\n## Run It\n');
});

test('article file: title, chart and table titles, series name and headings; nothing else', () => {
  const md = [
    '---', 'title: "elektrik ihracatı arttı"', 'description: "elektrik ihracatı arttı"', 'date: 2027-01-14T00:00:00Z',
    'grafik: {"tur":"cizgi","baslik":"aylık ihracat","birim":"bin kişi"}', 'dizi:', '  kimlik: "x"', '  ad: "enerji dizisi"',
    'kaynaklar:', '  - ad: "resmi gazete"', '---', '', '## neden arttı', '', 'gövde metni', '',
  ].join('\r\n');
  const beklenen = md
    .replace('title: "elektrik ihracatı arttı"', 'title: "Elektrik İhracatı Arttı"')
    .replace('"baslik":"aylık ihracat"', '"baslik":"Aylık İhracat"')
    .replace('ad: "enerji dizisi"', 'ad: "Enerji Dizisi"')
    .replace('## neden arttı', '## Neden Arttı');
  assert.equal(yaziHarfle(md, 'tr'), beklenen);
  assert.equal(yaziHarfle(beklenen, 'tr'), beklenen);
  assert.equal(yaziHarfle(md, 'nb'), md);
});

test('article file: unquoted and single quoted titles', () => {
  assert.equal(yaziHarfle("---\ntitle: faiz indirimi\n---\n", 'tr'), "---\ntitle: Faiz İndirimi\n---\n");
  assert.equal(yaziHarfle("---\ntitle: 'banks can''t wait'\n---\n", 'en'), "---\ntitle: 'Banks Can''t Wait'\n---\n");
});

test('chart data file: only the title changes', () => {
  const j = '{\n "tittel": "aylık ihracat",\n "under": "bin kişi",\n "serier": [{ "navn": "ihracat" }]\n}\n';
  assert.equal(grafikBasligiHarfle(j, 'tr'), j.replace('"aylık ihracat"', '"Aylık İhracat"'));
});

test('tr: small words of foreign names stay, Turkish "on" does not', () => {
  assert.equal(tr('Bank of America anketi'), 'Bank of America Anketi');
  assert.equal(tr('Made in EU düzenlemesi'), 'Made in EU Düzenlemesi');
  assert.equal(tr('Bab el-Mandeb boğazı'), 'Bab el-Mandeb Boğazı');
  assert.equal(tr('altın on dört ayın dibinde'), 'Altın On Dört Ayın Dibinde');
  assert.equal(tr('Power index sürümü v1.3 ile e2vc ve n11'), 'Power Index Sürümü v1.3 ile e2vc ve n11');
});

test('chart data file: its own language wins', () => {
  const j = '{"dil": "en", "tittel": "the share of it"}';
  assert.equal(grafikBasligiHarfle(j, 'tr'), '{"dil": "en", "tittel": "The Share of It"}');
});

test('tr: known abbreviations written small are restored', () => {
  assert.equal(tr("abd'de tüfe ve etf'i"), "ABD'de TÜFE ve ETF'i");
});

test('the word after a list number is the first word', () => {
  assert.equal(baslikHarfleri('2. the answer', { dil: 'en' }), '2. The Answer');
  assert.equal(baslikHarfleri('2. ve sonrası'), '2. Ve Sonrası');
});
