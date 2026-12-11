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

// ── Görev 2: belge indirme ve aday ─────────────────────────────────────
import eurlex, { belgeAl } from './eurlex-ticaret.mjs';

const KESIN = 'Commission Implementing Regulation (EU) 2026/2547 of 13 November 2026 imposing a definitive anti-dumping duty on imports of certain cold-rolled flat steel products originating in India, Japan, Taiwan, Türkiye and Vietnam';
const XHTML = { 'content-type': 'application/xhtml+xml;charset=UTF-8' };
const belgeHtml = () => `<html><body><p>${'Whereas the Commission examined the injury. '.repeat(40)}</p>
<p>HAS ADOPTED THIS REGULATION:</p><p>Article 1</p><table><tr><td>Türkiye</td><td>Borçelik Çelik Sanayi Ticaret A.Ş.</td><td>7,8</td></tr>
<tr><td>Tatmetal Çelik Sanayi ve Ticaret A. Ş.</td><td>3,0</td></tr></table><p>${'This Regulation shall enter into force on the day following publication. '.repeat(10)}</p></body></html>`;

// Sahte ağ: SPARQL ucu verilen satırları, Cellar her CELEX için belgeyi döndürür.
function sahteAg({ satirlar = [], belge = () => new Response(belgeHtml(), { headers: XHTML }), sparql } = {}) {
  const istekler = [];
  const getir = async (url, opts = {}) => {
    istekler.push({ url: String(url), opts });
    if (String(url).includes('/webapi/rdf/sparql')) return sparql ? sparql() : Response.json(yanit(...satirlar));
    return belge(String(url));
  };
  const beklemeler = [];
  return { getir, bekle: async (ms) => beklemeler.push(ms), istekler, beklemeler };
}
const SIMDI = new Date('2026-11-18T08:00:00Z');

test('hent: kesin vergi kararından aday', async () => {
  const ag = sahteAg({ satirlar: [satir('32026R2547', 'REG_IMPL', KESIN, '2026-11-16T10:00:00Z', '2026-11-13')] });
  const [a, ...fazla] = await eurlex.hent({ simdi: SIMDI, goruldu: () => false, getir: ag.getir, bekle: ag.bekle });
  assert.equal(fazla.length, 0);
  assert.equal(eurlex.ad, 'eurlex');
  assert.equal(a.id, 'eurlex:32026R2547');
  assert.equal(a.kategori, 'ekonomi');
  assert.equal(a.bolge, 'turkiye');
  assert.equal(a.ucretli, false);
  assert.equal(a.onem, 70);
  assert.equal(a.baslik, 'cold-rolled flat steel products: AB kesin vergi');
  assert.deepEqual(a.tarih, new Date('2026-11-16T10:00:00Z'));
  assert.deepEqual(a.kaynaklar, [{ ad: 'EUR-Lex', url: 'https://eur-lex.europa.eu/legal-content/TR/TXT/?uri=CELEX:32026R2547' }]);
  assert.match(a.kaynakMetni, /Borçelik/);
  assert.ok(a.kaynakMetni.length <= 4000);
  assert.equal(typeof a.kapak, 'function');
  assert.ok(a.kapakAlt);
  const sq = new URL(ag.istekler[0].url);
  assert.match(sq.searchParams.get('query'), /"2026-11-11T00:00:00"/, 'pencere 7 gün');
});

test('hent: ürün yoksa resmî başlığın ilk 120 karakteri', async () => {
  const b = 'Commission Implementing Regulation (EU) 2026/1 amending Regulation (EU) 2026/2 as regards the customs treatment of certain goods from Türkiye and other partner countries';
  const ag = sahteAg({ satirlar: [satir('32026R0001', 'REG_IMPL', b)] });
  const [a] = await eurlex.hent({ simdi: SIMDI, goruldu: () => false, getir: ag.getir, bekle: ag.bekle });
  assert.equal(a.baslik, `${b.slice(0, 120)}: AB diğer`);
});

test('hent: görülmüş belge indirilmez', async () => {
  const ag = sahteAg({ satirlar: [satir('32026R2547', 'REG_IMPL', KESIN)] });
  const r = await eurlex.hent({ simdi: SIMDI, goruldu: (id) => id === 'eurlex:32026R2547', getir: ag.getir, bekle: ag.bekle });
  assert.deepEqual(r, []);
  assert.equal(ag.istekler.length, 1, 'yalnız SPARQL');
});

