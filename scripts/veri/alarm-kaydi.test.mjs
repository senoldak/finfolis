import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { alarmKaydet, ozetle } from './alarm-kaydi.mjs';

test('alarmKaydet: ortam yoksa yazmaz; başarıda yalnız ad, hatada .err', async () => {
  assert.equal(await alarmKaydet('resmi-veri', 'x', {}), false);
  const d = await mkdtemp(path.join(tmpdir(), 'alarm-'));
  const ortam = { VERI_BETIKLER: path.join(d, 'b.txt'), VERI_HATALAR: path.join(d, 'h') };
  await alarmKaydet('sektor-karnesi', null, ortam);
  await alarmKaydet('resmi-veri', '1/2 seri alınamadı: ufe (400)', ortam);
  assert.equal(await readFile(ortam.VERI_BETIKLER, 'utf8'), 'sektor-karnesi\nresmi-veri\n');
  assert.equal(await readFile(path.join(ortam.VERI_HATALAR, 'resmi-veri.err'), 'utf8'), '1/2 seri alınamadı: ufe (400)\n');
  await assert.rejects(readFile(path.join(ortam.VERI_HATALAR, 'sektor-karnesi.err')));
});

test('ozetle: adres silinir, sayı ve birim başta', () => {
  assert.equal(ozetle([], 52, 'seri'), null);
  assert.equal(
    ozetle([{ ad: 'ufe', mesaj: '400 Bad Request: https://evds3.tcmb.gov.tr/x?y=1' }, { ad: 'turizm', mesaj: 'fetch failed' }], 52, 'seri'),
    '2/52 seri alınamadı: ufe (400 Bad Request), turizm (fetch failed)',
  );
});
