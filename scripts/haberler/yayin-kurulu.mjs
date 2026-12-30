// Yayın kurulu: insan onayı olmadan yayın yapıldığı için son kapı burasıdır.
// Sıra (tidsrost redaktor.mjs'den uyarlandı):
//   1. Kesin (yapay zekâsız) kontrol: her rakam ve alıntı kaynakta mı? (dogrula)
//   2. Kontrol masası (Gemini): olgu, atıf, tavsiye/abartı, neden-sonuç, başlık doğruluğu.
//   3. Sorun varsa yazara düzelttirme (en fazla 2 tur).
//   4. Dil aşaması (dil-redaksiyon.mjs): güvenli yerel düzeltme (dilDuzeltTr), ayrı Gemini redaksiyon çağrısı
//      (tek haberde her zaman), dil kapısı: kalan kesin dil sorunu varsa bir redaksiyon turu, yine varsa haber durur.
//      Redaksiyon sonucu kesin kontrolden, biçim kontrolünden ve %90-115 uzunluk şartından geçmezse bir kez
//      nedenleriyle yeniden denenir, yine geçmezse redaksiyonsuz metin kalır ve log düşer.
//   5. Son kesin kontrol. Kalan her sorun {dur} döndürür; haber yayınlanmaz.
import { gemini as varsayilanGemini } from './lib.mjs';
import { dilRedaksiyonu, dilDuzeltYazi, dilSorunlari } from './dil-redaksiyon.mjs';
import { kesinSorunlar, sorunListesi } from './dil-tr.mjs';
import { dogrula } from './dogrula.mjs';
import { olcekKontrol } from './olcek.mjs';
import { BASLIK_EN_FAZLA, baslikKurallari } from './baslik-kural.mjs';
import { duzelt, uzat, derlemeUzat, KURALLAR } from './yazar.mjs';
import { ilgiliKisim } from './kaynak-kirp.mjs';
import { gizliMedyaAdlari } from './gizli.mjs';
import { kelimeSay, INDEKS_ESIGI } from '../../src/lib/uzunluk.mjs';

// Gövdesi bu kelime sayısının altında kalan haber yayımlanmaz: kısa taslak önce bir kez kaynaktan genişletilir
// (uzat), yine kısaysa durdurulur. Sitede 120 kelimenin altı zaten noindex olur (src/lib/uzunluk.mjs).
export const EN_AZ_KELIME = 200;
// Kendi verimizden grafikli haber (eşik olayı, kur grafiği): grafik içeriğin yarısıdır, alt sınır indeks eşiği.
// 18 Ekim: 8 eşik olayı 94-126 kelimede kalıp durduruldu, kapaksız tek derlemeye gömüldü.
export const VERI_HABERI_EN_AZ = INDEKS_ESIGI;
// Derleme alt sınırı: havuzdaki haberler zaten kaynağı az olduğu için kısa kalanlardır; 8 haberlik derleme
// uzatmadan sonra bile ~170 kelimede kalıyordu (18 Ekim). Haber başına 20 kelime, en az 150, en çok EN_AZ_KELIME.
export const derlemeEnAz = (n) => Math.min(EN_AZ_KELIME, Math.max(150, n * 20));
// Bu sayının altındaki taslak uzatılmaz (Katman 2). 19 Ekim: 88 uzatmanın 74'ü 200'e ulaşamadı; kazanç çoğunlukla
// +0–40 kelime, 150'nin altından başlayıp 200'ü geçen yok denecek kadar az. Başarılı uzatmalar logda "uzatıldı" der.
export const UZATMA_ESIGI = 150;

const KARAR_SEMASI = {
  type: 'object',
  properties: {
    onay: { type: 'boolean' },
    sorunlar: { type: 'array', items: { type: 'string' }, description: 'Somut sorunlar; onaylıysa boş' },
  },
  required: ['onay', 'sorunlar'],
};

const butunMetin = (y) =>
  [y.baslik, y.spot, y.govde, ...(y.rakamlar ?? []).map((r) => `${r.etiket}: ${r.deger}`), y.sirada ? `${y.sirada.tarih}: ${y.sirada.olay}` : '']
    .filter(Boolean)
    .join('\n');

