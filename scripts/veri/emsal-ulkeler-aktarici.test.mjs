import { test } from 'node:test';
import assert from 'node:assert/strict';
import { oecdIndir } from './emsal-ulkeler.mjs';

const YOL = 'OECD.SDD.STES,DSD_KEI@DF_KEI,4.0/.+M+Q.B1GQ_Q+UNEMP+IRLT....?startPeriod=2025-06';
const ORTAM = { MOTOR_URL: 'https://saat.example', MOTOR_ANAHTARI: 'a'.repeat(32) };
const yanit = (govde, status, aktaran = true) => new Response(govde, { status, headers: aktaran ? { 'x-aktaran': 'mecmua-saat' } : {} });

test('oecdIndir: motor ayarlıysa istek saat aktarıcısından geçer; yol kodlanır, anahtar Bearer ile gider', async () => {
  const istenen = [];
  const metin = await oecdIndir(YOL, { env: ORTAM, fetchFn: async (u, sec) => (istenen.push({ u, sec }), yanit('csv', 200)) });
  assert.equal(metin, 'csv');
  assert.equal(istenen.length, 1);
  assert.equal(istenen[0].u, `https://saat.example/motor/finfolis/oecd?yol=${encodeURIComponent(YOL)}`);
  assert.match(istenen[0].u, /%2BM%2BQ/);
  assert.equal(istenen[0].sec.headers.Authorization, `Bearer ${'a'.repeat(32)}`);
});

test('oecdIndir: aktarıcının taşıdığı OECD hatası doğrudan denenmeden fırlar (404 önekli: boş sonuç)', async () => {
  for (const durum of [404, 500]) {
    let cagri = 0;
    await assert.rejects(oecdIndir(YOL, { env: ORTAM, fetchFn: async () => (cagri++, yanit('x', durum)) }), new RegExp(`^Error: ${durum} `));
    assert.equal(cagri, 1);
  }
});

test('oecdIndir: aktarıcı yanıt vermezse ya da başlıksızsa (uç yüklenmemiş) doğrudan OECD ye düşer', async () => {
  for (const ilk of [async () => { throw new TypeError('ağ'); }, async () => yanit('{"hata":"bilinmeyen uç"}', 404, false)]) {
    const istenen = [];
    let n = 0;
    const metin = await oecdIndir(YOL, { env: ORTAM, fetchFn: async (u, sec) => (istenen.push(u), n++ === 0 ? ilk() : new Response('dogrudan', { status: 200 })) });
    assert.equal(metin, 'dogrudan');
    assert.equal(istenen[1], `https://sdmx.oecd.org/public/rest/data/${YOL}`);
  }
});

test('oecdIndir: motor ayarı yoksa doğrudan OECD', async () => {
  const istenen = [];
  assert.equal(await oecdIndir(YOL, { env: {}, fetchFn: async (u) => (istenen.push(u), new Response('d', { status: 200 })) }), 'd');
  assert.deepEqual(istenen, [`https://sdmx.oecd.org/public/rest/data/${YOL}`]);
});
