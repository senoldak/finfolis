import { test } from 'node:test';
import assert from 'node:assert/strict';
import { terfiMi, terfiOzeti } from './hent-haberler.mjs';

const olay = (id, onem) => ({ onem, icerikli: true, ucretliTek: false, adaylar: [{ id }] });

test('terfiMi: genel RSS de resmî kaynak da 60 ister (0–100); 59 bültende kalır', () => {
  assert.equal(terfiMi(olay('rss:x', 59)), false);
  assert.equal(terfiMi(olay('rss:x', 60)), true);
  assert.equal(terfiMi(olay('fed:x', 59)), false);
  assert.equal(terfiMi(olay('fed:x', 60)), true);
  assert.equal(terfiMi(olay('sec:x', 85)), true);
  assert.equal(terfiMi({ ...olay('fed:x', 100), ucretliTek: true }), false);
});

test('terfiOzeti: önem dağılımını ve terfi etmeme nedenlerini sayar', () => {
  const ol = [olay('rss:a', 80), olay('rss:b', 60), olay('rss:c', 72), { ...olay('rss:d', 80), icerikli: false }, { ...olay('rss:e', 95), ucretliTek: true }, olay('rss:f', 20)];
  assert.equal(terfiOzeti(ol), 'olaylar: 6 yeni (önem 90+:1 70-89:3 50-69:1 30-49:0 0-29:1); terfi 3, eşik altı 1, içeriksiz 1, ücretli 1');
});

// Decisions puanları Flash'tan düşük geldiği için onem'i Decisions'tan gelen olay 53'le terfi eder (24 Aralık 2026).
test('terfiMi: Decisions kaynaklı onem 53 ister; Flash ve taban onem bugünkü 60 kuralında', async () => {
  const { TERFI_ESIGI_KARAR } = await import('./hent-haberler.mjs');
  assert.equal(TERFI_ESIGI_KARAR, 53);
  assert.equal(terfiMi({ ...olay('rss:x', 57), onemKaynak: 'karar' }), true);
  assert.equal(terfiMi({ ...olay('fed:x', 53), onemKaynak: 'karar' }), true);
  assert.equal(terfiMi({ ...olay('rss:x', 52), onemKaynak: 'karar' }), false);
  assert.equal(terfiMi({ ...olay('rss:x', 57), onemKaynak: 'flash' }), false);
  assert.equal(terfiMi(olay('rss:x', 57)), false); // taban/ipucu onem
  assert.equal(terfiMi({ ...olay('rss:x', 70), onemKaynak: 'karar', ucretliTek: true }), false);
});