test('hent: çalıştırma başına en çok 4 belge, aralarında 1 sn', async () => {
  const satirlar = [1, 2, 3, 4, 5, 6].map((i) => satir(`32026R000${i}`, 'REG_IMPL', KESIN));
  const ag = sahteAg({ satirlar });
  const r = await eurlex.hent({ simdi: SIMDI, goruldu: () => false, getir: ag.getir, bekle: ag.bekle });
  assert.equal(ag.istekler.filter((x) => x.url.includes('/resource/celex/')).length, 4);
  assert.equal(r.length, 4);
  assert.ok(ag.beklemeler.length >= 3 && ag.beklemeler.every((ms) => ms === 1000));
});

test('hent: ctx.limit aday sayısını sınırlar', async () => {
  const ag = sahteAg({ satirlar: [1, 2, 3].map((i) => satir(`32026R000${i}`, 'REG_IMPL', KESIN)) });
  const r = await eurlex.hent({ simdi: SIMDI, goruldu: () => false, limit: 2, getir: ag.getir, bekle: ag.bekle });
  assert.equal(r.length, 2);
});

test('belgeAl: Cellar CELEX adresi, İngilizce, XHTML metni', async () => {
  const ag = sahteAg();
  const m = await belgeAl('32026R2547', { getir: ag.getir });
  assert.equal(ag.istekler[0].url, 'http://publications.europa.eu/resource/celex/32026R2547');
  assert.equal(new Headers(ag.istekler[0].opts.headers).get('accept-language'), 'eng');
  assert.equal(ag.istekler[0].opts.redirect, 'follow');
  assert.match(m, /Borçelik Çelik Sanayi Ticaret A\.Ş\./);
  assert.doesNotMatch(m, /<td>/);
});

test('belgeAl: HTML olmayan, boş ve 404 yanıt hata', async () => {
  const dene = (belge) => belgeAl('32026R2547', { getir: sahteAg({ belge }).getir });
  await assert.rejects(dene(() => new Response('%PDF-1.7', { headers: { 'content-type': 'application/pdf' } })), /32026R2547/);
  await assert.rejects(dene(() => new Response('', { headers: XHTML })), /32026R2547/);
  await assert.rejects(dene(() => new Response('yok', { status: 404 })), /404/);
});

test('hent: metin alınamaz ya da kısaysa aday yok, uyarı CELEX taşır', async (t) => {
  const uyarilar = [];
  t.mock.method(console, 'warn', (...a) => uyarilar.push(a.join(' ')));
  const kisa = sahteAg({ satirlar: [satir('32026R2547', 'REG_IMPL', KESIN)], belge: () => new Response('<p>HAS ADOPTED THIS REGULATION: kısa</p>', { headers: XHTML }) });
  assert.deepEqual(await eurlex.hent({ simdi: SIMDI, goruldu: () => false, getir: kisa.getir, bekle: kisa.bekle }), []);
  const yok = sahteAg({ satirlar: [satir('32026R2548', 'REG_IMPL', KESIN)], belge: () => new Response('', { status: 404 }) });
  assert.deepEqual(await eurlex.hent({ simdi: SIMDI, goruldu: () => false, getir: yok.getir, bekle: yok.bekle }), []);
  assert.ok(uyarilar.some((u) => u.includes('32026R2547')));
  assert.ok(uyarilar.some((u) => u.includes('32026R2548')));
});

test('hent: SPARQL hatası fırlar', async () => {
  const ag = sahteAg({ sparql: () => new Response('down', { status: 503 }) });
  await assert.rejects(eurlex.hent({ simdi: SIMDI, goruldu: () => false, getir: ag.getir, bekle: ag.bekle }), /503/);
});

// ── Son inceleme düzeltmeleri ──────────────────────────────────────────
import { iz, ayniOlay } from '../tekrar.mjs';

async function tekAday(celex, tur, baslik, girdi = '2026-11-16T10:00:00Z', tarih) {
  const ag = sahteAg({ satirlar: [satir(celex, tur, baslik, girdi, tarih)] });
  const [a] = await eurlex.hent({ simdi: SIMDI, goruldu: () => false, getir: ag.getir, bekle: ag.bekle });
  return a;
}

