// Merkez bankası metin tonu puanlayıcıların ortak döngüsü (ppk-ton.mjs, fomc-ton.mjs). Metin dosyasındaki belgelerden
// henüz puanlanmamış olanları Gemini'ye okutur, sonucu ton dosyasına ekler. Puanlanmış metin bir daha okunmaz (istem
// sürümü değişmedikçe). Gemini kotasını korumak için bir turda en çok --en-cok (varsayılan 4) metin, en yeniden eskiye;
// her metin OKUMA_SAYISI kez okunur.
import { readFile, writeFile } from 'node:fs/promises';
import { gemini } from '../haberler/lib.mjs';
import { SEMA, yanitDogrula, belgeListesi, yarimPuan } from '../../src/lib/ppk-ton.mjs';

// Her belge üç kez okunur, iki puanın her biri ayrı ayrı ortancayla yazılır. Flash, aynı metnin ileri yön puanını
// okumadan okumaya 0,5 ile 1,5 arasında oynatıyordu (7 Aralık 2026 pilotu: 20 PPK kararının 6'sında; duruş sabit).
// Gerekçe ve alıntılar, puanları ortancaya en yakın okumadan alınır (eşitlikte ilk okuma). İstem sürümü değişmedi:
// eski okumalar yeniden puanlanmaz, ortanca yalnız yeni metinlere uygulanır.
export const OKUMA_SAYISI = 3;

const ortanca = (dizi) => {
  const s = [...dizi].sort((a, b) => a - b);
  const o = s.length >> 1;
  return s.length % 2 ? s[o] : yarimPuan((s[o - 1] + s[o]) / 2);
};

// okumalar: yanitDogrula sonuçları (geçersizler çıkarılmış). Çoğunluk "politika içeriği yok" diyorsa o okuma döner.
export function ortancaOkuma(okumalar) {
  if (!okumalar.length) return null;
  const yok = okumalar.filter((o) => o.politikaYok);
  const puanli = okumalar.filter((o) => !o.politikaYok);
  if (yok.length > puanli.length) return yok[0];
  const ileriYon = ortanca(puanli.map((o) => o.ileriYon));
  const durus = ortanca(puanli.map((o) => o.durus));
  const uzaklik = (o) => Math.abs(o.ileriYon - ileriYon) + Math.abs(o.durus - durus);
  const yakin = puanli.reduce((en, o) => (uzaklik(o) < uzaklik(en) ? o : en));
  return { ...yakin, ileriYon, durus };
}

const oku = async (yol, yedek) => {
  try {
    return JSON.parse(await readFile(yol, 'utf8'));
  } catch {
    return yedek;
  }
};

// ayar: { ad, metinDosyasi, tonDosyasi, turler, sistem, istemKur, istemSurumu, amac, metin? }
// metin(belge): modele verilen ve alıntıların arandığı metin; yoksa belgenin bütün paragrafları.
// kall, log: testler için.
export async function tonCalistir(ayar, argv = process.argv, { kall = gemini, log = console.log } = {}) {
  const yaz = argv.includes('--yaz');
  const i = argv.indexOf('--en-cok');
  const enCok = i > 0 ? Number(argv[i + 1]) : 4;
  if (!process.env.GEMINI_API_KEY) {
    console.log('GEMINI_API_KEY yok; puanlama atlandı.');
    return;
  }
  const metinler = belgeListesi(await oku(ayar.metinDosyasi, null));
  if (!metinler.belgeler.length) {
    console.log(`${ayar.ad}: metin dosyası yok ya da boş; puanlama atlandı.`);
    return;
  }
  const ton = await oku(ayar.tonDosyasi, { istemSurumu: ayar.istemSurumu, puanlar: {} });
  const bekleyen = metinler.belgeler
    .filter((b) => ayar.turler.includes(b.tur) && ton.puanlar[b.id]?.istemSurumu !== ayar.istemSurumu)
    .sort((a, b) => b.tarih.localeCompare(a.tarih))
    .slice(0, enCok);
  log(`${ayar.ad}: bekleyen ${bekleyen.length} metin (bu tur en çok ${enCok}).`);
  let yeni = 0;
  for (const asil of bekleyen) {
    const b = ayar.metin ? { ...asil, paragraflar: ayar.metin(asil) } : asil;
    const okumalar = [];
    for (let n = 0; n < OKUMA_SAYISI; n++) {
      let okuma = null;
      // Alıntısı metinde birebir bulunmayan yanıt reddedilir; bir kez daha denenir.
      for (let deneme = 0; deneme < 2 && !okuma; deneme++) {
        const yanit = await kall({ sistem: ayar.sistem, istem: ayar.istemKur(b), sema: SEMA, dusunme: 'low', _amac: ayar.amac });
        okuma = yanitDogrula(yanit, b);
      }
      if (okuma) okumalar.push(okuma);
    }
    const sonuc = ortancaOkuma(okumalar);
    if (!sonuc) {
      log(`  ${b.id}: geçerli okuma yok, sonraki tura kaldı.`);
      continue;
    }
    ton.puanlar[b.id] = { ...sonuc, okumaSayisi: okumalar.length, istemSurumu: ayar.istemSurumu, okundu: new Date().toISOString() };
    yeni++;
    log(`  ${b.id} (${b.tarih}): ileri yön ${sonuc.ileriYon}, duruş ${sonuc.durus} (${okumalar.length} okumanın ortancası)`);
  }
  if (!yeni) return;
  ton.istemSurumu = ayar.istemSurumu;
  ton.guncelleme = new Date().toISOString();
  if (yaz) {
    await writeFile(ayar.tonDosyasi, JSON.stringify(ton, null, 2) + '\n', 'utf8');
    log(`${yeni} yeni okuma yazıldı: ${ayar.tonDosyasi}`);
  } else log('Kaydetmek için --yaz.');
}
