import test from 'node:test';
import assert from 'node:assert/strict';
import { kunyeParcalari, satirParcalari } from './kunye.mjs';
import { HAKKINDA } from './hakkinda.mjs';

test('kunyeParcalari: dört yayın adı bağlanır, gerisi düz metin', () => {
  const p = kunyeParcalari('kifobu, finfolis, JEN DUME ve tidsrøst aracılığıyla');
  assert.deepEqual(p.filter((x) => x.adres).map((x) => x.adres), [
    'https://kifobu.com/',
    'https://finfolis.com/',
    'https://jendume.com/',
    'https://tidsrost.com/',
  ]);
  assert.equal(p.map((x) => x.metin).join(''), 'kifobu, finfolis, JEN DUME ve tidsrøst aracılığıyla');
});

test('kunyeParcalari: jenDume yazımı da bağlanır', () => {
  const p = kunyeParcalari('jenDume ve JEN DUME');
  assert.deepEqual(p.filter((x) => x.adres).map((x) => x.metin), ['jenDume', 'JEN DUME']);
});

test('satirParcalari: parça bağlanır; parça yoksa tek düz metin', () => {
  const p = satirParcalari('Yazı, yayın ilkelerimize göre hazırlandı.', { parca: 'yayın ilkelerimize', adres: '/yayin-ilkeleri/' });
  assert.deepEqual(p, [
    { metin: 'Yazı, ' },
    { metin: 'yayın ilkelerimize', adres: '/yayin-ilkeleri/' },
    { metin: ' göre hazırlandı.' },
  ]);
  assert.deepEqual(satirParcalari('düz', undefined), [{ metin: 'düz' }]);
});

test('Hakkımda metni: ferden.dev bir kez, dört yayın da bağlanır; metin parçalanınca değişmez', () => {
  for (const h of [HAKKINDA]) {
    const paragraflar = h.bolumler.flatMap((b) => b.paragraflar);
    const parcalar = paragraflar.map((p) => kunyeParcalari(p, h.kisisel.adres));
    const adresler = parcalar.flat().flatMap((x) => (x.adres ? [x.adres] : []));
    assert.equal(adresler.filter((a) => a === h.kisisel.adres).length, 1);
    assert.match(h.kisisel.adres, /^https:\/\/ferden\.dev\/(tr|en|nb)\/$/);
    for (const y of ['kifobu', 'finfolis', 'jendume', 'tidsrost']) assert.ok(adresler.includes(`https://${y}.com/`), y);
    assert.deepEqual(parcalar.map((p) => p.map((x) => x.metin).join('')), paragraflar);
  }
});