test('başlık: farklı ürünlere ve farklı gümrük birliği kararlarına ait adaylar mükerrer sayılmaz', async () => {
  const soguk = await tekAday('32026R2547', 'REG_IMPL', KESIN);
  const sicak = await tekAday('32026R9999', 'REG_IMPL', 'Commission Implementing Regulation (EU) 2026/9999 imposing a definitive anti-dumping duty on imports of certain hot-rolled flat products of iron, non-alloy or other alloy steel originating in Türkiye');
  assert.ok(!ayniOlay(iz(soguk), iz(sicak)), `${soguk.baslik} | ${sicak.baslik}`);
  const aeo = await tekAday('22026D2303', 'DEC_ADOPT_INTERNATION', 'Decision No 1/2026 of the EU–Türkiye Customs Cooperation Committee of 16 July 2026 concerning the mutual recognition of the authorised economic operator programmes');
  const atr = await tekAday('22025D1239', 'DEC_ADOPT_INTERNATION', 'Decision No 1/2025 of the EU-Türkiye Customs Cooperation Committee of 24 April 2025 on the use of A.TR movement certificates issued electronically');
  assert.ok(!ayniOlay(iz(aeo), iz(atr)), `${aeo.baslik} | ${atr.baslik}`);
  assert.equal(aeo.baslik, 'the mutual recognition of the authorised economic operator programmes: AB gümrük birliği kararı');
});

test('tarih: Cellar giriş tarihi (yayım), belge tarihi değil', async () => {
  const b = 'Decision No 1/2026 of the EU–Türkiye Customs Cooperation Committee of 16 July 2026 concerning the mutual recognition of the authorised economic operator programmes';
  const a = await tekAday('22026D2303', 'DEC_ADOPT_INTERNATION', b, '2026-10-13T08:00:00Z', '2026-07-16');
  assert.deepEqual(a.tarih, new Date('2026-10-13T08:00:00Z'));
  assert.match(a.kaynakMetni, /Document date: 2026-07-16/);
  const tarihsiz = await tekAday('32026R2547', 'REG_IMPL', KESIN, '2026-11-16T10:00:00Z');
  assert.match(tarihsiz.kaynakMetni, /Document date: 2026-11-16/);
});

// ── Ertelenen küçük konular ────────────────────────────────────────────
test('lesSonuclar: ticaretle ilgisi olmayan başlıklar elenir', () => {
  const k = lesSonuclar(yanit(
    satir('32026D0700', 'DEC_IMPL', 'Commission Implementing Decision on the financing of the annual action plan in favour of the Republic of Türkiye for 2026 under the Instrument for Pre-accession Assistance'),
    satir('32026R0800', 'REG_IMPL', 'Commission Implementing Regulation amending Regulation (EU) 2019/1793 as regards the official controls on hazelnuts from Türkiye'),
    satir('32026R2547', 'REG_IMPL', KESIN),
    satir('22026D2303', 'DEC_ADOPT_INTERNATION', 'Decision No 1/2026 of the EU–Türkiye Customs Cooperation Committee of 16 July 2026 concerning the mutual recognition'),
  ));
  assert.deepEqual(k.map((x) => x.celex).sort(), ['22026D2303', '32026R2547']);
});

test('kaynakKesiti: Türkiye yalnız baş kısımdaysa pencere eklenmez', () => {
  const metin = 'HAS ADOPTED THIS REGULATION: Article 1 imports originating in Türkiye shall be subject to a duty of 7,8 %. ' + 'Article 2 This Regulation shall enter into force. '.repeat(120);
  const k = kaynakKesiti(metin, 'Üst');
  assert.doesNotMatch(k, /\n…\n/);
  assert.ok(k.startsWith('Üst\nHAS ADOPTED'));
  assert.ok(k.length <= 4000);
});

