// BIS yanıtı eksilirse veri üretilmez: eski dosya kalır, betik hata koduyla çıkar (main yalnız başarıda yazar).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { ULKELER } from '../../src/lib/dunya-faizleri.mjs';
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
