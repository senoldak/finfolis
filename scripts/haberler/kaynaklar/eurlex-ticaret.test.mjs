import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sorgu, lesSonuclar, eylem, urun, kaynakKesiti } from './eurlex-ticaret.mjs';

const RT = 'http://publications.europa.eu/resource/authority/resource-type/';
const satir = (celex, tur, baslik, girdi = '2026-11-16T10:00:00Z', tarih) => ({
  celex: { value: celex },
  tur: { value: RT + tur },
  baslik: { value: baslik },
  girdi: { value: girdi },
  ...(tarih ? { tarih: { value: tarih } } : {}),
});
const yanit = (...s) => ({ results: { bindings: s } });

test('sorgu: girdi penceresi, Türkiye/Turkey başlık süzgeci, isteğe bağlı belge tarihi', () => {
  const q = sorgu('2026-12-03');
  assert.match(q, /"2026-12-03T00:00:00"\^\^xsd:dateTime/);
  assert.match(q, /CONTAINS\(STR\(\?baslik\), "Türkiye"\)/);
  assert.match(q, /CONTAINS\(STR\(\?baslik\), "Turkey"\)/);
  assert.match(q, /OPTIONAL \{[^}]*cdm:work_date_document/);
});

test('lesSonuclar: ticaret türlerini geçirir, gürültüyü eler', () => {
  const k = lesSonuclar(yanit(
    satir('52026XC06281', 'ANNOUNC', 'Notice of initiation of an anti-dumping proceeding concerning imports of mattresses originating in the People’s Republic of China and Republic of Türkiye', '2026-11-27T08:00:00Z', '2026-11-27'),
    satir('32026R2547', 'REG_IMPL', 'Commission Implementing Regulation (EU) 2026/2547 of 13 November 2026 imposing a definitive anti-dumping duty on imports of certain cold-rolled flat steel products originating in India, Japan, Taiwan, Türkiye and Vietnam'),
    satir('32026R0001', 'REG', 'Regulation concerning Türkiye trade'),
    satir('32026D0560', 'DEC_IMPL', 'Commission Implementing Decision (EU) 2026/560 terminating the anti-dumping procedure concerning imports of certain cast iron articles originating in India and Türkiye', '2026-03-17T08:00:00Z'),
    satir('22026D2303', 'DEC_ADOPT_INTERNATION', 'Decision No 1/2026 of the EU–Türkiye Customs Cooperation Committee of 16 July 2026', '2026-10-13T08:00:00Z'),
    satir('62026CJ0001', 'JUDG', 'Judgment … Türkiye'),
    satir('62026CN0002', 'INFO_JUDICIAL', 'Case … Türkiye'),
    satir('02019R1890-20261124', 'CONS_TEXT', 'Consolidated … Türkiye'),
    satir('52026SC0001', 'SWD', 'Türkiye 2026 Report'),
    satir('52026IP0001', 'RES', 'Resolution on Türkiye'),
    satir('52026PC0477', 'PROP_DEC', 'Proposal for a COUNCIL DECISION … EU-Türkiye Customs Cooperation Committee'),
    satir('32026D2621', 'DEC', 'Council Decision (CFSP) 2026/2621 amending Decision (CFSP) 2019/1894 concerning restrictive measures in view of Türkiye’s unauthorised drilling activities'),
    satir('32025R2396', 'REG_IMPL', 'Council Implementing Regulation (EU) 2025/2396 implementing Regulation (EU) 2019/1890 concerning restrictive measures in view of Türkiye’s unauthorised drilling activities'),
    satir('52025XC01276R(01)', 'ANNOUNC', 'Corrigendum to Notice of initiation … Türkiye'),
    satir('32025R2148', 'REG_IMPL', 'Commission Implementing Regulation (EU) 2025/2148 correcting Commission Implementing Regulation (EU) 2023/265 imposing a definitive anti-dumping duty … Türkiye'),
  ));
  assert.deepEqual(k.map((x) => x.celex), ['52026XC06281', '32026R2547', '32026R0001', '22026D2303', '32026D0560']);
  assert.deepEqual(k[0], {
    celex: '52026XC06281',
    tur: 'ANNOUNC',
    baslik: 'Notice of initiation of an anti-dumping proceeding concerning imports of mattresses originating in the People’s Republic of China and Republic of Türkiye',
    girdi: '2026-11-27T08:00:00Z',
    tarih: '2026-11-27',
  });
});