test('kaynakKesiti: pencere ülke listesindeki ya da "originating in" sonrasındaki anmayı değil, tablo satırını seçer', () => {
  const tanim = 'flat-rolled products of iron or non-alloy steel, currently falling under CN codes ex 7209 15 00 , 7209 16 90 '.repeat(15);
  const metin = `HAS ADOPTED THIS REGULATION: Article 1 1. A definitive anti-dumping duty is imposed on imports of ${tanim} and originating in India, Japan, Taiwan, Türkiye and Vietnam. 2. The rates shall be as follows: ` +
    'India JSW Steel 9,5 88GB '.repeat(110) + 'Türkiye Borçelik Çelik Sanayi Ticaret A.Ş. 7,8 88GI Tatmetal Çelik 3,0 88GJ ' + 'Vietnam POSCO 16,0 '.repeat(300);
  const k = kaynakKesiti(metin, 'Üst');
  assert.match(k, /Türkiye Borçelik Çelik Sanayi Ticaret A\.Ş\. 7,8 88GI Tatmetal/);
  assert.ok(k.length <= 4000);
});

test('belgeAl: hata yanıtının gövdesi kapatılır', async () => {
  for (const [status, tur] of [[404, 'text/html'], [200, 'application/pdf']]) {
    let kapatildi = false;
    const govde = new ReadableStream({ pull(c) { c.enqueue(new TextEncoder().encode('x')); }, cancel() { kapatildi = true; } });
    await assert.rejects(belgeAl('32026R2547', { getir: async () => new Response(govde, { status, headers: { 'content-type': tur } }) }));
    assert.ok(kapatildi, `${status} ${tur}`);
  }
});

test('belgeAl: Cellar metninin başındaki FORMEX dosya adı atılır', async () => {
  const getir = async () => new Response('<html><body><p>-</p><p>L_202602547EN.01000101.fmx.xml</p><p>Official Journal of the European Union</p><p>HAS ADOPTED THIS REGULATION:</p></body></html>', { headers: XHTML });
  const m = await belgeAl('32026R2547', { getir });
  assert.doesNotMatch(m, /fmx\.xml/);
  assert.match(m, /^Official Journal/);
});

test('belgeAl: 300 Multiple Choices yanıtında ilk DOC bağlantısı izlenir', async () => {
  const cagri = [];
  const DOC1 = 'http://publications.europa.eu/resource/cellar/abc.0006.03/DOC_1';
  const getir = async (url) => {
    cagri.push(String(url));
    if (String(url).endsWith('/DOC_1')) return new Response('<html><body><p>Annex: duty rates for Türkiye.</p></body></html>', { headers: XHTML });
    return new Response(`<html><body><a href="${DOC1}">DOC_1</a> <a href="http://publications.europa.eu/resource/cellar/abc.0006.03/DOC_2">DOC_2</a></body></html>`, { status: 300, headers: { 'content-type': 'text/html' } });
  };
  const m = await belgeAl('32026R2547', { getir });
  assert.deepEqual(cagri, ['http://publications.europa.eu/resource/celex/32026R2547', DOC1]);
  assert.match(m, /duty rates for Türkiye/);
});

test('belgeAl: DOC bağlantısı olmayan 300 yanıtı CELEX ile hata verir', async () => {
  const getir = async () => new Response('<html>yok</html>', { status: 300, headers: { 'content-type': 'text/html' } });
  await assert.rejects(belgeAl('32026R2547', { getir }), /32026R2547.*300/);
});

test('hent: ilk çalıştırmada limit dışında kalan kayıtlar kesilen sayılır, indirme sınırı dışındakiler sayılmaz', async () => {
  const kesilen = [];
  const ag = sahteAg({ satirlar: [1, 2, 3].map((i) => satir(`32026R000${i}`, 'REG_IMPL', KESIN)) });
  const r = await eurlex.hent({ simdi: SIMDI, goruldu: () => false, limit: 1, kesilen: (id) => kesilen.push(id), getir: ag.getir, bekle: ag.bekle });
  assert.equal(r.length, 1);
  assert.deepEqual(kesilen, ['eurlex:32026R0002', 'eurlex:32026R0003']);
  const kesilen2 = [];
  const ag2 = sahteAg({ satirlar: [1, 2, 3, 4, 5, 6].map((i) => satir(`32026R000${i}`, 'REG_IMPL', KESIN)) });
  await eurlex.hent({ simdi: SIMDI, goruldu: () => false, kesilen: (id) => kesilen2.push(id), getir: ag2.getir, bekle: ag2.bekle });
  assert.deepEqual(kesilen2, [], 'indirme sınırı kalanları sonraki çalıştırmaya bırakır');
});
