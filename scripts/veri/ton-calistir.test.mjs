import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ortancaOkuma, tonCalistir, OKUMA_SAYISI } from './ton-calistir.mjs';

const ok = (ileriYon, durus, gerekce = `g${ileriYon}`) => ({ ileriYon, durus, gerekce, alintilar: [`a${ileriYon}`] });

test('ortancaOkuma: iki puan ayrı ayrı ortanca; gerekçe ve alıntı ortancaya en yakın okumadan', () => {
  assert.equal(OKUMA_SAYISI, 3);
  const s = ortancaOkuma([ok(1.5, 2), ok(0.5, 2), ok(1.5, 2)]);
  assert.deepEqual(s, ok(1.5, 2));
  const k = ortancaOkuma([ok(0.5, 1), ok(1.5, 2), ok(-0.5, 3)]);
  assert.equal(k.ileriYon, 0.5);
  assert.equal(k.durus, 2);
  assert.equal(k.gerekce, 'g0.5'); // (0.5, 1): uzaklık 1; (1.5, 2): 1; eşitlikte ilk okuma
});

test('ortancaOkuma: iki geçerli okumada ortalama yarım puana yuvarlanır; tek okuma olduğu gibi; hiç yoksa null', () => {
  const s = ortancaOkuma([ok(0.5, 2), ok(1.5, 2)]);
  assert.equal(s.ileriYon, 1);
  assert.equal(s.durus, 2);
  assert.deepEqual(ortancaOkuma([ok(-1.5, 2)]), ok(-1.5, 2));
  assert.equal(ortancaOkuma([]), null);
});

test('ortancaOkuma: okumaların çoğu politika içeriği yok diyorsa sonuç da öyle; azınlıksa puanlılar kullanılır', () => {
  const yok = { politikaYok: true, ileriYon: null, durus: null, gerekce: 'politika yok', alintilar: [] };
  assert.deepEqual(ortancaOkuma([yok, yok, ok(0.5, 2)]), yok);
  assert.deepEqual(ortancaOkuma([yok, ok(0.5, 2), ok(0.5, 2)]), ok(0.5, 2));
});

test('tonCalistir: her belge üç kez okunur, ortanca yazılır; geçersiz yanıt bir kez yeniden denenir', async () => {
  const dizin = await mkdtemp(path.join(tmpdir(), 'ton-'));
  const metinDosyasi = path.join(dizin, 'm.json');
  const tonDosyasi = path.join(dizin, 't.json');
  await writeFile(metinDosyasi, JSON.stringify({ belgeler: [{ id: 'k1', tur: 'karar', tarih: '2026-10-22', baslik: 'B', paragraflar: ['Sıkı duruş sürdürülecek.'] }] }));
  const yanitlar = [
    { ileri_yon: 1.5, durus: 2, gerekce: 'x', alintilar: ['Sıkı duruş sürdürülecek'] },
    { ileri_yon: 1.5, durus: 2, gerekce: 'x', alintilar: ['metinde olmayan alıntı'] }, // geçersiz: yeniden denenir
    { ileri_yon: 0.5, durus: 2, gerekce: 'y', alintilar: ['Sıkı duruş sürdürülecek'] },
    { ileri_yon: 0.5, durus: 2, gerekce: 'z', alintilar: ['Sıkı duruş sürdürülecek'] },
  ];
  let cagri = 0;
  const kall = async () => yanitlar[cagri++];
  const eskiAnahtar = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test';
  try {
    await tonCalistir({ ad: 'T', metinDosyasi, tonDosyasi, turler: ['karar'], sistem: 's', istemKur: () => 'i', istemSurumu: 1, amac: 'a' }, ['node', 'x', '--yaz'], { kall, log: () => {} });
  } finally {
    if (eskiAnahtar === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = eskiAnahtar;
  }
  assert.equal(cagri, 4);
  const p = JSON.parse(await readFile(tonDosyasi, 'utf8')).puanlar.k1;
  assert.equal(p.ileriYon, 0.5);
  assert.equal(p.durus, 2);
  assert.equal(p.gerekce, 'y');
  assert.equal(p.okumaSayisi, 3);
});
