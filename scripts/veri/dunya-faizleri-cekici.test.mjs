// BIS yanıtı eksilirse veri üretilmez: eski dosya kalır, betik hata koduyla çıkar (main yalnız başarıda yazar).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { ULKELER } from '../../src/lib/dunya-faizleri.mjs';
import { deflateRawSync } from 'node:zlib';
import { dunyaFaizleriUret } from './dunya-faizleri.mjs';

const asil = globalThis.fetch;
after(() => { globalThis.fetch = asil; });
const csv = (kodlar, donemler) => `REF_AREA,TIME_PERIOD,OBS_VALUE\n${kodlar.flatMap((k) => donemler.map((d, i) => `${k},${d},${i + 2}`)).join('\n')}\n`;
const HEPSI = ULKELER.map((u) => u.bis);
const GUN = new Date().toISOString().slice(0, 10);
const sahte = ({ faiz = csv(HEPSI, ['2025-01-02', GUN]), tufe = csv(HEPSI, [GUN.slice(0, 7)]) }) => {
  globalThis.fetch = async (url) => new Response(String(url).includes('WS_CBPOL') ? faiz : tufe);
};

test('olağan yanıtta her ülke için satır üretilir', async () => {
  sahte({});
  const v = await dunyaFaizleriUret();
  assert.equal(v.satirlar.length, ULKELER.length);
  assert.ok(v.satirlar.every((s) => s.faiz !== null && s.tufe));
});
test('bir ülkenin faiz serisi eksikse hata, ülke adıyla', async () => {
  sahte({ faiz: csv(HEPSI.slice(1), ['2025-01-02', GUN]) });
  await assert.rejects(dunyaFaizleriUret(), new RegExp(`eksik: ${ULKELER[0].kod}`));
});
test('faiz ya da TÜFE yanıtı boş veya sütunları değişmişse hata', async () => {
  for (const bozuk of ['REF_AREA,TIME_PERIOD,OBS_VALUE\n', 'ulke,donem,deger\nTR,2026,1\n']) {
    sahte({ faiz: bozuk });
    await assert.rejects(dunyaFaizleriUret());
    sahte({ tufe: bozuk });
    await assert.rejects(dunyaFaizleriUret(), /TÜFE/);
  }
});

// Tek dosyalı zip: yerel başlık, veri, merkezî dizin, bitiş kaydı.
const zip = (metin) => {
  const veri = deflateRawSync(Buffer.from(metin)), ad = Buffer.from('a.csv');
  const yerel = Buffer.alloc(30); yerel.writeUInt32LE(0x04034b50, 0); yerel.writeUInt16LE(8, 8); yerel.writeUInt16LE(ad.length, 26);
  const dizin = Buffer.alloc(46); dizin.writeUInt32LE(0x02014b50, 0); dizin.writeUInt16LE(8, 10); dizin.writeUInt32LE(veri.length, 20); dizin.writeUInt16LE(ad.length, 28);
  const son = Buffer.alloc(22); son.writeUInt32LE(0x06054b50, 0); son.writeUInt32LE(30 + ad.length + veri.length, 16);
  return Buffer.concat([yerel, ad, veri, dizin, ad, son]);
};
const toplu = (gun) => ({
  WS_CBPOL: `FREQ,REF_AREA,TITLE,2025-01,2025-01-02,${gun}\n${HEPSI.map((k) => `D,${k},"a, b",9,2,3\nM,${k},x,9,9,9`).join('\n')}\n`,
  WS_LONG_CPI: `FREQ,REF_AREA,UNIT_MEASURE,2025,${GUN.slice(0, 7)}\n${HEPSI.map((k) => `M,${k},628,1,120\nM,${k},771,1,4`).join('\n')}\n`,
});
const apiKapali = (dosyalar) => {
  globalThis.fetch = async (url) => (String(url).includes('stats.bis.org') ? new Response('', { status: 503 }) : new Response(zip(dosyalar[String(url).includes('WS_CBPOL') ? 'WS_CBPOL' : 'WS_LONG_CPI'])));
};
test("API 503 verirse aynı seri BIS'in toplu dosyasından okunur", async () => {
  apiKapali(toplu(GUN));
  const v = await dunyaFaizleriUret();
  assert.equal(v.referansTarih, GUN);
  assert.ok(v.satirlar.filter((s) => s.kod !== 'TUR').every((s) => s.faiz === 3 && s.tufe.deger === 4));
});
test('toplu dosya sitedeki veriden eskiyse hata: faizler geriye dönmez', async () => {
  apiKapali(toplu('2025-02-03'));
  await assert.rejects(dunyaFaizleriUret(), /sitedeki veriden eski/);
});
test('API yanıt verse de veri haftalardır güncellenmemişse hata', async () => {
  sahte({ faiz: csv(HEPSI, ['2025-01-02', '2025-02-03']) });
  await assert.rejects(dunyaFaizleriUret(), /günden eski/);
});