test('lesSonuclar: aynı CELEX tek kayıt; bozuk yanıt fırlatır', () => {
  const b = 'Commission Implementing Regulation imposing a definitive anti-dumping duty on imports of X originating in Türkiye';
  assert.equal(lesSonuclar(yanit(satir('32026R2547', 'REG_IMPL', b), satir('32026R2547', 'REG_IMPL', b))).length, 1);
  assert.throws(() => lesSonuclar({}), /EUR-Lex/);
  assert.throws(() => lesSonuclar(null), /EUR-Lex/);
});

test('eylem: gerçek başlıklardan eylem ve önem', () => {
  const durum = [
    ['Notice of initiation of an anti-dumping proceeding concerning imports of mattresses originating in Türkiye', 'ANNOUNC', 'soruşturma başlatıldı', 60],
    ['Notice of initiation of an expiry review of the anti-dumping measures applicable to imports of certain hot-rolled flat products', 'ANNOUNC', 'gözden geçirme başlatıldı', 40],
    ['Commission Implementing Regulation (EU) 2026/2547 imposing a definitive anti-dumping duty on imports of certain cold-rolled flat steel products', 'REG_IMPL', 'kesin vergi', 70],
    ['Commission Implementing Regulation (EU) 2026/1928 imposing a definitive countervailing duty on imports of certain woven glass fibre fabrics', 'REG_IMPL', 'kesin vergi', 70],
    ['Commission Implementing Regulation (EU) 2026/1 imposing a provisional anti-dumping duty on imports of X', 'REG_IMPL', 'geçici vergi', 60],
    ['Commission Implementing Regulation (EU) 2026/2396 making imports of certain steel wire ropes and cables originating in the Republic of Türkiye subject to registration', 'REG_IMPL', 'kayıt altına alma', 40],
    ['Commission Implementing Decision (EU) 2026/560 terminating the anti-dumping procedure concerning imports of certain cast iron articles', 'DEC_IMPL', 'soruşturma sonlandırıldı', 50],
    ['Decision No 1/2026 of the EU–Türkiye Customs Cooperation Committee of 16 July 2026 concerning the mutual recognition', 'DEC_ADOPT_INTERNATION', 'gümrük birliği kararı', 50],
  ];
  for (const [b, t, ad, onem] of durum) assert.deepEqual(eylem(b, t), { ad, onem }, b);
  assert.equal(eylem('Regulation concerning something else', 'REG').ad, 'diğer');
});

test('urun: "imports of X originating in" kalıbı', () => {
  assert.equal(urun('Notice of initiation of an anti-dumping proceeding concerning imports of certain steel wire ropes and cables originating in the Republic of Türkiye'), 'certain steel wire ropes and cables');
  assert.equal(urun('Decision No 1/2026 of the EU–Türkiye Customs Cooperation Committee'), null);
});

test('kaynakKesiti: madde bölümü başı ve ilerideki Türkiye penceresi, 4000 sınırı', () => {
  const ust = 'Kesin vergi. Belge tarihi: 2026-11-13. CELEX 32026R2547.';
  const metin = 'Whereas recitals '.repeat(500) + 'HAS ADOPTED THIS REGULATION: Article 1 1. A definitive anti-dumping duty is imposed. ' +
    'India JSW Steel 9,5 '.repeat(120) + 'Türkiye Borçelik Çelik Sanayi Ticaret A.Ş. 7,8 88GI Tatmetal Çelik Sanayi ve Ticaret A. Ş. 3,0 88GJ All other imports 7,8 ' + 'Vietnam POSCO 16,0 '.repeat(400);
  const k = kaynakKesiti(metin, ust);
  assert.ok(k.startsWith(ust), 'üst bilgiyle başlar');
  assert.match(k, /HAS ADOPTED THIS REGULATION: Article 1/);
  assert.doesNotMatch(k, /Whereas recitals/);
  assert.match(k, /Türkiye Borçelik Çelik Sanayi Ticaret A\.Ş\. 7,8 88GI Tatmetal/);
  assert.ok(k.length <= 4000, `uzunluk ${k.length}`);
});

test('kaynakKesiti: madde bölümü yoksa belgenin başı', () => {
  const metin = 'Notice of initiation of an anti-dumping proceeding. ' + 'The complaint was lodged. '.repeat(400);
  const k = kaynakKesiti(metin, 'Üst');
  assert.ok(k.startsWith('Üst'));
  assert.match(k, /Notice of initiation/);
  assert.ok(k.length <= 4000);
});
