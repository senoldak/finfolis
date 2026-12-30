import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tabloAyikla, yaz } from './yazar.mjs';
import { birimsizFiyat, birimsizRakam, seridiSuz, tabloKaynaktaMi } from './yayin-kurulu.mjs';

const KAYNAK = 'Enflasyon yüzde 3,7 oldu. Önceki ay yüzde 3,3 idi. Dolar 49,2 liraya çıktı.';
const iyiTablo = { baslik: 'Enflasyon', sutunlar: ['Ay', 'Yıllık'], satirlar: [['Eylül', 'yüzde 3,7'], ['Ağustos', 'yüzde 3,3']] };

test('tabloAyikla: geçerli tablo korunur, bozuk satır sayısı tablo düşürür', () => {
  assert.deepEqual(tabloAyikla(iyiTablo), iyiTablo);
  assert.equal(tabloAyikla({ ...iyiTablo, satirlar: [['Eylül']] }), null); // sütun sayısı tutmuyor
  assert.equal(tabloAyikla({ ...iyiTablo, sutunlar: ['Tek'] }), null); // en az iki sütun
  assert.equal(tabloAyikla(undefined), null);
});

test('yaz: model tablo üretirse taslağa girer', async () => {
  const taslak = await yaz(
    { baslik: 'x', kaynakMetni: KAYNAK },
    { gemini: async () => ({ baslik: 'Enflasyon artı', spot: 'Spot.', govde: 'Gövde.', tablo: iyiTablo }) },
  );
  assert.deepEqual(taslak.tablo, iyiTablo);
});

test('tabloKaynaktaMi: kaynakta olmayan bir sayı tüm tabloyu düşürür', () => {
  assert.equal(tabloKaynaktaMi(iyiTablo, KAYNAK), true);
  const kismi = { ...iyiTablo, satirlar: [['Eylül', 'yüzde 3,7'], ['Kasım', 'yüzde 9,9']] };
  assert.equal(tabloKaynaktaMi(kismi, KAYNAK), false);
});

test('seridiSuz: doğrulanmayan tablo çıkarılır, doğrulananı kalır', () => {
  const aday = { kaynakMetni: KAYNAK };
  assert.equal(seridiSuz({ baslik: 'b', spot: 's', govde: 'g', tablo: iyiTablo }, aday).tablo, iyiTablo);
  const kotu = { ...iyiTablo, satirlar: [['Eylül', 'yüzde 8,1']] };
  assert.equal('tablo' in seridiSuz({ baslik: 'b', spot: 's', govde: 'g', tablo: kotu }, aday), false);
});

import { birimSec, sayiCoz, grafikAyikla } from './yazar.mjs';
import { grafikKaynaktaMi } from './yayin-kurulu.mjs';

const grafik = {
  baslik: 'Enflasyon ülkelere göre',
  simge: 'sepet',
  birimEtiket: 'yüzde',
  satirlar: [
    { etiket: 'Eylül', deger: 'yüzde 3,7' },
    { etiket: 'Ağustos', deger: 'yüzde 3,3' },
  ],
};

test('birimSec: en büyük değer en fazla 20 simgeye sığar', () => {
  assert.equal(birimSec(3.7), 0.2);
  assert.equal(birimSec(49.4), 2.5);
  assert.equal(birimSec(1250), 100);
  assert.ok(3.7 / birimSec(3.7) <= 20);
});

test('sayiCoz: Türkçe sayı biçimleri', () => {
  assert.equal(sayiCoz('yüzde 3,7'), 3.7);
  assert.equal(sayiCoz('1.250 dolar'), 1250);
  assert.equal(sayiCoz('kaynak yok'), null);
});

test('grafikAyikla: geçerli grafik birimle birlikte döner, negatif değer reddedilir', () => {
  const g = grafikAyikla(grafik);
  assert.equal(g.birim, 0.2);
  assert.equal(g.satirlar[0].deger, 3.7);
  assert.equal(grafikAyikla({ ...grafik, satirlar: [{ etiket: 'A', deger: 'yüzde -2' }, { etiket: 'B', deger: 'yüzde 1' }] }), null);
  assert.equal(grafikAyikla({ ...grafik, satirlar: [{ etiket: 'A', deger: 'yüzde 1' }] }), null); // en az iki satır
  assert.equal(grafikAyikla({ ...grafik, simge: 'bilinmeyen' }), null);
});

