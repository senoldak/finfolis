import test from 'node:test';
import assert from 'node:assert/strict';
import { AJANLAR, adimlar, kartMetinleri, uretimTuru } from './yayin-ekibi.mjs';
import { DIZI_NOTU } from './yapay-zeka-notu.mjs';
import { portre } from './portre.mjs';

test('uretimTuru: sahip, zincir, bot, bülten', () => {
  assert.equal(uretimTuru({ yaziTuru: 'analiz', uretim: 'yazi-isleri' }), 'sahip');
  assert.equal(uretimTuru({ author: 'Şenol Dak' }), 'sahip');
  assert.equal(uretimTuru({ uretim: 'yazi-isleri' }), 'zincir');
  assert.equal(uretimTuru({ uretim: 'bot' }), 'bot');
  assert.equal(uretimTuru({}), 'bot');
  assert.equal(uretimTuru({ tur: 'bulten' }), null);
  assert.equal(uretimTuru({ uretim: 'editor' }), null);
});

test('adimlar: her adımın figürü tanımlı; sahip yazısında yalnız Şenol ve dil editörü', () => {
  for (const v of [{ yaziTuru: 'analiz' }, { uretim: 'yazi-isleri' }, { uretim: 'bot' }]) {
    for (const a of adimlar(v)) assert.ok(AJANLAR[a.id], a.id);
  }
  assert.deepEqual(adimlar({ yaziTuru: 'analiz' }).map((a) => a.id), ['senol', 'sevgi']);
  assert.deepEqual(adimlar({ tur: 'bulten' }), []);
});

test('bot haberi: bulma metni içerik türüne göre; kaynak adı yok', () => {
  assert.match(adimlar({ icerikTuru: 'resmi' })[0].metin, /resmî kurumun/);
  assert.match(adimlar({})[0].metin, /takip ettiğimiz kaynakların/);
});

test('kartMetinleri: bot haberinde YZ ve program adımları sayılır, insan okumadı', () => {
  const m = kartMetinleri({ uretim: 'bot' });
  assert.equal(m.ozet, 'Otomatik yazıldı: üç yapay zekâ adımı, dört program adımı.');
  assert.equal(m.insanOkumadi, true);
  assert.equal(kartMetinleri({ yaziTuru: 'analiz' }).insanOkumadi, false);
});

test('portre: SVG, yapay zekâ yaka kartı yalnız yz=true iken', () => {
  const s = portre(AJANLAR.kemal.u, true);
  assert.ok(s.startsWith('<svg ') && s.endsWith('</svg>'));
  assert.ok(s.includes('#c2502b'));
  assert.ok(!portre(AJANLAR.kemal.u, false).includes('#c2502b'));
});

test('bot haberi: adıyla gösterilen kaynak sayısı bulma adımında yazılır, ad yazılmaz', () => {
  assert.equal(adimlar({}, { medya: 3 })[0].metin, 'Haberi üç yayında buldu.');
  assert.equal(adimlar({}, { medya: 1 })[0].metin, 'Haberi bir yayında buldu.');
  assert.match(adimlar({}, { medya: 0 })[0].metin, /takip ettiğimiz kaynakların/);
});

test('dizi zinciri: tür zincir, kartın açıklaması DIZI_NOTU; dizi kuralı sahip kartından önce', () => {
  const dizi = { kimlik: 'a', ad: 'Abc', sira: 1 };
  for (const veri of [{ uretim: 'yazi-isleri', dizi }, { yaziTuru: 'analiz', uretim: 'yazi-isleri', dizi }]) {
    assert.equal(uretimTuru(veri), 'zincir');
    assert.equal(kartMetinleri(veri).aciklama, DIZI_NOTU);
  }
  assert.equal(uretimTuru({ yaziTuru: 'analiz', dizi }), 'sahip');
  assert.equal(uretimTuru({ uretim: 'bot', dizi }), 'bot');
  assert.notEqual(kartMetinleri({ uretim: 'yazi-isleri' }).aciklama, DIZI_NOTU);
});

test('dizi zinciri: adımlar dizi hattının sırasını izler, konu adımı yok, son adım Şenol Dak onayıyla biter', () => {
  const dizi = { kimlik: 'a', ad: 'Abc', sira: 1 };
  for (const veri of [{ uretim: 'yazi-isleri', dizi }, { yaziTuru: 'analiz', uretim: 'yazi-isleri', dizi }]) {
    const a = adimlar(veri);
    // araştırma, yazım, doğrulama, grafik, redaksiyon, dil, son okuma, kör değerlendirme, son doğrulama, hukuk, müdür.
    assert.deepEqual(a.map((x) => x.id), ['burak', 'ece', 'fikret', 'gul', 'hakan', 'sevgi', 'elif', 'tarik', 'fikret', 'cem', 'ayse']);
    assert.ok(a.every((x) => AJANLAR[x.id]?.tur === 'yz'));
    assert.match(a.at(-1).metin, /Şenol Dak yazıyı okuyup yayına onayladı.$/);
    assert.doesNotMatch(a.map((x) => x.metin).join(' '), /resmî kaynak|resmî veri|konuyu|bakış açısını/i);
  }
});

test('dizi olmayan zincir yazısının adımları değişmez', () => {
  assert.deepEqual(adimlar({ uretim: 'yazi-isleri' }).map((x) => [x.id, x.metin]), [
    ['ayse', 'Konuyu ve bakış açısını seçti.'],
    ['burak', 'Rakamları ve belgeleri resmî kaynaklardan topladı.'],
    ['ece', 'Taslağı yazdı.'],
    ['fikret', 'Rakamları ve alıntıları kaynaklarla karşılaştırdı.'],
    ['hakan', 'Metni sıkılaştırdı.'],
    ['gul', 'Grafikleri hazırladı.'],
    ['sevgi', 'Dili gözden geçirdi.'],
    ['cem', 'Hukuki riski değerlendirdi.'],
    ['mine', 'Yazıyı yayına hazırladı.'],
  ]);
  // Elle yazılmış dizi yazısı (uretim yazi-isleri değil) sahip kartında kalır.
  assert.deepEqual(adimlar({ yaziTuru: 'analiz', dizi: { kimlik: 'a', ad: 'Abc', sira: 1 } }).map((x) => x.id), ['senol', 'sevgi']);
});
