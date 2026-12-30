import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haberGorseli } from './haber-gorsel.mjs';

const tablo = { satirlar: [['Enflasyon', '32,1']] };
const grafik = { satirlar: [{ etiket: 'Faiz', metin: '%37,5' }] };

test('haberGorseli: ikisi birden varsa yalnız rakamları metinde geçen gösterilir', () => {
  assert.deepEqual(haberGorseli({ tablo, grafik }, 'Enflasyon yüzde 32,1.'), { tablo });
  assert.deepEqual(haberGorseli({ tablo, grafik }, 'Faiz yüzde 37,5.'), { grafik });
  assert.deepEqual(haberGorseli({ tablo, grafik }, 'Rakam yok.'), {});
  assert.deepEqual(haberGorseli({ tablo }, 'Rakam yok.'), { tablo, grafik: undefined });
});
