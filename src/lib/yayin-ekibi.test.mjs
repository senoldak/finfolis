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

test('dizi zinciri: tür zincir, adımlar korunur, kartın açıklaması DIZI_NOTU; dizi kuralı sahip kartından önce', () => {
  const dizi = { kimlik: 'a', ad: 'Abc', sira: 1 };
  for (const veri of [{ uretim: 'yazi-isleri', dizi }, { yaziTuru: 'analiz', uretim: 'yazi-isleri', dizi }]) {
    assert.equal(uretimTuru(veri), 'zincir');
    assert.equal(adimlar(veri).length, adimlar({ uretim: 'yazi-isleri' }).length);
    assert.equal(kartMetinleri(veri).aciklama, DIZI_NOTU);
  }
  assert.equal(uretimTuru({ yaziTuru: 'analiz', dizi }), 'sahip');
  assert.equal(uretimTuru({ uretim: 'bot', dizi }), 'bot');
  assert.notEqual(kartMetinleri({ uretim: 'yazi-isleri' }).aciklama, DIZI_NOTU);
});
