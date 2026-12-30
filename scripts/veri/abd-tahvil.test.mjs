import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alimDonemiOzeti } from './abd-tahvil.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const jsonPath = resolve(__dirname, '../../src/data/abd-tahvil.json');
const svgPath = resolve(__dirname, '../../public/grafikler/turkiye-abd-tahvil-akimlari.svg');
const componentPath = resolve(__dirname, '../../src/components/AbdTahvilAkimGrafigi.astro');

test('abd-tahvil.json var ve geçerli şemada', () => {
  assert.ok(existsSync(jsonPath), 'abd-tahvil.json dosyası mevcut olmalı');
  const data = JSON.parse(readFileSync(jsonPath, 'utf8'));

  assert.ok(data.guncellenme, 'guncellenme tarihi olmalı');
  assert.deepEqual(data.alimDonemi, alimDonemiOzeti(data.seri), 'dönem özeti seriden türemeli');

  assert.ok(Array.isArray(data.seri), 'seri dizisi olmalı');
  assert.ok(data.seri.length >= 20, 'en az 20 aylık veri olmalı');

  const son = data.seri.at(-1);
  assert.ok(son.donem >= '2026-08', 'son dönem en az Ağustos 2026 olmalı');
});

test('alimDonemiOzeti: akım ve TCMB stok farkı aynı ayları kapsar', () => {
  const ay = (donem, netAkim, tcmbStok) => ({ donem, etiket: donem, netAkim, tcmbStok });
  const seri = [ay('2026-03', -50, 100), ay('2026-04', 10, 110), ay('2026-05', 20, 135), ay('2026-06', 99, 300)];
  const o = alimDonemiOzeti(seri, { etiket: 'x', ilk: '2026-04', son: '2026-05' });
  assert.equal(o.ticNetMilyonUsd, 30);
  assert.equal(o.tcmbFarkMilyonUsd, 35, 'taban, dönemden önceki ayın sonu');
  assert.throws(() => alimDonemiOzeti(seri.slice(1), { etiket: 'x', ilk: '2026-04', son: '2026-05' }));
});

test('tahvil sayfaları alımı TCMB’ye kanıtlanmış gibi yazmaz', () => {
  for (const f of ['pages/veri/abd-tahvil-akimlari.astro', 'pages/veri/abd-tahvilleri.astro', 'components/AbdTahvilAkimGrafigi.astro']) {
    const metin = readFileSync(resolve(__dirname, '../../src', f), 'utf8');
    assert.doesNotMatch(metin, /%99,6|Son 4 Ay|kanıtlamaktadır|kesinleştirir|birebir/, f);
  }
});

test('turkiye-abd-tahvil-akimlari.svg var ve geçerli SVG', () => {
  assert.ok(existsSync(svgPath), 'turkiye-abd-tahvil-akimlari.svg mevcut olmalı');
  const svg = readFileSync(svgPath, 'utf8');
  assert.ok(svg.includes('<svg'), 'SVG açılış etiketi olmalı');
  assert.ok(svg.includes('</svg>'), 'SVG kapanış etiketi olmalı');
  assert.ok(svg.includes("Türkiye'nin Aylık ABD Hazine Tahvili Net Alım-Satımları"), 'Başlık içermeli');
  assert.ok(svg.includes('FORTREASNET12807'), 'FRED seri kodunu içermeli');
});

test('AbdTahvilAkimGrafigi.astro bileşeni var ve interaktif özelliklere sahip', () => {
  assert.ok(existsSync(componentPath), 'AbdTahvilAkimGrafigi.astro mevcut olmalı');
  const code = readFileSync(componentPath, 'utf8');
  assert.ok(code.includes('data-abd-tahvil-akim-grafik'), 'veri niteliği içermeli');
  assert.ok(code.includes('data-aralik'), 'zaman aralığı filtre butonları olmalı');
  assert.ok(code.includes('data-mod'), 'görünüm modu butonları olmalı');
  assert.ok(code.includes('canli-gosterge-paneli'), 'canlı KPI inceleme paneli olmalı');
  assert.ok(code.includes('tic-tooltip-grup'), 'SVG tooltip balonu olmalı');
  assert.ok(code.includes('tic-rehber-dikey'), 'dikey kılavuz çizgisi olmalı');
});
