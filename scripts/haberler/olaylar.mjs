// Olay gruplama: aynı olayı anlatan adayları tek olaya birleştirir, 7 günlük olay hafızasıyla eşler.
// Her adaya haber değeri puanı (1–100) verilir; olayın önemi kaynağın önemiyle puanın büyüğüdür.
// Böylece genel RSS adayları (kaynak önemi 40/100) da büyük bir gelişmeyse kısa habere terfi edebilir.
// Aralık 2026: puan Gemini Decisions API'den (karar.mjs) gelir; gruplama ve hafıza eşleştirmesi Flash-Lite'ta kalır.
// Decisions kapalıysa ya da bir parçası başarısızsa gruplama çağrısı bugünkü gibi puan da ister (yedek yol).
import { createHash } from 'node:crypto';
import { gemini as varsayilanGemini } from './lib.mjs';
import { puanla, kararAcik, soruMetni } from './karar.mjs';
import { benzerlik, bilesenler, olcumSatiri } from './gomme.mjs';
import { RESMI_BESLEMELER } from './kaynaklar/resmi-beslemeler.mjs';

// Bir hafta: yayımlanmış her haber ve bülten maddesi bu süre boyunca yeniden yazılmaz (geç düşen kopyalar dahil).
export const HAFIZA_SAAT = 7 * 24;

const SEMA = {
  type: 'object',
  properties: {
    gruplar: { type: 'array', items: { type: 'array', items: { type: 'integer' } } },
    eslesen: {
      type: 'array',
      items: {
        type: 'object',
        properties: { aday: { type: 'integer' }, hafiza: { type: 'string' } },
        required: ['aday', 'hafiza'],
      },
    },
    puanlar: {
      type: 'array',
      items: {
        type: 'object',
        properties: { aday: { type: 'integer' }, onem: { type: 'integer' } },
        required: ['aday', 'onem'],
      },
    },
  },
  required: ['gruplar'],
};
// Decisions puanı alınınca gruplama şeması puansız (daha kısa çıkış).
const { puanlar: _puanlar, ...GRUPLAMA_ALANLARI } = SEMA.properties;
const SEMA_GRUPLAMA = { ...SEMA, properties: GRUPLAMA_ALANLARI };

// SISTEM = gruplama kuralları + puan paragrafı (yedek yol, bugünkü istemle birebir); SISTEM_GRUPLAMA puan paragrafsız.
const SISTEM_GRUPLAMA = `Sen bir haber editörüsün. Aynı olayı anlatan haber adaylarını gruplar, ayrıca daha önce işlenmiş olaylarla eşleştirirsin.
Kural: aynı kurumun yeni bir belgesi ya da yeni bir rakamı (karar -> tutanak, veri -> revizyon) YENİ olaydır; aynı konuyla ilgili olsa bile eski olayla eşleştirme ve aynı gruba koyma.
Yalnızca aynı gelişmeyi anlatan adayları grupla. Benzer konu aynı olay değildir: farklı ülkede, farklı şirkette ya da farklı kurumda yaşanan gelişmeler (ör. ABD'de tatil harcamaları ile İngiltere'de enerji faturaları) ayrı olaylardır.`;
const SISTEM = `${SISTEM_GRUPLAMA}
Her adaya finfolis'in (Türk okura dünya piyasalarını anlatan finans sitesi) okuru için 1–100 arası haber değeri puanı ver (onem).
Ölçüt piyasa ve ekonomi etkisidir: piyasalarla, şirket finansıyla, makro ekonomiyle ya da yatırımcıyla ilgisi zayıf haberler (tüketici ürünü tanıtımı, otomobil modeli, kültür, banknot tasarımı, tatbikat, genel siyaset) en fazla 20 alır.
90–100 = piyasayı oynatan büyük gelişme (faiz kararı, enflasyon/istihdam verisi, büyük kriz);
70–89 = önemli gelişme (büyük şirket bilançosu, milyar dolarlık birleşme/satın alma, büyük halka arz, önemli makro veri ya da düzenleme; bireysel yatırımcıyı ve hanehalkını doğrudan etkileyen mevduat, kredi, vergi veya SPK kararı; dikkat çeken emtia, enerji, kur veya tüketici/iş gücü hareketi);
50–69 = kendi başına kısa haber olmaya değer, rakamlı somut gelişme (şirket haberi, sektör verisi, emtia/kur hareketi, merkez bankası açıklaması);
30–49 = rutin ya da küçük gelişme (bültende bir satır yeter);
1–29 = haber değeri yok (yorum, tanıtım, liste, etkinlik).
Aralığın içinde ince ayar yap. 70 ve üstü ayrı haber olarak yayımlanır, altı yalnız bültende satır olur: emin değilsen 70 verme.`;