const AY_TR = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const AY_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// "12 Kasım 2026" kaynakta (Türkçe/İngilizce/sayısal biçimde) geçiyor mu? Gün+ay, varsa yıl da aranır.
export function tarihKaynaktaMi(tarih, kaynak) {
  const m = String(tarih).toLocaleLowerCase('tr').match(/(\d{1,2})\s+(\p{L}+)(?:\s+(\d{4}))?/u);
  if (!m) return false;
  const gun = Number(m[1]);
  const ay = AY_TR.indexOf(m[2]);
  if (ay < 0) return false;
  const k = String(kaynak).toLocaleLowerCase('tr');
  if (m[3] && !new RegExp(String.raw`(?<!\d)${m[3]}(?!\d)`).test(k)) return false;
  const g = String(gun).padStart(2, '0').replace(/^0/, '0?');
  const a = String(ay + 1).padStart(2, '0').replace(/^0/, '0?');
  const adlar = `(?:${AY_TR[ay]}|${AY_EN[ay]}|${AY_EN[ay].slice(0, 3)})`;
  const bicimler = [
    String.raw`(?<!\d)${gun}(?:st|nd|rd|th)?\.?\s+${adlar}`,
    String.raw`${adlar}\.?\s+${gun}(?!\d)`,
    String.raw`(?<!\d)${g}[./-]${a}[./-]`,
    String.raw`\d{4}-${a}-${g}(?!\d)`,
  ];
  return bicimler.some((b) => new RegExp(b, 'u').test(k));
}

// Kaynakta doğrulanamayan şerit rakamı ve sırada düşürülür (haber durmaz); en fazla 4 rakam kalır.
// Tablonun hücreleri kaynakta doğrulanmalı; tek bir hücre bile doğrulanmazsa tablo tamamen düşer (kısmi tablo yayımlanmaz).
// Etiket hücreleri (ör. ülke adı) sayı içermediği sürece kontrol edilmez; sayı içeren her hücre kaynakta aranır.
export function tabloKaynaktaMi(tablo, kaynak) {
  if (!tablo?.satirlar?.length) return false;
  return tablo.satirlar.every((satir) => satir.every((hucre) => dogrula(hucre, [kaynak]).tamam));
}

// Fiyat satırı birimsizse okur rakamı yanlış para biriminde okur (22 Kasım 2026: rupi cinsinden altın "121.808,00" diye
// çıktı; bot kaynak sayfasındaki fiyat bandını tabloya çevirmişti). Birim başlıkta, sütun adında ya da satırda aranır.
const VARLIK = '(?:altın|gümüş|platin|pal+adyum|bakır|(?:ham |brent |wti )?(?:ham )?petrol|brent|wti|murban|doğal gaz|bitcoin|ethereum|ether|solana|xrp)';
const FIYAT_SATIRI = new RegExp(`fiyat|(?<!\\p{L})${VARLIK}(?!\\p{L})`, 'u');
// Şeritte tek etiket var: yalnız varlığın adı ya da fiyatı. "Toplam Bitcoin", "Petrol talebi" adet ya da yıldır.
const FIYAT_ETIKETI = new RegExp(`^(?:(?:spot |ons |gram )?${VARLIK}(?: fiyatı)?|(?:son|kapanış|hisse|son işlem) fiyatı?)$`, 'u');
const FIYAT_SUTUNU = /fiyat|değer|kapanış|seviye/;
const ORAN = /değişim|fark|oran|getiri|büyüme|pay\b/;
const BIRIM = /[%$€£₺¥₹]|yüzde|dolar|avro|euro|sterlin|\btl\b|lira|\byen\b|yuan|rupi|ruble|riyal|rial|dirhem|frank|sent|peni|puan|adet|\busd\b|\beur\b/;
const kucukTr = (s) => String(s ?? '').toLocaleLowerCase('tr');
export function birimsizFiyat({ baslik, sutunlar, satirlar }) {
  if (BIRIM.test(kucukTr(baslik))) return false;
  const adlar = sutunlar.map(kucukTr);
  return satirlar.some((satir) => {
    if (!FIYAT_SATIRI.test(kucukTr(satir[0])) || ORAN.test(kucukTr(satir[0])) || satir.some((h) => BIRIM.test(kucukTr(h)))) return false;
    return satir.some((h, i) => i > 0 && FIYAT_SUTUNU.test(adlar[i]) && !ORAN.test(adlar[i]) && !BIRIM.test(adlar[i]) && /^[+−-]?\d[\d.,]*$/.test(String(h).trim()));
  });
}

// Şerit rakamı tek satırlık fiyat tablosu sayılır.
export const birimsizRakam = ({ etiket, deger }) =>
  FIYAT_ETIKETI.test(kucukTr(etiket).replace(/\s*\((?:varil|ons|gram)\)$/, '')) &&
  birimsizFiyat({ baslik: '', sutunlar: ['', 'değer'], satirlar: [[etiket, deger]] });

// Grafiğin her değeri (satır metni) kaynakta geçmeli; etiketler (ör. ülke adı) kontrol edilmez.
export function grafikKaynaktaMi(grafik, kaynak) {
  if (!grafik?.satirlar?.length) return false;
  return grafik.satirlar.every((s) => dogrula(s.metin, [kaynak]).tamam);
}

