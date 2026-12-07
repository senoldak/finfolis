import test from 'node:test';
import assert from 'node:assert/strict';
import { DIZI_KIMLIK, diziSemasi, diziYazilari } from './dizi.mjs';

const yazi = (id, dizi, gun = 1) => ({ id, data: { date: new Date(`2027-01-${String(gun).padStart(2, '0')}`), dizi } });

test('diziYazilari: dizisi olmayan yazıda boş', () => {
  assert.deepEqual(diziYazilari(yazi('a'), [yazi('b', { kimlik: 'x', sira: 1 })]), []);
});

test('diziYazilari: aynı dizinin yazıları bölüm sırasıyla, öteki diziler hariç', () => {
  const b1 = yazi('b1', { kimlik: 'is', sira: 1 }, 5);
  const b3 = yazi('b3', { kimlik: 'is', sira: 3 }, 2);
  const b2 = yazi('b2', { kimlik: 'is', sira: 2 }, 9);
  const baska = yazi('z', { kimlik: 'baska', sira: 1 });
  assert.deepEqual(diziYazilari(b2, [b3, baska, b2, b1]).map((p) => p.id), ['b1', 'b2', 'b3']);
});

test('diziYazilari: yazı aday listesinde yoksa (ileri tarihli) yine listede kendi yerinde', () => {
  const b1 = yazi('b1', { kimlik: 'is', sira: 1 });
  const b2 = yazi('b2', { kimlik: 'is', sira: 2 });
  assert.deepEqual(diziYazilari(b2, [b1]).map((p) => p.id), ['b1', 'b2']);
});

test('DIZI_KIMLIK: küçük harf, rakam ve tire', () => {
  assert.equal(DIZI_KIMLIK.test('isin-gelecegi-2027'), true);
  assert.equal(DIZI_KIMLIK.test('İşin geleceği'), false);
  assert.equal(DIZI_KIMLIK.test('-x'), false);
});

test('diziSemasi: zincirin yazdığı blok geçer, toplam isteğe bağlı', () => {
  assert.equal(diziSemasi.safeParse({ kimlik: 'isin-gelecegi', ad: 'İşlerin Geleceği', sira: 2, toplam: 10 }).success, true);
  assert.equal(diziSemasi.safeParse({ kimlik: 'isin-gelecegi', ad: 'İşlerin Geleceği', sira: 2 }).success, true);
});

test('diziSemasi: geçersiz kimlik, kısa ad, sıfır sıra ve sıfır toplam reddedilir', () => {
  const iyi = { kimlik: 'x-1', ad: 'Üçü', sira: 1, toplam: 3 };
  assert.equal(diziSemasi.safeParse(iyi).success, true);
  for (const kotu of [{ kimlik: 'X 1' }, { ad: 'ab' }, { sira: 0 }, { sira: 1.5 }, { toplam: 0 }]) {
    assert.equal(diziSemasi.safeParse({ ...iyi, ...kotu }).success, false);
  }
});