// Decisions API ile puanlama (Gemini 'score' sorusu): model sayı üretmez, düzeylere olasılık verir; puan = round(Σ p × temsil).
// Etiketler SISTEM'deki bant tanımlarının kısa hâli. 50–69 bandı terfi eşiğinde (TERFI_ESIGI = 60) ikiye bölündü.
export const BANTLAR = [
  { etiket: 'Haber değeri yok', temsil: 15 },
  { etiket: 'Rutin ya da küçük gelişme', temsil: 40 },
  { etiket: 'Kısa haber için sınırda somut gelişme', temsil: 55 },
  { etiket: 'Kısa haber olmaya değer somut gelişme', temsil: 65 },
  { etiket: 'Önemli gelişme', temsil: 80 },
  { etiket: 'Piyasayı oynatan büyük gelişme', temsil: 95 },
];

// SISTEM'in puan paragrafından yalnız sayı biçimi cümleleri atıldı (1–100 puan, ince ayar, "70 ve üstü ayrı haber… emin
// değilsen 70 verme"); ölçüt, "ilgisi zayıf olan en fazla en düşük düzey" kuralı ve bant tanımları aynı.
export const PUAN_YONERGESI = `Sen bir haber editörüsün. Sana tek bir haber adayı sorulacak; finfolis'in (Türk okura dünya piyasalarını anlatan finans sitesi) okuru için haber değerini aşağıdaki düzeylerle değerlendir.
Ölçüt piyasa ve ekonomi etkisidir: piyasalarla, şirket finansıyla, makro ekonomiyle ya da yatırımcıyla ilgisi zayıf haberler (tüketici ürünü tanıtımı, otomobil modeli, kültür, banknot tasarımı, tatbikat, genel siyaset) en fazla en düşük düzeyi alır.
Düzeyler:
Piyasayı oynatan büyük gelişme = faiz kararı, enflasyon/istihdam verisi, büyük kriz.
Önemli gelişme = büyük şirket bilançosu, milyar dolarlık birleşme/satın alma, büyük halka arz, önemli makro veri ya da düzenleme; bireysel yatırımcıyı ve hanehalkını doğrudan etkileyen mevduat, kredi, vergi veya SPK kararı; dikkat çeken emtia, enerji, kur veya tüketici/iş gücü hareketi.
Kısa haber olmaya değer somut gelişme = kendi başına kısa haber olmaya değer, rakamlı somut gelişme (şirket haberi, sektör verisi, emtia/kur hareketi, merkez bankası açıklaması).
Kısa haber için sınırda somut gelişme = rakamlı somut gelişme, ama kendi başına kısa haber olmak için sınırda.
Rutin ya da küçük gelişme = rutin ya da küçük gelişme (bültende bir satır yeter).
Haber değeri yok = yorum, tanıtım, liste, etkinlik.
Emin değilsen daha düşük düzeyi seç.`;
export const PUAN_SORUSU = (metin) => `Haber: ${soruMetni(metin)}\nBu haberin finfolis okuru için haber değeri hangi düzeyde?`;

// Katman 2 (Gemini kota planı): gruplama istemi eskiden bütün 7 günlük hafızayı taşıyordu (~1.000 kayıt, ~50 bin
// token). Artık yalnız adaylarla en az iki ayırt edici kelime paylaşan kayıtlar gider; 7 günlük koruma sürer.
export const HAFIZA_AZAMI = 150;
const HAFIZA_OZET = 140;
const ADAY_OZET = 200;
const SIRADAN = new Set(
  ('that this with from have will said says after over more than into about their they been were what when which would could ' +
    'also year years percent million billion week weeks month months today news live update updates report reports shares ' +
    'stock stocks market markets amid first last new latest says day days rise rises rose fall falls fell company companies ' +
    'yüzde milyon milyar olarak daha için gibi sonra ancak kadar göre ilgili yeni')
    .split(' '),
);

