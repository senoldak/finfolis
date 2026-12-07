import test from 'node:test';
import assert from 'node:assert/strict';
import {
  yapayZekaNotu,
  sahipYazisiMi,
  zincirYazisiMi,
  BOT_NOTU,
  SAHIP_NOTU,
  ZINCIR_NOTU,
  NASIL_SATIRLAR,
  YONTEM_SATIRI,
  ILKE_SATIRI,
  DIZI_NOTU,
  imzaSatiri,
} from './yapay-zeka-notu.mjs';

test('bot yazısı bot notunu alır', () => {
  const n = yapayZekaNotu({ uretim: 'bot' }, 'Faiz kararı', 'https://finfolis.com/haber/x/');
  assert.equal(n.metin, BOT_NOTU);
  assert.equal(n.metin, 'Bu haber yapay zekâ ile otomatik yazıldı ve otomatik denetimden geçti.');
  assert.equal(n.baglantiMetni, 'Hata bildir →');
});

test('yazarsız yazı ve bülten bot sayılır', () => {
  assert.equal(sahipYazisiMi({}), false);
  assert.equal(sahipYazisiMi({ uretim: 'bot', tur: 'bulten' }), false);
});

test('Şenol Dak yazısı ve açıklayıcı/referans yazısı sahip notunu alır', () => {
  assert.equal(yapayZekaNotu({ author: 'Şenol Dak', uretim: 'editor' }, 'b', 'https://finfolis.com/haber/x/').metin, SAHIP_NOTU);
  assert.equal(yapayZekaNotu({ yaziTuru: 'aciklayici' }, 'b', 'https://finfolis.com/haber/x/').metin, SAHIP_NOTU);
  assert.equal(yapayZekaNotu({ yaziTuru: 'referans', uretim: 'bot' }, 'b', 'https://finfolis.com/haber/x/').metin, SAHIP_NOTU);
});

test('bağlantı mailto: konu ve gövde kodlanır', () => {
  const n = yapayZekaNotu({}, 'Fed faizi %4,25 & sabit', 'https://finfolis.com/haber/fed/');
  const u = new URL(n.baglanti);
  assert.equal(u.protocol, 'mailto:');
  assert.equal(u.pathname, 'contact@finfolis.com');
  assert.equal(u.searchParams.get('subject'), 'Hata bildirimi: Fed faizi %4,25 & sabit');
  assert.equal(u.searchParams.get('body'), 'https://finfolis.com/haber/fed/');
});

test('metinlerde "sorumlu" geçmez', () => {
  assert.ok(!/sorumlu/i.test(BOT_NOTU + SAHIP_NOTU));
});

test('yazı işleri zinciri (uretim yazi-isleri): sahibin olmayan yazı zincir notu alır; bağlantı aynı', () => {
  const metin =
    'Bu yazı yapay zekâ araçlarıyla yazıldı. Rakamlar ve alıntılar resmî kaynaklarla karşılaştırıldı; yazı yayından önce editör tarafından okunup onaylandı.';
  assert.equal(ZINCIR_NOTU, metin);
  const n = yapayZekaNotu({ uretim: 'yazi-isleri' }, 'Faiz kararı', 'https://finfolis.com/haber/x/');
  assert.equal(n.metin, metin);
  assert.equal(n.satirlar, null);
  assert.equal(n.baglantiMetni, 'Hata bildir →');
  assert.equal(n.baglanti, yapayZekaNotu({}, 'Faiz kararı', 'https://finfolis.com/haber/x/').baglanti);
  assert.equal(zincirYazisiMi({ uretim: 'yazi-isleri' }), true);
  assert.equal(zincirYazisiMi({ uretim: 'yazi-isleri', yaziTuru: 'aciklayici' }), false);
  assert.ok(!/sorumlu/i.test(ZINCIR_NOTU));
});

