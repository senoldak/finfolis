import test from 'node:test';
import assert from 'node:assert/strict';
import { haritadanCikanListe } from './harita-liste.mjs';

test('Harita: sayfalama ve arşiv günleri çıkar', () => {
  for (const yol of ['/kategori/ekonomi/2/', '/kategori/kripto/32/', '/konu/yapay-zeka/26/', '/arsiv/2026-11-16/']) {
    assert.equal(haritadanCikanListe(yol), true, yol);
  }
});

test('Harita: ana liste sayfaları ve yazılar kalır', () => {
  for (const yol of ['/kategori/ekonomi/', '/konu/', '/konu/yapay-zeka/', '/arsiv/', '/haber/2026-ekim/', '/veri/enflasyon/', '/']) {
    assert.equal(haritadanCikanListe(yol), false, yol);
  }
});