const kelimeler = (metin) =>
  new Set(
    (String(metin ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
      (k) => !SIRADAN.has(k) && (k.length >= 4 || (/\d/.test(k) && k.length >= 2)),
    ),
  );

// Adaylarla en az iki ortak kelimesi olan hafıza kayıtları; en çok ortak kelimesi olan önce, eşitse yeni önce.
export function ilgiliHafiza(adaylar, hafiza, azami = HAFIZA_AZAMI) {
  const havuz = new Set();
  for (const a of adaylar) for (const k of kelimeler(`${a.baslik} ${String(a.ozet ?? a.kaynakMetni ?? '').slice(0, ADAY_OZET)}`)) havuz.add(k);
  return hafiza
    .map((h) => ({ h, puan: [...kelimeler(h.ozet)].filter((k) => havuz.has(k)).length }))
    .filter((x) => x.puan >= 2)
    .sort((x, y) => y.puan - x.puan || new Date(y.h.zaman) - new Date(x.h.zaman))
    .slice(0, azami)
    .map((x) => x.h);
}

// Resmi kaynak kimlik önekleri: merkez bankası/SEC/EUR-Lex modülleri ve resmi RSS beslemelerinin adları.
const kacir = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RESMI_ONEK = new RegExp(
  `^(${['fed', 'ecb', 'boj', 'tcmb', 'sec', 'eurlex', ...RESMI_BESLEMELER.map((b) => kacir(b.ad))].join('|')}):`,
  'i',
);

export const resmiMi = (a) => RESMI_ONEK.test(String(a.id ?? ''));
const acikTamMetinMi = (a) =>
  !a.ucretli && String(a.kaynakMetni ?? '').length > `${a.baslik}\n${a.ozet ?? ''}`.length;

export function olayYap(adaylar) {
  const ilk = adaylar[0];
  const kaynaklar = [];
  for (const a of adaylar) {
    for (const k of a.kaynaklar ?? []) if (!kaynaklar.some((x) => x.url === k.url)) kaynaklar.push(k);
  }
  const gizliKaynaklar = [];
  for (const a of adaylar) {
    for (const k of a.gizliKaynaklar ?? []) if (!gizliKaynaklar.some((x) => x.url === k.url)) gizliKaynaklar.push(k);
  }
  const enOnemli = adaylar.reduce((m, a) => ((a.onem ?? 0) > (m.onem ?? 0) ? a : m), ilk);
  // onemKaynak: olayın onem'ini veren üyenin puan kaynağı ('karar' | 'flash'); taban/ipucu onem'inde alan yok.
  // Terfi eşiği buna göre seçilir (uyarlayici.mjs terfiMi).
  const kaynakli = enOnemli.onemKaynak ? { onemKaynak: enOnemli.onemKaynak } : {};
  return {
    id: ilk.id,
    baslik: ilk.baslik,
    bolge: enOnemli.bolge ?? ilk.bolge,
    onem: Math.max(...adaylar.map((a) => a.onem ?? 0)),
    kategori: ilk.kategori,
    tarih: adaylar.map((a) => a.tarih).filter(Boolean).sort((x, y) => new Date(y) - new Date(x))[0] ?? ilk.tarih,
    adaylar,
    kaynakMetni: adaylar.map((a) => a.kaynakMetni).filter(Boolean).join('\n\n---\n\n'),
    kaynaklar,
    gizliKaynaklar,
    ucretliTek: adaylar.every((a) => a.ucretli),
    icerikli: adaylar.some((a) => resmiMi(a) || acikTamMetinMi(a)),
    ...kaynakli,
  };
}

// Katman 2.3 (Gemini kota planı): gruplama ve puan kararı aday kimliğiyle saklanır. Görülmedi kalan adaylar (bütçe
// bitti, tavan doldu, yazım denemesi) sonraki turda yeniden gelir; hepsi önbellekteyse gruplama çağrısı yapılmaz.
// Karışık durumda (yeni aday var) çağrı tüm adaylarla yapılır: yeni aday önbellekteki bir adayla aynı olayı
// anlatabilir, gruplama bunu görmeli. Önbellek kaydı: {puan, grup (grubun ilk adayının kimliği), zaman}.
// Anahtar sürümü: istem + şema özeti ve çağıranın eki (eşik gibi); biri değişince önbellek boşalır.
export const ONBELLEK_GUN = 3;
export const gruplamaSurumu = (ek = '') =>
  createHash('sha1').update(`${SISTEM}
${JSON.stringify(SEMA)}
${PUAN_YONERGESI}
${JSON.stringify(BANTLAR)}
${ek}`).digest('hex').slice(0, 10);

function onbellekHazirla(onbellek, surum, simdi) {
  if (onbellek.surum !== surum || typeof onbellek.kayitlar !== 'object' || !onbellek.kayitlar) {
    onbellek.surum = surum;
    onbellek.kayitlar = {};
  }
  const sinir = simdi.getTime() - ONBELLEK_GUN * 864e5;
  for (const [id, k] of Object.entries(onbellek.kayitlar)) if (!(Date.parse(k?.zaman) >= sinir)) delete onbellek.kayitlar[id];
  return onbellek.kayitlar;
}

// Gruplama çağrısı (istem + bir kez yeniden deneme). Döner: Gemini yanıtı ya da null.
// puanIste: false ise (puanlar Decisions'tan) istem ve şemada puan yok.
async function gruplamaSor(adaylar, ilgili, gemini, { puanIste = true } = {}) {
  const istem = `ADAYLAR:
${adaylar.map((a, i) => `${i}. ${a.baslik} — ${String(a.ozet ?? a.kaynakMetni ?? '').slice(0, ADAY_OZET)}`).join('\n')}

HAFIZA (son 7 günde işlenen, adaylara benzeyen olaylar):
${ilgili.length ? ilgili.map((h) => `[${h.id}] ${String(h.ozet ?? '').slice(0, HAFIZA_OZET)}`).join('\n') : '(yok)'}

Çıktı: gruplar = aynı olayı anlatan aday numaraları (her aday en çok bir grupta); eslesen = hafızadaki bir olayla aynı olan adaylar ({aday, hafiza: hafıza id'si})${puanIste ? '; puanlar = her aday için {aday, onem}' : ''}.`;
  // Gruplama başarısızsa bütün tur boşa gider; bir kez daha denenir.
  let r = null;
  for (let deneme = 1; deneme <= 2 && !r; deneme++) {
    try {
      r = await gemini({ sistem: puanIste ? SISTEM : SISTEM_GRUPLAMA, istem, sema: puanIste ? SEMA : SEMA_GRUPLAMA, dusunme: 'minimal' });
      if (!r) console.warn(`[olaylar] gruplama: Gemini boş yanıt verdi (${deneme}. deneme)`);
    } catch (e) {
      if (e.konfig) throw e; // anahtar/model hatası: yapılandırma alarmı çağıranda verilir
      console.warn(`[olaylar] gruplama: Gemini hatası (${deneme}. deneme): ${e.message}`);
      r = null;
    }
  }
  return r;
}

// Gemini Faz 2 (27 Ekim 2026): gömme ön elemesi. Gömme "aynı olay" demez; yalnız büyük aday listesini anlamca bağlı
// bileşenlere göre küçük paketlere böler (bir bileşen bölünmez) ve hafızaya anlamca yakın kayıtları ekler. Sözcükle
// eşleşen hafıza kayıtları (ilgiliHafiza) aynen kalır: kaçırma riski artmasın.
export const PAKET_AZAMI = 40;
const gommeMetni = (a) => `${a.baslik}\n${String(a.ozet ?? a.kaynakMetni ?? '').slice(0, 300)}`;

async function gommeHazirla(adaylar, hafiza, gomme) {
  const metinler = [...adaylar.map(gommeMetni), ...hafiza.map((h) => String(h.ozet ?? ''))];
  let v = null;
  try {
    v = await gomme.vektorle(metinler, { onbellek: gomme.onbellek, amac: 'olaylar/gomme' });
  } catch {
    v = null;
  }
  return v ? { a: v.slice(0, adaylar.length), h: v.slice(adaylar.length) } : null;
}

// Paketin hafızası: önce bugünkü sözcük eşleşmeleri (sırası korunur), sonra bir adaya ≥ alt benzeyen kayıtlar.
export function hafizaBirlesimi(paket, adaylar, hafiza, v, alt, azami = HAFIZA_AZAMI) {
  const kelime = ilgiliHafiza(paket.map((i) => adaylar[i]), hafiza, azami);
  const var_ = new Set(kelime.map((h) => h.id));
  const anlam = [];
  hafiza.forEach((h, j) => {
    if (var_.has(h.id) || !v.h[j]) return;
    const enYakin = Math.max(...paket.map((i) => (v.a[i] ? benzerlik(v.a[i], v.h[j]) : -1)));
    if (enYakin >= alt) anlam.push({ h, enYakin });
  });
  anlam.sort((x, y) => y.enYakin - x.enYakin);
  return [...kelime, ...anlam.map((x) => x.h)].slice(0, azami);
}

// Bileşenleri sırayla paketlere doldurur; PAKET_AZAMI'yı aşan bileşen kendi paketinde kalır.
export function paketle(bilesen, azami = PAKET_AZAMI) {
  const paketler = [];
  let p = [];
  for (const b of bilesen) {
    if (p.length && p.length + b.length > azami) {
      paketler.push(p);
      p = [];
    }
    p.push(...b);
  }
  if (p.length) paketler.push(p);
  return paketler.map((x) => x.sort((m, n) => m - n));
}

// Her paket ayrı çağrı; yanıtlar genel aday numaralarına çevrilip birleşir. Bir paket düşerse null (gruplama hatası).
async function paketliSor(adaylar, hafiza, v, alt, gemini, secenek = {}) {
  const r = { gruplar: [], eslesen: [], puanlar: [] };
  for (const paket of paketle(bilesenler(v.a, alt))) {
    const p = await gruplamaSor(paket.map((i) => adaylar[i]), hafizaBirlesimi(paket, adaylar, hafiza, v, alt), gemini, secenek);
    if (!p) return null;
    const genel = (j) => (Number.isInteger(j) ? paket[j] : undefined);
    for (const g of Array.isArray(p.gruplar) ? p.gruplar : []) if (Array.isArray(g)) r.gruplar.push(g.map(genel).filter((i) => i !== undefined));
    for (const e of Array.isArray(p.eslesen) ? p.eslesen : []) r.eslesen.push({ ...e, aday: genel(e?.aday) });
    for (const x of Array.isArray(p.puanlar) ? p.puanlar : []) r.puanlar.push({ ...x, aday: genel(x?.aday) });
  }
  return r;
}

// Ölçüm (golge): grup içi ve hafıza eşleşmeleri "aynı", farklı gruplardan en çok 20 rastgele çift "farklı".
function olcumYaz(r, adaylar, hafiza, v, log) {
  const yaz = (x, y, tur, karar, id) => {
    if (x && y) log(olcumSatiri({ tur, karar, b: benzerlik(x, y), id }));
  };
  const gruplar = (Array.isArray(r.gruplar) ? r.gruplar : []).map((g) => (Array.isArray(g) ? g.filter((i) => Number.isInteger(i) && adaylar[i]) : []));
  for (const g of gruplar) for (const i of g.slice(1)) yaz(v.a[g[0]], v.a[i], 'grup', 'ayni', adaylar[g[0]].id);
  const hIdx = new Map(hafiza.map((h, j) => [h.id, j]));
  for (const e of Array.isArray(r.eslesen) ? r.eslesen : []) {
    if (Number.isInteger(e?.aday) && adaylar[e.aday] && hIdx.has(e.hafiza)) yaz(v.a[e.aday], v.h[hIdx.get(e.hafiza)], 'hafiza', 'ayni', adaylar[e.aday].id);
  }
  const grubu = new Map();
  gruplar.forEach((g, k) => g.forEach((i) => grubu.set(i, k)));
  const farkli = [];
  for (let i = 0; i < adaylar.length; i++) {
    for (let j = i + 1; j < adaylar.length; j++) if (!(grubu.has(i) && grubu.get(i) === grubu.get(j))) farkli.push([i, j]);
  }
  for (let k = farkli.length - 1; k > 0; k--) {
    const m = Math.floor(Math.random() * (k + 1));
    [farkli[k], farkli[m]] = [farkli[m], farkli[k]];
  }
  for (const [i, j] of farkli.slice(0, 20)) yaz(v.a[i], v.a[j], 'aday', 'farkli', adaylar[i].id);
}

// Grup tutarlılığı (26 Kasım 2026): Gemini (düşük düşünme) bazen yalnız konusu benzeyen haberleri aynı olaya koyuyor;
// o zaman ilgisiz haberlerin metni yazım istemine, adresleri de haberin kaynak izine giriyor. Gölge ölçümde (60 tur,
// 25 Kasım) Gemini'nin "aynı" dediği çiftlerin ortancası 0,81, rastgele farklı çiftlerin 0,63; "aynı" çiftlerin %3'ü
// 0,65'in altındaydı. Vektör varsa, grubundaki hiçbir adaya en az bu kadar benzemeyen aday gruptan çıkar ve tek başına
// olay olur. Vektörü olmayan aday grubunda kalır.
export const GRUP_BENZERLIK_ALT = 0.65;
export function tutarsizlariAyir(gruplar, vektorler, esik = GRUP_BENZERLIK_ALT) {
  let cikan = 0;
  const yeni = (Array.isArray(gruplar) ? gruplar : []).map((g) => {
    if (!Array.isArray(g)) return g;
    let kalan = g.filter((i) => Number.isInteger(i));
    for (let degisti = true; degisti && kalan.length > 1; ) {
      degisti = false;
      const tut = kalan.filter((i) => {
        if (!vektorler?.[i]) return true;
        const komsu = kalan.filter((j) => j !== i && vektorler[j]);
        if (!komsu.length) return true;
        return Math.max(...komsu.map((j) => benzerlik(vektorler[i], vektorler[j]))) >= esik;
      });
      if (tut.length !== kalan.length) {
        cikan += kalan.length - tut.length;
        kalan = tut;
        degisti = true;
      }
    }
    return kalan;
  });
  return { gruplar: yeni, cikan };
}

// Model puanını 1–100'e sıkıştırır (Decisions 0–100 verir; finfolis puanları 1–100). Sayı değilse null.
const puanSinirla = (p) => (Number.isFinite(p) ? Math.min(100, Math.max(1, Math.round(p))) : null);

// Puan yalnızca önemi yükseltir. Model puanı adayın onem'ine eşit ya da büyükse onem'i o belirler: onemKaynak = puanın
// kaynağı ('karar' | 'flash'; kaynağı bilinmeyen puanda alan eklenmez).
function puanUygula(a, m) {
  const { onemKaynak: _eski, ...aday } = a;
  if (!m?.puan || m.puan < (a.onem ?? 0)) return aday;
  return { ...aday, onem: m.puan, ...(m.kaynak ? { onemKaynak: m.kaynak } : {}) };
}

// gomme: { kip, alt, vektorle, onbellek, log } (Gemini Faz 2); yoksa bugünkü yol.
// karar: Decisions puanlayıcısı (karar.mjs puanla); env: GEMINI_API_KEY / GEMINI_KARAR (kararAcik).
export async function olaylariGrupla(adaylar, hafiza = [], { gemini = varsayilanGemini, onbellek, surumEki = '', simdi = new Date(), gomme = null, karar = puanla, env = process.env } = {}) {
  if (!adaylar.length) return { yeni: [], bilinen: [] };
  // Ön eleme açıkken eşik değişince önbellek boşalsın.
  const surum = gomme?.kip === 'acik' ? `${surumEki}/gomme${gomme.alt}` : surumEki;
  const kayitlar = onbellek ? onbellekHazirla(onbellek, gruplamaSurumu(surum), simdi) : null;
  if (kayitlar && adaylar.every((a) => kayitlar[a.id])) {
    const anahtarlar = [];
    const gruplar = new Map();
    adaylar.forEach((a, i) => {
      const k = kayitlar[a.id];
      if (!gruplar.has(k.grup)) {
        gruplar.set(k.grup, []);
        anahtarlar.push(k.grup);
      }
      gruplar.get(k.grup).push(puanUygula(a, Number.isInteger(k.puan) ? { puan: k.puan, kaynak: k.kaynak } : null));
    });
    return { yeni: anahtarlar.map((g) => olayYap(gruplar.get(g))), bilinen: [], onbellekten: true };
  }
  // Decisions puanı gruplamadan önce alınır. undefined = parça başarısız (o adaylar için gruplama puan da ister),
  // null = cevapsız (puansız kalır, Flash'a da sorulmaz).
  const kp = kararAcik(env)
    ? await karar({
        yonerge: PUAN_YONERGESI,
        metinler: adaylar.map((a) => `${a.baslik} — ${String(a.ozet ?? a.kaynakMetni ?? '').slice(0, ADAY_OZET)}`),
        bantlar: BANTLAR,
        soru: PUAN_SORUSU,
        amac: 'olaylar/puan',
        env,
      })
    : null;
  const puanIste = !kp || kp.some((p) => p === undefined);
  // Gemini Faz 2: gömme ölçümü (golge) ya da ön eleme (acik). Gömme yoksa bugünkü tek çağrı.
  // Ölçümde yalnız istemdeki hafıza kayıtları vektörlenir (günlük gömme kotası; eşleşmeler zaten bunlardan).
  const gHafiza = gomme?.kip === 'golge' ? ilgiliHafiza(adaylar, hafiza) : hafiza;
  const v = gomme && gomme.kip !== 'kapali' ? await gommeHazirla(adaylar, gHafiza, gomme) : null;
  let r;
  // Vektörü olmayan aday hangi bileşene ait bilinmez: paketlenirse eşinden ayrılabilir, o zaman tek çağrı.
  if (v && gomme.kip === 'acik' && adaylar.length > PAKET_AZAMI && v.a.every(Boolean)) {
    r = await paketliSor(adaylar, hafiza, v, gomme.alt, gemini, { puanIste });
  } else {
    const ilgili = v && gomme.kip === 'acik' ? hafizaBirlesimi(adaylar.map((_, i) => i), adaylar, hafiza, v, gomme.alt) : ilgiliHafiza(adaylar, hafiza);
    r = await gruplamaSor(adaylar, ilgili, gemini, { puanIste });
  }
  if (v && gomme.kip === 'golge' && r) olcumYaz(r, adaylar, gHafiza, v, gomme.log ?? console.log);
  if (v && r) {
    const t = tutarsizlariAyir(r.gruplar, v.a);
    if (t.cikan) (gomme.log ?? console.log)(`[olaylar] grup tutarlılığı: ${t.cikan} aday grubundan ayrıldı`);
    r = { ...r, gruplar: t.gruplar };
  }
  const hafizaIdleri = new Set(hafiza.map((h) => h.id));
  const bilinenIdx = new Set();
  for (const e of Array.isArray(r?.eslesen) ? r.eslesen : []) {
    if (Number.isInteger(e?.aday) && adaylar[e.aday] && hafizaIdleri.has(e.hafiza)) bilinenIdx.add(e.aday);
  }

  // Adayın model puanı: Decisions sayısı; Decisions parçası başarısızsa (ya da kapalıysa) Flash puanı; cevapsızsa yok.
  // Flash puanı yalnız istendiyse kullanılır; 1–100 dışındaki puanlar yok sayılır.
  const flash = new Map();
  for (const p of puanIste && Array.isArray(r?.puanlar) ? r.puanlar : []) {
    if (Number.isInteger(p?.aday) && Number.isInteger(p.onem) && p.onem >= 1 && p.onem <= 100) flash.set(p.aday, p.onem);
  }
  const modelPuani = adaylar.map((_, i) => {
    const k = kp?.[i];
    if (k === null) return null;
    if (k !== undefined) return { puan: puanSinirla(k), kaynak: 'karar' };
    return flash.has(i) ? { puan: flash.get(i), kaynak: 'flash' } : null;
  });

  const puanli = adaylar.map((a, i) => puanUygula(a, modelPuani[i]));

  const kullanildi = new Set();
  const gruplar = [];
  for (const g of Array.isArray(r?.gruplar) ? r.gruplar : []) {
    if (!Array.isArray(g)) continue;
    // Grubun bir üyesi hafızadaysa tüm grup bilinen sayılır (aynı olay iki kez yayımlanmaz).
    if (g.some((i) => bilinenIdx.has(i))) for (const i of g) if (Number.isInteger(i) && adaylar[i]) bilinenIdx.add(i);
    const uyeler = [];
    for (const i of g) {
      if (Number.isInteger(i) && adaylar[i] && !kullanildi.has(i) && !bilinenIdx.has(i)) {
        kullanildi.add(i);
        uyeler.push(i);
      }
    }
    if (uyeler.length) gruplar.push(uyeler);
  }
  adaylar.forEach((_, i) => {
    if (!kullanildi.has(i) && !bilinenIdx.has(i)) gruplar.push([i]);
  });
  gruplar.sort((x, y) => x[0] - y[0]);

  // Önbellek kaydı: son model puanı ve geldiği yol (kaynak: 'karar' | 'flash'); puansız aday null.
  if (kayitlar && r) {
    for (const g of gruplar) {
      for (const i of g) {
        const m = modelPuani[i];
        kayitlar[adaylar[i].id] = { puan: m?.puan ?? null, ...(m ? { kaynak: m.kaynak } : {}), grup: adaylar[g[0]].id, zaman: simdi.toISOString() };
      }
    }
  }
  const sonuc = {
    yeni: gruplar.map((g) => olayYap(g.map((i) => puanli[i]))),
    bilinen: [...bilinenIdx].sort((a, b) => a - b).map((i) => adaylar[i]),
  };
  // Gruplama yapılamadı: çağıran terfi ve bülteni bu çalıştırmada atlar.
  if (!r) sonuc.grupHatasi = true;
  return sonuc;
}

export function hafizaGuncelle(hafiza, olaylar, simdi = new Date()) {
  const sinir = simdi.getTime() - HAFIZA_SAAT * 3600 * 1000;
  const korunan = hafiza.filter((k) => new Date(k.zaman).getTime() >= sinir);
  const yeni = olaylar
    .filter((o) => !korunan.some((k) => k.id === o.id))
    .map((o) => ({
      id: o.id,
      ozet: `${o.baslik} — ${String(o.adaylar?.[0]?.ozet ?? '').slice(0, 200)}`.trim(),
      zaman: simdi.toISOString(),
    }));
  return [...korunan, ...yeni];
}

// Deterministik mükerrer denetimi (Gemini'siz): gruplama aynı olayı iki gruba bölebilir. Örnek (15.10.2026):
// bir beslemedeki "UK economy grew 0.1% in August" ile başlığı başka konuyla açılan başka bir beslemenin canlı yayını
// "Tech stock sell-off intensifies…; UK growth beats forecasts in August" ayrı gruplarda kaldı ve iki haber yazıldı.
// Yazardan önce her olay, bu çalıştırmada yazılanlarla ve son 24 saatin hafızasıyla karşılaştırılır.
// Yanlış pozitifi düşük tutmak için yalnızca makro veri haberleri eşlenir: aynı ülke + aynı gösterge + aynı ay/çeyrek.
export const MUKERRER_SAAT = 24;

const ULKELER = [
  // Kısaltmalar büyük/küçük harf duyarlı ("us" zamiri ABD sayılmasın).
  ['abd', /\b(?:US|USA)\b|\bU\.S\.|\b[Uu]nited [Ss]tates\b|\bAmerican?\b/],
  ['ingiltere', /\bUK\b|\bU\.K\.|\b[Bb]ritain\b|\b[Bb]ritish\b|\b[Uu]nited [Kk]ingdom\b/],
  ['euro', /\beuro ?zone\b|\beuro area\b/i],
  ['almanya', /\bgerman(?:y)?\b/i],
  ['fransa', /\bfrance\b|\bfrench\b/i],
  ['italya', /\bital(?:y|ian)\b/i],
  ['ispanya', /\bspain\b|\bspanish\b/i],
  ['japonya', /\bjapan(?:ese)?\b/i],
  ['cin', /\bchina\b|\bchinese\b/i],
  ['hindistan', /\bindia(?:n)?\b/i],
  ['kanada', /\bcanad(?:a|ian)\b/i],
  ['avustralya', /\baustralia(?:n)?\b/i],
  ['turkiye', /\bturkey\b|\bt[uü]rkiye\b|\bturkish\b/i],
  ['singapur', /\bsingapore\b/i],
  ['guney-kore', /\bsouth korea(?:n)?\b/i],
  ['isvicre', /\bswiss\b|\bswitzerland\b/i],
  ['brezilya', /\bbrazil(?:ian)?\b/i],
  ['meksika', /\bmexic(?:o|an)\b/i],
];

const GOSTERGELER = [
  // Ücret, kâr, satış vb. büyümesi GSYH büyümesi sayılmaz.
  ['buyume', /\bgdp\b|(?<!\b(?:wage|pay|earnings|sales|revenue|profit|credit|loan|lending|jobs?|payrolls?|price|rent|productivity|user|subscriber) )\bgrowth\b|\beconomy (?:grew|expanded|shrank|contracted|unexpectedly)\b|\brecession\b/i],
  ['enflasyon', /\binflation\b|\bcpi\b|\bconsumer prices?\b/i],
  ['uretici-fiyat', /\bppi\b|\bproducer prices?\b/i],
  ['istihdam', /\bunemployment\b|\bjobless\b|\bpayrolls?\b|\bjobs report\b|\bemployment\b/i],
  ['perakende', /\bretail sales\b/i],
  ['pmi', /\bpmi\b|\bpurchasing managers\b/i],
  ['dis-ticaret', /\btrade (?:balance|surplus|deficit)\b|\bexports\b|\bimports\b/i],
  ['sanayi', /\bindustrial (?:production|output)\b|\bfactory output\b/i],
];

const CEYREK = { first: 1, second: 2, third: 3, fourth: 4 };

function donemler(metin) {
  const s = new Set();
  // "May" ve "March" fiil/kip de olabildiğinden yalnızca büyük harfle sayılır.
  for (const m of metin.matchAll(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/g)) s.add(m[1].toLowerCase());
  for (const m of metin.matchAll(/\b(january|february|april|june|july|august|september|october|november|december)\b/gi)) s.add(m[1].toLowerCase());
  for (const m of metin.matchAll(/\bQ([1-4])\b/g)) s.add(`c${m[1]}`);
  for (const m of metin.matchAll(/\b(first|second|third|fourth)[- ]quarter\b/gi)) s.add(`c${CEYREK[m[1].toLowerCase()]}`);
  return s;
}

export function olayIzi(metin) {
  const t = String(metin ?? '');
  return {
    ulkeler: new Set(ULKELER.filter(([, r]) => r.test(t)).map(([k]) => k)),
    gostergeler: new Set(GOSTERGELER.filter(([, r]) => r.test(t)).map(([k]) => k)),
    donemler: donemler(t),
  };
}

const kesisir = (a, b) => [...a].some((x) => b.has(x));

// İki metin aynı makro veri olayını mı anlatıyor? Ülke, gösterge ve dönemin üçü de ortak olmalı.
export function ayniMakroOlay(a, b) {
  const x = olayIzi(a);
  const y = olayIzi(b);
  return kesisir(x.ulkeler, y.ulkeler) && kesisir(x.gostergeler, y.gostergeler) && kesisir(x.donemler, y.donemler);
}

const adayMetni = (a) => `${a.baslik ?? ''} — ${a.ozet ?? ''}`;

// Olayın bir adayı, bu çalıştırmada yazılan bir olayın adayıyla ya da son 24 saatin hafızasındaki bir olayla
// aynı makro olaysa eşleşeni döndürür ({id, metin}); yoksa null.
export function mukerrerBul(olay, { yazilan = [], hafiza = [], simdi = new Date() } = {}) {
  const sinir = simdi.getTime() - MUKERRER_SAAT * 3600 * 1000;
  const referanslar = [
    ...yazilan.flatMap((o) => (o.adaylar ?? []).map((a) => ({ id: o.id, metin: adayMetni(a) }))),
    ...hafiza.filter((h) => new Date(h.zaman).getTime() >= sinir).map((h) => ({ id: h.id, metin: String(h.ozet ?? '') })),
  ];
  for (const a of olay.adaylar ?? []) {
    const m = adayMetni(a);
    const r = referanslar.find((ref) => ayniMakroOlay(m, ref.metin));
    if (r) return r;
  }
  return null;
}