test('grafikKaynaktaMi ve seridiSuz: kaynaksız grafik düşer', () => {
  const aday = { kaynakMetni: KAYNAK };
  const iyi = grafikAyikla(grafik);
  assert.equal(grafikKaynaktaMi(iyi, KAYNAK), true);
  assert.equal(seridiSuz({ baslik: 'b', spot: 's', govde: 'g', grafik: iyi }, aday).grafik, iyi);
  const kotu = grafikAyikla({ ...grafik, satirlar: [{ etiket: 'A', deger: 'yüzde 9,9' }, { etiket: 'B', deger: 'yüzde 3,3' }] });
  assert.equal('grafik' in seridiSuz({ baslik: 'b', spot: 's', govde: 'g', grafik: kotu }, aday), false);
});

test('birimsizRakam: şeritte para birimi yazmayan fiyat düşer', () => {
  const altin = { etiket: 'Altın', deger: '121.808,00' };
  assert.equal(birimsizRakam(altin), true);
  assert.equal(birimsizRakam({ etiket: 'Altın', deger: '3.601 dolar' }), false);
  assert.equal(birimsizRakam({ etiket: 'Brent (dolar)', deger: '88,43' }), false);
  for (const [etiket, deger] of [['Nifty', '25.800,60'], ['Toplam Bitcoin', '853.500'], ['Risk altındaki istihdam', '11.000'], ['Petrol talebi zirve tahmini', '2030'], ['Yeni fiyat hedefi', '28.000']])
    assert.equal(birimsizRakam({ etiket, deger }), false, etiket);
  assert.equal('rakamlar' in seridiSuz({ baslik: 'b', spot: 's', govde: 'g', rakamlar: [altin] }, { kaynakMetni: 'Altın 121.808,00' }), false);
});

test('birimsizFiyat: para birimi hiçbir yerde yazmayan fiyat tablosu düşer', () => {
  const t = (sutunlar, satirlar, baslik = 'Piyasa verileri') => ({ baslik, sutunlar, satirlar });
  const altin = t(['Varlık', 'Değer', 'Değişim'], [['Altın', '121.808,00', '-5.644,00'], ['Nifty', '25.800,60', '+286,30']]);
  assert.equal(birimsizFiyat(altin), true);
  assert.equal('tablo' in seridiSuz({ baslik: 'b', spot: 's', govde: 'g', tablo: altin }, { kaynakMetni: '121,808.00 -5,644.00 25,800.60 +286.30' }), false);
  // Birim başlıkta, sütunda, hücrede ya da ayrı sütunda olabilir; yalnız değişim veren tablo ve endeks fiyat değildir.
  assert.equal(birimsizFiyat(t(['Varlık', 'Değer'], [['Altın', '3.601']], 'Ons altın (dolar)')), false);
  assert.equal(birimsizFiyat(t(['Petrol Türü', 'Fiyat (Dolar)', 'Değişim (Yüzde)'], [['Brent', '88,43', '-1,05']])), false);
  assert.equal(birimsizFiyat(t(['Varlık', 'Fiyat'], [['Bitcoin', '62.802 $']])), false);
  assert.equal(birimsizFiyat(t(['Gösterge', 'Değer', 'Birim'], [['Brent Petrol Fiyatı', '90,60', 'Dolar']])), false);
  assert.equal(birimsizFiyat(t(['Metal', 'Değişim (yüzde)'], [['Spot Altın', '-1,1']])), false);
  assert.equal(birimsizFiyat(t(['Gösterge', 'Değer'], [['Bitcoin varlığı (adet)', '94,68']])), false);
  assert.equal(birimsizFiyat(t(['Endeks', 'Değer'], [['S&P 500', '7.313,68']])), false);
});