test('sahibin yazısı (açıklayıcı/referans, zincirden gelse de): "Bu yazı nasıl hazırlandı" satırları, çeviri yok', () => {
  for (const veri of [{ uretim: 'yazi-isleri', yaziTuru: 'aciklayici' }, { uretim: 'yazi-isleri', yaziTuru: 'referans', author: 'Şenol Dak' }]) {
    const n = yapayZekaNotu(veri, 'b', 'https://finfolis.com/haber/x/');
    assert.equal(n.metin, SAHIP_NOTU);
    assert.deepEqual(n.satirlar.map((s) => s.etiket), ['Yazar', 'Dil ve yapay zekâ', 'Rakamlar ve kaynaklar', 'İlkeler']);
  }
  for (const t of [...NASIL_SATIRLAR, YONTEM_SATIRI, ILKE_SATIRI].map((s) => s.metin).concat(SAHIP_NOTU)) {
    assert.doesNotMatch(t, /sorumlu|çevir/i);
  }
  assert.equal(yapayZekaNotu({ uretim: 'bot' }, 'b', 'https://finfolis.com/haber/x/').satirlar, null);
});

test('analiz (yaziTuru analiz, uretim yazi-isleri): sahibin yazısı, yöntem satırı İlkeler satırından önce', () => {
  const n = yapayZekaNotu({ yaziTuru: 'analiz', uretim: 'yazi-isleri', author: 'Şenol Dak' }, 'b', 'https://finfolis.com/haber/x/');
  assert.equal(n.metin, SAHIP_NOTU);
  assert.deepEqual(n.satirlar.map((s) => s.etiket), ['Yazar', 'Dil ve yapay zekâ', 'Rakamlar ve kaynaklar', 'Yöntem', 'İlkeler']);
  assert.equal(zincirYazisiMi({ yaziTuru: 'analiz', uretim: 'yazi-isleri' }), false);
  assert.equal(sahipYazisiMi({ yaziTuru: 'analiz' }), true);
});

const DIZI = { kimlik: 'isin-gelecegi', ad: 'İşlerin Geleceği', sira: 1, toplam: 10 };

test('dizi zinciri (dizi + uretim yazi-isleri): onaylı dizi kartı metni, satır yok; analiz ya da Şenol Dak yazarı olsa da', () => {
  const adres = 'https://finfolis.com/haber/x/';
  for (const veri of [{ uretim: 'yazi-isleri', dizi: DIZI }, { yaziTuru: 'analiz', uretim: 'yazi-isleri', dizi: DIZI }, { author: 'Şenol Dak', uretim: 'yazi-isleri', dizi: DIZI }]) {
    const n = yapayZekaNotu(veri, 'x', adres);
    assert.equal(n.metin, DIZI_NOTU);
    assert.equal(n.satirlar, null);
    assert.equal(zincirYazisiMi(veri), false);
    assert.equal(sahipYazisiMi(veri), false);
    assert.equal(imzaSatiri(veri), 'Editör: Şenol Dak');
  }
  assert.equal(DIZI_NOTU, 'Yazıyı yazı işleri zincirinin yapay zekâ ajanları hazırladı; rakamlar rapordaki sayfalarına karşı denetlendi; Şenol Dak okuyup yayına onayladı.');
});

test('dizi alanı olan ama zincir üretimi olmayan yazı bugünkü kartını korur', () => {
  const adres = 'https://finfolis.com/haber/x/';
  assert.equal(yapayZekaNotu({ yaziTuru: 'analiz', dizi: DIZI }, 'x', adres).metin, SAHIP_NOTU);
  assert.equal(yapayZekaNotu({ author: 'Şenol Dak', uretim: 'editor', dizi: DIZI }, 'x', adres).metin, SAHIP_NOTU);
  assert.equal(yapayZekaNotu({ uretim: 'bot', dizi: DIZI }, 'x', adres).metin, BOT_NOTU);
  assert.equal(yapayZekaNotu({ uretim: 'yazi-isleri' }, 'x', adres).metin, ZINCIR_NOTU);
  assert.equal(imzaSatiri({ yaziTuru: 'analiz', dizi: DIZI }), null);
  assert.equal(imzaSatiri({}), null);
});