export function seridiSuz(yazi, aday) {
  const kaynak = aday.kaynakMetni ?? '';
  const { rakamlar, sirada, tablo, grafik, ...kalan } = yazi;
  const iyi = (rakamlar ?? []).filter((r) => r?.deger && !birimsizRakam(r) && dogrula(`${r.etiket}: ${r.deger}`, [kaynak]).tamam).slice(0, 4);
  const sOk = sirada && tarihKaynaktaMi(sirada.tarih, kaynak) && dogrula(sirada.olay, [kaynak]).tamam;
  const tOk = tablo && tabloKaynaktaMi(tablo, kaynak) && !birimsizFiyat(tablo);
  const gOk = !tOk && grafik && grafikKaynaktaMi(grafik, kaynak);
  return {
    ...kalan,
    ...(iyi.length ? { rakamlar: iyi } : {}),
    ...(sOk ? { sirada } : {}),
    ...(tOk ? { tablo } : {}),
    ...(gOk ? { grafik } : {}),
  };
}

// Resmi kurumlar dışında hiçbir yayın kuruluşu (haber sitesi, gazete, kanal, ajans) metinde anılmaz (sahibin kuralı).
// "AA" (kredi notu) ve "AP" (Avrupa Parlamentosu) bilerek yok; yanlış alarm verirdi.
// Genel liste; şifreli kaynak listesindeki adlar çalışma anında eklenir (bkz. gizli.mjs). En uzun ad önce denenir.
const GENEL_MEDYA = [
  'AFP',
  'Anadolu Ajansı',
  'ANKA',
  'Associated Press',
  'Axios',
  "Barron's",
  'BBC',
  'Bloomberg',
  'Bloomberg HT',
  'CNBC',
  'CNN',
  'CNN Türk',
  'Demirören Haber Ajansı',
  'DHA',
  'Dünya Gazetesi',
  'Ekonomim',
  'Financial Times',
  'Fox Business',
  'FT',
  'Guardian',
  'Hürriyet',
  'İHA',
  'İhlas Haber Ajansı',
  'Milliyet',
  'New York Times',
  'NTV',
  'Politico',
  'Reuters',
  'Sabah',
  'The Economist',
  'Wall Street Journal',
  'Washington Post',
  'WSJ',
  'Yahoo Finance',
];
const regexKacis = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MEDYA_ADLARI = [...new Set([...GENEL_MEDYA, ...gizliMedyaAdlari()])]
  .sort((a, b) => b.length - a.length)
  .map(regexKacis)
  .join('|');
const MEDYA = new RegExp(String.raw`(?<![\p{L}\d])(${MEDYA_ADLARI})(?![\p{L}\d])`, 'gu');
export function medyaKontrol(metin) {
  const bulunan = [...new Set(metin.match(MEDYA) ?? [])];
  return bulunan.length ? [`Yayın kuruluşu adı geçiyor: ${bulunan.join(', ')}`] : [];
}

