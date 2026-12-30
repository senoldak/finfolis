// EVDS ve FRED çekicileri baştan sona, sahte ağla ve geçici klasörde: kaynak boş dönerse ya da seri kodu değişip değerler
// kaybolursa eski dosya aynen kalır ve betik hata koduyla çıkar ki veri alarmı açılsın (scripts/veri-calistir.sh).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEPO = fileURLToPath(new URL('../../', import.meta.url));
const kok = mkdtempSync(path.join(os.tmpdir(), 'evds-'));
after(() => rmSync(kok, { recursive: true, force: true }));
for (const k of ['scripts/veri', 'src/data', 'public/data', 'public/grafikler']) mkdirSync(path.join(kok, k), { recursive: true });
writeFileSync(path.join(kok, 'package.json'), '{"type":"module"}');

// EVDS sahte yanıtı: istekteki her seri için olağan değerler; YOK listesindeki seriler satırda null gelir (EVDS böyle döner).
writeFileSync(path.join(kok, 'ag.mjs'), `
const { bos, yok = [], durum = 200, gecikme = [] } = JSON.parse(process.env.AG);
const DEGER = { 'TP.REZVARPD.K1': 150000, 'TP.REZVARPD.K2': 45000, 'TP.REZVARPD.K10': 95000, 'TP.DOVVARNC.K15': -16000, 'TP.REZVARPD.K3': 9995, 'TP.AB.A02': 9e9, 'TP.AB.A10': 7e9, 'TP.DK.USD.A.YTL': 51, 'TP.SWAPTEKTAR.TOTALSTOKALIMYONLU': 16000, 'TP.ALTINPIYASA.KAP03': 3600 };
globalThis.fetch = async (adres) => {
  const url = String(adres);
  if (url.includes('fred')) return new Response(bos ? 'observation_date,X\\n' : 'observation_date,X\\n2026-03-01,-50\\n2026-04-01,10\\n2026-05-01,20\\n2026-06-01,30\\n2026-07-01,40\\n2026-08-01,100\\n2026-09-01,200\\n2026-10-01,300\\n2026-11-01,400\\n');
  if (durum !== 200) return new Response('x', { status: durum });
  const seriler = url.match(/series=([^&]+)/)[1].split('-');
  const gunluk = seriler.length > 1;
  const son = url.match(/endDate=(\\d\\d)-(\\d\\d)-(\\d{4})/);
  const tarihler = (gunluk ? ['24-12-2026', '25-12-2026', '28-12-2026'] : [...(url.includes('TP.REZVARPD.K3&') ? ['2026-3', '2026-4', '2026-5', '2026-6', '2026-7'] : []), '2026-8', '2026-9', '2026-10', '2026-11']).filter((t) => gunluk || Number(t.slice(5)) <= Number(son[2]) || son[3] > '2026');
  const items = bos ? [] : tarihler.map((Tarih, i) => ({ Tarih, ...Object.fromEntries(seriler.map((s) => [s.replaceAll('.', '_'), yok.includes(s) || (gecikme.includes(s) && i === tarihler.length - 1) ? null : String(DEGER[s] + i)])) }));
  return new Response(JSON.stringify({ items }));
};`);

const BETIK = {
  swap: { yol: 'scripts/tcmb-swap-orani.mjs', veri: 'src/data/tcmb-swap-orani.json', seriler: ['TP.REZVARPD.K1', 'TP.REZVARPD.K2', 'TP.REZVARPD.K10', 'TP.DOVVARNC.K15'] },
  net: { yol: 'scripts/tcmb-net-pozisyon-degisimi.mjs', veri: 'src/data/tcmb-net-pozisyon-degisimi.json', seriler: ['TP.AB.A02', 'TP.AB.A10', 'TP.DK.USD.A.YTL', 'TP.ALTINPIYASA.KAP03'] },
  tahvil: { yol: 'scripts/veri/abd-tahvil.mjs', veri: 'src/data/abd-tahvil.json', seriler: ['TP.REZVARPD.K3'] },
};
for (const b of Object.values(BETIK)) cpSync(path.join(DEPO, b.yol), path.join(kok, b.yol));

function calis({ yol, veri }, ag) {
  writeFileSync(path.join(kok, veri), 'ESKI');
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(path.join(kok, 'ag.mjs')).href, yol], { cwd: kok, encoding: 'utf8', env: { ...process.env, AG: JSON.stringify(ag), EVDS_API_KEY: 'anahtar', CI: '1' } });
  const icerik = readFileSync(path.join(kok, veri), 'utf8');
  return { kod: r.status, gunluk: r.stdout + r.stderr, eski: icerik === 'ESKI', veri: icerik === 'ESKI' ? null : JSON.parse(icerik) };
}

for (const [ad, b] of Object.entries(BETIK)) {
  test(`${ad}: olağan yanıtta dosya yazılır`, () => {
    const r = calis(b, {});
    assert.equal(r.kod, 0, r.gunluk);
    assert.ok(r.veri.seri.length >= 2);
  });
  for (const [durum, ag] of [['boş yanıt', { bos: true }], ['sunucu hatası', { durum: 500 }], ...b.seriler.map((s) => [`${s} değersiz`, { yok: [s] }])]) {
    test(`${ad}: ${durum} → eski dosya kalır, hata koduyla çıkar`, () => {
      const r = calis(b, ag);
      assert.equal(r.eski, true, `eski veri ezildi: ${JSON.stringify(r.veri?.seri?.at(-1))}`);
      assert.equal(r.kod, 1, r.gunluk);
    });
  }
}

test('swap: bir seri son ayda gecikirse o ay sıfırla doldurulmaz, atlanır', () => {
  const r = calis(BETIK.swap, { gecikme: ['TP.DOVVARNC.K15'] });
  assert.equal(r.kod, 0, r.gunluk);
  assert.equal(r.veri.seri.at(-1).tarih, '2026-10');
});

test('tahvil: TCMB serisi bugüne kadar istenir, son ayın değeri boş kalmaz', () => {
  assert.equal(calis(BETIK.tahvil, {}).veri.seri.at(-1).tcmbStok, 10003);
});