// Kaynak haberin İngilizce başlığı metne aynen geçerse kaynağı ele verir (19 Ekim: "Hormuz Is Turning Shipping’s
// Fuel Bill Into a Supply Crisis başlıklı raporda"). Yakalananlar: "… başlıklı rapor/haber/yazı" kalıbı ve en az altı
// İngilizce kelimelik, başlık fiili ya da bağlacı içeren dizi. "Federal Reserve Bank of New York" gibi kurum adları
// bu bağlaçları taşımadığı için geçer.
const ING_KELIME = String.raw`[A-Za-z][A-Za-z0-9&.-]*(?:['’]s)?`;
const ING_DIZI = new RegExp(String.raw`(?<![\p{L}\d])${ING_KELIME}(?:[ \t]+${ING_KELIME}){5,}(?![\p{L}\d])`, 'gu');
const BASLIK_SOZCUGU = /^(?:is|are|was|were|will|could|would|should|can|how|why|what|into|amid|says|said|its|it's|turning|faces|hits|as|from|after)$/i;
const BASLIKLI = new RegExp(String.raw`(?<![\p{L}\d])${ING_KELIME}(?:[ \t]+${ING_KELIME}){2,}["”’]?[ \t]+(?:başlıklı|adlı)[ \t]+(?:rapor|haber|yazı|makale|analiz|çalışma|köşe)`, 'u');
export function yabanciBaslikKontrol(metin) {
  const diziler = (metin.match(ING_DIZI) ?? []).filter((d) => d.split(/[ \t]+/).some((k) => BASLIK_SOZCUGU.test(k)));
  const bulunan = [...new Set([...diziler, ...(BASLIKLI.test(metin) ? ['… başlıklı …'] : [])])];
  return bulunan.length ? [`Kaynağın yabancı dildeki başlığı aynen geçiyor, Türkçe anlat ve başlığı yazma: ${bulunan.join(' | ')}`] : [];
}

// Yerel (yapay zekâsız) düzeltme: basit sorunlar için Gemini'ye tüm kaynağı yeniden göndermeyelim.
// Yalnızca tırnak dışındaki metne dokunur; rakam ve isimler değişmez, cümle silinmez.
const GORELI = /(?<![\p{L}\d])(?:dün|bugün|yarın)(?![\p{L}\d])[ \t]*,?[ \t]*/giu;
const KESME = "['’]";
const MEDYA_ATIF = [
  // "Reuters'ın haberine göre," "Bloomberg'in aktardığına göre"
  new RegExp(String.raw`(?<![\p{L}\d])(?:${MEDYA_ADLARI})${KESME}(?:n?[ıiuü]n)\s+(?:haberine|aktardığına|aktardığı\s+bilgiye|bildirdiğine|yazdığına)\s+göre[ \t]*,?[ \t]*`, 'gu'),
  // "Reuters'a göre,"
  new RegExp(String.raw`(?<![\p{L}\d])(?:${MEDYA_ADLARI})${KESME}(?:y?[ae])\s+göre[ \t]*,?[ \t]*`, 'gu'),
  // "according to Reuters,"
  new RegExp(String.raw`(?<![\p{L}\d])according\s+to\s+(?:${MEDYA_ADLARI})(?![\p{L}\d])[ \t]*,?[ \t]*`, 'giu'),
];
const TIRNAK = /["“][^"“”\n]*["”]|«[^»\n]*»/g;
const BUYUT = '\u0001'; // silinen ifade cümle başındaysa sonraki harf büyütülür

function parcaDuzelt(t, oncesi) {
  const sil = (m, i, tum) => {
    const once = (oncesi + tum.slice(0, i)).replace(/[ \t]+$/, '');
    return once === '' || /[.!?\n]$/.test(once) ? BUYUT : ' ';
  };
  let s = t;
  for (const r of MEDYA_ATIF) s = s.replace(r, (m, i, tum) => sil(m, i, tum));
  return s.replace(GORELI, (m, i, tum) => sil(m, i, tum));
}

export function yerelDuzeltMetin(metin) {
  if (!metin) return metin;
  const src = String(metin);
  let out = '';
  let son = 0;
  for (const m of src.matchAll(TIRNAK)) {
    out += parcaDuzelt(src.slice(son, m.index), out) + m[0];
    son = m.index + m[0].length;
  }
  out += parcaDuzelt(src.slice(son), out);
  if (out === src) return src;
  return out
    .replace(/\u0001[ \t]*(\p{Ll})/gu, (_, h) => h.toLocaleUpperCase('tr'))
    .replaceAll(BUYUT, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/,([.;:!?])/g, '$1')
    .replace(/^[ \t]+|[ \t]+$/gm, '');
}

// Yalnızca baslik/spot/govde düzeltilir; şerit (rakamlar/sırada) aynen kalır.
export function yerelDuzelt(yazi) {
  const y = { ...yazi };
  for (const k of ['baslik', 'spot', 'govde']) if (typeof y[k] === 'string') y[k] = yerelDuzeltMetin(y[k]);
  return y;
}

// Habere özel yayın adları: derleyici adaylarında bağlantı verilen site genel listede olmayabilir. Gizli kaynakların
// site adı ve alan adının ana parçası (finance.ornek.com -> "ornek") metinde geçemez. Resmi kurum alanları atlanır.
const RESMI_ALAN = /\.(gov|int|mil|edu)$|\.gov\.[a-z]{2}$|(^|\.)(europa\.eu|bis\.org|imf\.org|worldbank\.org|oecd\.org|nber\.org)$/i;
export function adayMedyaKontrol(metin, gizliKaynaklar = []) {
  const adlar = new Set();
  for (const k of gizliKaynaklar) {
    let alan;
    try {
      alan = new URL(k.url).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      continue;
    }
    if (RESMI_ALAN.test(alan)) continue;
    // ornek.co.uk, ornek.com.tr gibi iki parçalı uzantılarda ana parça bir öncekidir.
    const p = alan.split('.');
    const ana = p.length > 2 && p.at(-1).length === 2 && /^(co|com|net|org|ac|gov)$/.test(p.at(-2)) ? p.at(-3) : p.at(-2);
    for (const a of [k.ad, ana]) if (a && a.length >= 4) adlar.add(a);
  }
  const bulunan = [...adlar].filter((a) => new RegExp(String.raw`(?<![\p{L}\d])${regexKacis(a)}(?![\p{L}\d])`, 'iu').test(metin));
  return bulunan.length ? [`Yayın kuruluşu adı geçiyor: ${bulunan.join(', ')}`] : [];
}

// Yayın kuruluşu adı yayımlanan her alanda aranır: sentez bloğu, tablo ve grafik de sayfada görünür.
const yayimlananMetin = (y) =>
  [
    butunMetin(y),
    y.why_matters,
    ...(y.key_points ?? []),
    y.tablo ? [y.tablo.baslik, ...y.tablo.sutunlar, ...y.tablo.satirlar.flat()].join('\n') : '',
    y.grafik ? [y.grafik.baslik, y.grafik.birimEtiket, ...y.grafik.satirlar.map((s) => `${s.etiket}: ${s.metin}`)].join('\n') : '',
  ]
    .filter(Boolean)
    .join('\n');

// ── Türkçe harf ──────────────────────────────────────────────────────────
// 28 Ekim 2026 (kifobu, Deetken Impact): model bütün haberi ç/ğ/ı/ö/ş/ü olmadan yazdı ve hiçbir kontrol yakalamadı.
// Arşivde bu harflerin harflere oranı en düşük %5,8; eşik %1,5. Kısa metne bakılmaz.
const TR_HARF = /[çğıöşüÇĞİÖŞÜ]/g;
export function turkceHarfKontrol(metin = '') {
  const s = String(metin);
  const harf = (s.match(/\p{L}/gu) ?? []).length;
  if (harf < 300) return [];
  const tr = (s.match(TR_HARF) ?? []).length;
  return tr / harf < 0.015
    ? ['Metin Türkçe harfler olmadan yazılmış (ç, ğ, ı, ö, ş, ü neredeyse hiç yok); aynı metni Türkçe harflerle yeniden yaz, içeriği değiştirme']
    : [];
}

// ── Alfabe karışması ─────────────────────────────────────────────────────
// 2 Kasım 2026 yazım taraması: model Türkçe sözcüklere Arap, Kiril, Malayalam ve Tamil harfi karıştırmıştı
// ("milyار", "gerileді", "sistemங்கள்"); Türkçe harf kontrolü bunları yakalamaz. Latin harfli bir sözcükte Latin ve
// Yunan dışında bir alfabeden harf varsa sorun döner. Bütünüyle başka alfabede yazılmış ad ya da alıntıya bakılmaz.
const LATIN = /\p{Script=Latin}/u;
const YABANCI_HARF = /[^\p{Script=Latin}\p{Script=Greek}\p{M}]/u;
export function alfabeKontrol(metin = '') {
  const bulunan = [...new Set((String(metin).match(/[\p{L}\p{M}]+/gu) ?? []).filter((s) => LATIN.test(s) && YABANCI_HARF.test(s)))];
  return bulunan.length
    ? [`Sözcüklere başka alfabeden harf karışmış (${bulunan.slice(0, 5).join(', ')}); bu sözcükleri yalnız Latin harfleriyle doğru yaz`]
    : [];
}

// Standartlar Faz 1: "Neden önemli" ve kısa maddeler de sayfada görünür; rakam/alıntı ve ölçek kontrolüne girer.
const denetlenenMetin = (y) => [butunMetin(y), y.why_matters, ...(y.key_points ?? [])].filter(Boolean).join('\n');

// Başlık (10 Aralık 2026, standartlar/BASLIK-VE-ADRES.md): istemdeki kurallar kodla denetlenir, sorun düzeltme turuna
// gider. Derleme başlığına " · 30 Kasım 2026, kapanış" (~25 karakter) eklenir; toplam 80'i geçmesin.
export const DERLEME_BASLIK_EN_FAZLA = 55;
export function baslikKontrol(baslik = '', { derleme = false } = {}) {
  const b = String(baslik).trim();
  const sorunlar = [];
  if (/^[^:]{1,40}:\s/u.test(b)) sorunlar.push(`Başlık "${b.split(':')[0]}:" gibi iki noktalı bir önekle başlıyor; öneki kaldır, başlığı aranan kelimeyle başlayan düz bir cümle olarak kur`);
  if (/[?!]$/.test(b)) sorunlar.push('Başlık soru ya da ünlemle bitiyor; olguyu düz cümleyle söyle');
  sorunlar.push(...baslikKurallari(b, { dil: 'tr', enFazla: derleme ? DERLEME_BASLIK_EN_FAZLA : BASLIK_EN_FAZLA }));
  return sorunlar;
}

export function kesinKontrol(yazi, aday) {
  const metin = denetlenenMetin(yazi);
  const { eksik } = dogrula(metin, [aday.kaynakMetni ?? '']);
  const olcek = olcekKontrol(metin, aday.kaynakMetni ?? '');
  const tum = yayimlananMetin(yazi);
  const medya = [...new Set([...medyaKontrol(tum), ...adayMedyaKontrol(tum, aday.gizliKaynaklar), ...yabanciBaslikKontrol(tum)])];
  return [...baslikKontrol(yazi.baslik, { derleme: Array.isArray(aday.haberler) }), ...eksik.map((e) => `Kaynakta bulunmayan rakam/alıntı: ${e}`), ...olcek, ...medya, ...turkceHarfKontrol(butunMetin(yazi)), ...alfabeKontrol(tum)];
}

// Kontrol masası: önce kesin kontrol, sonra Gemini. Gemini çalışamazsa onay yok.
// Girdi kaynak en çok 20 bin karakter (~5 bin token; toplam ~8 bin), çıktı birkaç yüz kelime; Gemma yedeğinin
// dakikada 16 bin token sınırına sığar. Dil redaksiyonu ayrı çağrıdır (dil-redaksiyon.mjs).
export async function kontrolMasasi(yazi, aday, { gemini = varsayilanGemini } = {}) {
  const sorunlar = kesinKontrol(yazi, aday);
  const r = await gemini({
    denetim: true,
    sema: KARAR_SEMASI,
    sistem: 'Sen finfolis yayın kurulunun kontrol masasısın. Haberler insan onayı olmadan yayınlanır; son kapı sensin. Katı ol: şüphedeysen onaylama. Yanıtların Türkçe.',
    istem: `Yapay zekânın yazdığı taslağı KAYNAK ile karşılaştır. Aşağıdakilerden biri varsa onay=false ver ve her sorunu kısaca yaz:
1. Bir olgu (rakam, tarih, isim, unvan, kurum, olay) kaynakta yok ya da yanlış aktarılmış; İngilizce rakam Türkçe biçime çevrilirken değeri değişmiş.
2. Kurumun görüşü, beklentisi ya da değerlendirmesi kuruma atfedilmeden olgu gibi sunulmuş; tahmin kesinmiş gibi yazılmış.
3. Yatırım tavsiyesi: al/sat/tut önerisi, hedef fiyat, getiri vaadi, aciliyet ("kaçırmayın"), abartılı ya da korkutucu dil.
4. Kaynağın açıkça söylemediği bir neden-sonuç ilişkisi kurulmuş ya da kaynağın söylediği neden-sonuç kaynağa atfedilmemiş. Zaman sırası tek başına sorun değildir.
5. Başlık ya da spot metnin ve kaynağın desteklediğinden fazlasını söylüyor ya da yanıltıcı.
6. Çeviri hatası anlamı değiştirmiş ("öneri" yerine "karar", "değerlendiriyor" yerine "karar verdi" gibi).
Küçük dil kusurları ret sebebi değildir. Hiçbiri yoksa onay=true ve boş liste ver.

Yazara verilen kurallar:
${KURALLAR}

KAYNAK:
${ilgiliKisim(aday.kaynakMetni, butunMetin(yazi), 20000)}

TASLAK:
Başlık: ${yazi.baslik}
Spot: ${yazi.spot}

${yazi.govde}`,
  });
  // Standartlar: yanıt yok ya da bozuksa onay yok (fail-closed); calismadi işareti haberin kalıcı reddedilmeyip bekletilmesini sağlar.
  if (!r || typeof r !== 'object' || typeof r.onay !== 'boolean') return { onay: false, calismadi: true, sorunlar: [...sorunlar, 'Yapay zekâ kontrolü çalıştırılamadı'] };
  sorunlar.push(...(r.sorunlar ?? []));
  return { onay: Boolean(r.onay) && sorunlar.length === 0, sorunlar };
}

// Döner: {yazi} ya da {dur: sebep}. dur doluysa haber yayınlanmaz.
export async function yayinKurulu(taslak, aday, { gemini = varsayilanGemini, enAzKelime, log = console.log } = {}) {
  const g = { gemini };
  const derleme = Array.isArray(aday.haberler);
  enAzKelime ??= derleme ? derlemeEnAz(aday.haberler.length) : aday.adaylar?.some((a) => a.veriHaberi) ? VERI_HABERI_EN_AZ : EN_AZ_KELIME;
  let yazi = seridiSuz(taslak, aday);
  // Şerit (rakamlar, sırada, tablo, grafik) kaynağa karşı yalnız ilk taslakta denetlenir (seridiSuz). Uzatma ve düzeltme
  // aynı şemayı kullandığı için yeni şerit döndürebilir: yalnız metni alınır, denetlenmiş şerit değişmeden taşınır.
  const serit = {
    ...(yazi.rakamlar ? { rakamlar: yazi.rakamlar } : {}),
    ...(yazi.sirada ? { sirada: yazi.sirada } : {}),
    ...(yazi.tablo ? { tablo: yazi.tablo } : {}),
    ...(yazi.grafik ? { grafik: yazi.grafik } : {}),
  };
  const metniAl = ({ rakamlar, sirada, tablo, grafik, ...metin }) => ({ ...metin, ...serit });
  const kisa = (y) => kelimeSay(y.govde) < enAzKelime;
  let uzatmaOncesi = null; // logda uzatmanın gerçekten çalışıp çalışmadığı görünsün
  const kisaDur = () => ({
    dur: `Metin kısa: ${kelimeSay(yazi.govde)} kelime${uzatmaOncesi === null ? '' : `, uzatmadan önce ${uzatmaOncesi}`} (en az ${enAzKelime}); kaynak yeterli bilgi içermiyor`,
    kisa: true,
  });
  // Katman 2 (Gemini kota planı): kısa taslak yalnız UZATMA_ESIGI'nin üstündeyse bir kez kaynaktan genişletilir;
  // daha kısası için kaynakta yeterli bilgi olmadığı neredeyse kesindir. Kısa kalan metin denetime girmez:
  // yazısı kullanılmaz, olay havuza gider (bkz. hent-haberler.mjs).
  // Derleme (aday.haberler) eşikten bağımsız uzatılır: birden çok haberin kaynağı vardır, kısalık yazımdan gelir.
  // Veri haberi de öyle: kaynak metni kendi verimizdir, rakamları tükenmeden kısa kalması yazımdandır.
  const veriHaberi = !derleme && aday.adaylar?.some((a) => a.veriHaberi);
  if (kisa(yazi)) {
    if (!derleme && !veriHaberi && kelimeSay(yazi.govde) < UZATMA_ESIGI) return kisaDur();
    uzatmaOncesi = kelimeSay(yazi.govde);
    yazi = metniAl(await (derleme ? derlemeUzat : uzat)(yazi, aday, kelimeSay(yazi.govde), g));
    if (kisa(yazi)) return kisaDur();
  }
  // Kontrol, sorun varsa düzeltme; en fazla 2 düzeltme turu, ardından son bir kontrol.
  let derlemeYenidenUzatildi = false;
  for (let tur = 0; ; tur++) {
    // basit sorunlar (göreli zaman, yayın kuruluşu atfı) önce yerelde düzelir; Gemini'ye yalnızca kalanlar gider
    yazi = yerelDuzelt(yazi);
    const karar = await kontrolMasasi(yazi, aday, g);
    if (karar.onay) break;
    // Denetim çalışmadıysa (boş ya da bozuk yanıt) metin düzeltmeye gönderilmez; haber bu tur yayımlanmaz, sonraki turda yeniden denenir.
    if (karar.calismadi) return { dur: 'Yayın kurulu denetimi çalıştırılamadı; sonraki turda yeniden denenecek', bekle: true };
    if (tur >= 2) return { dur: `Yayın kurulu onaylamadı: ${karar.sorunlar.join('; ')}` };
    yazi = metniAl(await duzelt(yazi, aday, karar.sorunlar, g));
    // Düzeltme sorunlu cümleleri silerek derlemeyi alt sınırın altına indirebiliyor (18 Ekim: 8 haber, 135 kelime);
    // derleme bir kez daha kendi kaynaklarından genişletilir, sonra yine denetime girer.
    if (derleme && kisa(yazi) && !derlemeYenidenUzatildi) {
      derlemeYenidenUzatildi = true;
      uzatmaOncesi = kelimeSay(yazi.govde);
      yazi = metniAl(await derlemeUzat(yazi, aday, uzatmaOncesi, g));
    }
  }

  // Dil aşaması: olgu denetimi bitti; dil ayrı çağrıyla düzeltilir. Olgu korunumu kesin kontrolle sağlanır
  // (rakam, alıntı, ad, yayın kuruluşu), bu yüzden redaksiyon çıktısı ikinci kez kontrol masasına gitmez.
  const dilNotlari = [];
  const not = (m) => {
    dilNotlari.push(m);
    log(`  ! ${m}`);
  };
  const isle = (y) => yerelDuzelt(dilDuzeltYazi(y));
  const dilKontrol = (sonra, once) => [
    ...(bicimKorunur(once, sonra) ? [] : ['biçim bozuldu: paragraf/ara başlık satırları azaldı ya da özel ad büyük harfi değişti']),
    ...(kisa(sonra) && !kisa(once) ? [`gövde en az uzunluğun (${enAzKelime}) altına indi`] : []),
    ...kesinKontrol(sonra, aday),
  ];
  const redakte = async (sorunMetni) => {
    const r = await dilRedaksiyonu(yazi, aday, { gemini, sorunMetni, isle, kontrol: dilKontrol, enAz: enAzKelime });
    if (r.yazi) yazi = metniAl(r.yazi);
    else not(`dil redaksiyonu atıldı: ${r.atildi}`);
  };
  yazi = isle(yazi);
  // Tek haberde redaksiyon her zaman çalışır; derlemede (çok bölümlü, ara başlıklı) yalnız kapı turunda.
  if (!derleme) await redakte(sorunListesi(dilSorunlari(yazi, { derleme })));
  // Dil kapısı: kesin sorun kalırsa yalnız onlarla bir redaksiyon turu; yine kalırsa haber yayımlanmaz.
  let kesin = kesinSorunlar(dilSorunlari(yazi, { derleme }));
  if (kesin.length) {
    await redakte(sorunListesi(kesin));
    kesin = kesinSorunlar(dilSorunlari(yazi, { derleme }));
    if (kesin.length) {
      const dur = `dil: ${kesin.map((k) => `${k.mesaj}${k.ornek ? ` («${k.ornek}»)` : ''}`).join('; ')}`;
      log(`  ! dil kapısı: ${dur}`);
      return { dur };
    }
  }

  const kalan = kesinKontrol(yazi, aday);
  if (kalan.length) return { dur: `Son kontrol: ${kalan.join('; ')}` };
  // kisa: olay ayrı haber olmaz; havuzda eş bekler (derleme), eş yoksa bültende tek satır olur (bkz. hent-haberler.mjs).
  if (kisa(yazi)) return kisaDur();
  return { yazi, ...(uzatmaOncesi === null ? {} : { uzatma: [uzatmaOncesi, kelimeSay(yazi.govde)] }), ...(dilNotlari.length ? { dilNotlari } : {}) };
}

// Şablon yazı (eşik olayı, bkz. kaynaklar/esik-sablon.mjs): Gemini kontrol masası çağrılmaz, çünkü metin yalnızca kendi
// verimizden üretilir. Yine de yerel düzeltme, kesin kontrol (her rakam kaynak metinde, yayın kuruluşu adı yok) ve tam
// uzunluk alt sınırı (EN_AZ_KELIME; veri haberi gevşetmesi uygulanmaz) çalışır. Döner: {yazi} ya da {dur}.
export function sablonKontrol(sablon, aday) {
  const yazi = yerelDuzelt(sablon);
  const kalan = kesinKontrol(yazi, aday);
  if (kalan.length) return { dur: `Şablon yazı kesin kontrolden geçmedi: ${kalan.join('; ')}` };
  if (kelimeSay(yazi.govde) < EN_AZ_KELIME) return { dur: `Şablon yazı kısa: ${kelimeSay(yazi.govde)} kelime (en az ${EN_AZ_KELIME})` };
  return { yazi };
}

// Redaksiyon biçimi bozmamalı: paragraf/başlık satırları korunur ve özel adlar küçültülmez
// (ör. "Trex Bio" → "Trex bio"). Bozulursa redaksiyon atılır, onaylı metin yayınlanır.
export function bicimKorunur(once, sonra) {
  const satir = (t) => (t.match(/\n/g) ?? []).length;
  if (satir(sonra.govde) < Math.min(satir(once.govde), 2)) return false;
  const buyukler = (t) => (t.match(/\p{Lu}[\p{L}\d]*/gu) ?? []).slice(1);
  const kelimeler = once.baslik.split(/\s+/).slice(1).filter((w) => /\p{L}/u.test(w));
  // "Her Kelimesi Büyük" başlık: redaksiyon cümle düzenine indirebilir; yalnızca spot/gövdede de büyük harfle
  // geçen kelimeler (gerçek özel adlar) korunur.
  const herKelimeBuyuk = kelimeler.length >= 3 && kelimeler.filter((w) => /^\p{Lu}/u.test(w)).length / kelimeler.length >= 0.6;
  const metin = `${once.spot ?? ''} ${once.govde ?? ''}`;
  for (const k of buyukler(once.baslik)) {
    if (herKelimeBuyuk && !metin.includes(k)) continue;
    if (!sonra.baslik.includes(k) && sonra.baslik.toLocaleLowerCase('tr').includes(k.toLocaleLowerCase('tr'))) return false;
  }
  return true;
}
