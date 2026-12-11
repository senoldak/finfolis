// EUR-Lex: AB'nin Türkiye'ye yönelik ticaret önlemleri (anti-damping ve telafi vergileri, soruşturma ilanları, gümrük
// birliği kararları). Publications Office SPARQL ucu anahtarsızdır; seçim, belgenin Cellar'a girdiği tarihe
// (cmr:creationDate) ve İngilizce başlıkta Türkiye/Turkey geçmesine göre yapılır.
// Lisans: EUR-Lex 2011/833/AB yeniden kullanım kararı altındadır (bkz. src/lib/lisans-notu.mjs, HARIC).

import { sleep, USER_AGENT } from '../lib.mjs';
import { kaynakKapagi } from '../../kapak/kapak.mjs';
import { htmlMetni } from './ortak.mjs';

export const SPARQL_URL = 'https://publications.europa.eu/webapi/rdf/sparql';
export const PENCERE_GUN = 7;
// Çalıştırma başına en çok bu kadar belge indirilir (tek karar 2 MB'a varabiliyor; bot iki saatte bir çalışıyor).
export const EN_COK_BELGE = 4;
const ARA_MS = 1000;
const ZAMAN_ASIMI_MS = 60_000;
// Bundan kısa metinden haber yazılmaz; belge sonraki çalıştırmada yeniden denenir.
const EN_AZ_METIN = 800;

// Haber değeri olan türler. Dışarıda: dava kayıtları, konsolide metinler, çalışma belgeleri, Parlamento kararları,
// Konsey kararı önerileri (karar çıkınca DEC_ADOPT_INTERNATION olarak gelir).
export const TURLER = new Set(['ANNOUNC', 'REG', 'REG_IMPL', 'DEC_IMPL', 'DEC_ADOPT_INTERNATION']);
// R(01): düzeltme. Başlıkta CFSP ya da kısıtlayıcı önlem: Doğu Akdeniz sondaj yaptırımları (ekonomi haberi değil).
const ELENEN_CELEX = /R\(\d+\)$/;
const ELENEN_BASLIK = /\(CFSP\)|restrictive measures|\bcorrect(?:ing|s)\b/i;
// Ticaret dışı işlemler (katılım öncesi fon, gıda denetim listeleri) başlıkta Türkiye geçse de bu kaynağın konusu değil.
// Gümrük birliği organlarının kararları türünden tanınır, süzgeçten geçmez.
const TICARET = /anti-dumping|anti-subsidy|countervailing|safeguard|\bdut(?:y|ies)\b|\bimports?\b|\bcustoms\b|\btariff|\btrade\b/i;

export function sorgu(fra) {
  return `PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX cmr: <http://publications.europa.eu/ontology/cdm/cmr#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT DISTINCT ?celex ?tur ?baslik ?girdi ?tarih WHERE {
  ?work cdm:resource_legal_id_celex ?celex ;
        cdm:work_has_resource-type ?tur ;
        cmr:creationDate ?girdi .
  OPTIONAL { ?work cdm:work_date_document ?tarih }
  FILTER(?girdi >= "${fra}T00:00:00"^^xsd:dateTime)
  ?expr cdm:expression_belongs_to_work ?work ;
        cdm:expression_title ?baslik ;
        cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/ENG> .
  FILTER(CONTAINS(STR(?baslik), "Türkiye") || CONTAINS(STR(?baslik), "Turkey"))
} ORDER BY DESC(?girdi) LIMIT 100`;
}

export function lesSonuclar(json) {
  const satirlar = json?.results?.bindings;
  if (!Array.isArray(satirlar)) throw new Error('EUR-Lex: SPARQL yanıtında sonuç listesi yok');
  const tekil = new Map();
  for (const s of satirlar) {
    const celex = s.celex?.value;
    const tur = String(s.tur?.value ?? '').split('/').pop();
    const baslik = String(s.baslik?.value ?? '').trim();
    if (!celex || tekil.has(celex) || !TURLER.has(tur) || ELENEN_CELEX.test(celex) || ELENEN_BASLIK.test(baslik)) continue;
    if (tur !== 'DEC_ADOPT_INTERNATION' && !TICARET.test(baslik)) continue;
    tekil.set(celex, { celex, tur, baslik, girdi: s.girdi?.value, tarih: s.tarih?.value });
  }
  return [...tekil.values()].sort((a, b) => new Date(b.girdi) - new Date(a.girdi));
}

// Başlıktaki eylem: ilk geçen eylem fiili belirler ("amending … imposing a definitive duty" bir değişikliktir, yeni
// vergi değil). Gümrük birliği organlarının kararları türünden tanınır.
const EYLEMLER = [
  { re: /initiation of an? (?:anti-dumping|anti-subsidy|countervailing|safeguard) (?:proceeding|investigation)/i, ad: 'soruşturma başlatıldı', onem: 60 },
  { re: /initiation of an? [\w -]*review/i, ad: 'gözden geçirme başlatıldı', onem: 40 },
  { re: /imposing a provisional/i, ad: 'geçici vergi', onem: 60 },
  { re: /(?:re)?imposing a definitive/i, ad: 'kesin vergi', onem: 70 },
  { re: /making imports\b.*\bsubject to registration/i, ad: 'kayıt altına alma', onem: 40 },
  { re: /terminating/i, ad: 'soruşturma sonlandırıldı', onem: 50 },
  { re: /\b(?:amending|extending|repealing)\b/i, ad: 'diğer', onem: 40 },
];
const DIGER = { ad: 'diğer', onem: 40 };

export function eylem(baslik, tur) {
  if (tur === 'DEC_ADOPT_INTERNATION') return { ad: 'gümrük birliği kararı', onem: 50 };
  let ilk = null;
  for (const e of EYLEMLER) {
    const i = baslik.search(e.re);
    if (i >= 0 && (!ilk || i < ilk.i)) ilk = { i, e };
  }
  return ilk ? { ad: ilk.e.ad, onem: ilk.e.onem } : DIGER;
}

export function urun(baslik) {
  return baslik.match(/imports of (.+?) originating in/i)?.[1].trim() ?? null;
}

// Gümrük birliği organı kararının konusu: "Decision No 1/2026 of the … Committee of 16 July 2026 concerning X" → X.
const kararKonusu = (baslik) => baslik.match(/\d{4}\s+(?:concerning|on|amending)\s+(.+)$/i)?.[1].trim() ?? null;

// ── Metin kesiti ───────────────────────────────────────────────────────

export const KESIT_ENCOK = 4000; // = uyarlayici KAYNAK_METNI_ENCOK
const MADDE_BASI = 1500;
const TURKIYE_ONCESI = 200;

// Kararın madde bölümü (vergi oranları ve şirket adları) başından MADDE_BASI karakter; Türkiye satırları bunun
// dışındaysa (çok ülkeli tablolar) baştan sonraki Türkiye geçişinden bir pencere eklenir. Ülke listesindeki ("…, Türkiye
// and Vietnam") ve "originating in Türkiye" anmaları tablo satırı değildir; önce tablo satırı aranır, yoksa ilk geçiş
// alınır. Madde bölümü yoksa (ilanlar) belgenin başı.
const TURKIYE = /Türkiye|Turkey/g;
const LISTE_ANMASI = (madde, i, uzunluk) =>
  /^\s*(?:,|and\b|or\b)/.test(madde.slice(i + uzunluk, i + uzunluk + 6)) || /originating in\s*$/i.test(madde.slice(Math.max(0, i - 20), i));

export function kaynakKesiti(metin, ust) {
  const yer = KESIT_ENCOK - ust.length - 1;
  const m = metin.search(/HAS ADOPTED TH/i);
  if (m < 0) return `${ust}\n${metin.slice(0, yer)}`;
  const madde = metin.slice(m);
  const bas = madde.slice(0, MADDE_BASI);
  const sonraki = [...madde.matchAll(TURKIYE)].filter((x) => x.index >= MADDE_BASI);
  const j = (sonraki.find((x) => !LISTE_ANMASI(madde, x.index, x[0].length)) ?? sonraki[0])?.index ?? -1;
  if (j < 0) return `${ust}\n${madde.slice(0, yer)}`;
  const ara = '\n…\n';
  const pencere = madde.slice(Math.max(MADDE_BASI, j - TURKIYE_ONCESI)).slice(0, yer - bas.length - ara.length);
  return `${ust}\n${bas}${ara}${pencere}`;
}

// ── Belge ve aday ──────────────────────────────────────────────────────

// Metin Cellar içerik anlaşmasıyla alınır: eur-lex.europa.eu HTML'i otomatik isteklere WAF sınaması (202, boş gövde)
// döndürüyor; Cellar aynı belgeyi 303 ile XHTML'e yönlendirir. Birden çok dosyalı işlemlerde Cellar 300 Multiple Choices
// ile DOC_n listesi verebilir; fetch 300'ü izlemediği için ilk DOC bağlantısı izlenir.
const DOC_BAGLANTISI = /https?:\/\/publications\.europa\.eu\/resource\/cellar\/[^"'<>\s]+\/DOC_\d+/;
// Cellar metni FORMEX dosya adıyla başlar ("-", "L_202602547EN.01000101.fmx.xml"); yazara gürültü olarak gitmesin.
const FORMEX_BASI = /^[\s-]*[A-Z]+_[\dA-Z]+\.\d+\.fmx\.xml\s*/;

export async function belgeAl(celex, { getir = fetch } = {}) {
  const al = (url) => getir(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/xhtml+xml, text/html;q=0.9', 'Accept-Language': 'eng' },
    redirect: 'follow',
    signal: AbortSignal.timeout(ZAMAN_ASIMI_MS),
  });
  let res = await al(`http://publications.europa.eu/resource/celex/${celex}`);
  if (res.status === 300) {
    const doc = (await res.text()).match(DOC_BAGLANTISI)?.[0];
    if (!doc) throw new Error(`EUR-Lex ${celex}: Cellar 300, DOC bağlantısı yok`);
    res = await al(doc);
  }
  // Hata yanıtının gövdesi okunmadan bırakılmaz (bağlantı açık kalmasın).
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`EUR-Lex ${celex}: Cellar ${res.status}`);
  }
  const tur = res.headers.get('content-type') ?? '';
  if (!/html/i.test(tur)) {
    await res.body?.cancel();
    throw new Error(`EUR-Lex ${celex}: beklenmeyen içerik türü ${tur || '(yok)'}`);
  }
  const metin = htmlMetni(await res.text()).trim().replace(FORMEX_BASI, '');
  if (!metin) throw new Error(`EUR-Lex ${celex}: boş belge`);
  return metin;
}

async function sorgula(fra, getir) {
  const u = new URL(SPARQL_URL);
  u.searchParams.set('query', sorgu(fra));
  u.searchParams.set('format', 'application/sparql-results+json');
  const res = await getir(u, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(ZAMAN_ASIMI_MS) });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`EUR-Lex: SPARQL ${res.status}`);
  }
  return lesSonuclar(await res.json());
}

function aday(k, metin) {
  const e = eylem(k.baslik, k.tur);
  // "certain" AB ürün adlarının çoğunun başında; ilk kelime olarak kalırsa tekrar denetimi farklı ürünleri birleştirir.
  const ozne = k.tur === 'DEC_ADOPT_INTERNATION' ? kararKonusu(k.baslik) : urun(k.baslik)?.replace(/^certain\s+/i, '');
  const konu = (ozne ?? k.baslik).slice(0, 120);
  // Haber tarihi Cellar'a giriş (≈ Resmî Gazete'de yayım): belge tarihi gümrük birliği kararlarında aylar önce olabilir,
  // yazıyı geriye tarihler ve bekleyen adayı botun 5 günlük tazelik süzgecinde eletir. Belge tarihi üst bilgide kalır.
  const tarih = new Date(k.girdi);
  const belgeTarihi = String(k.tarih ?? k.girdi).slice(0, 10);
  const ust = `${e.ad} (${k.tur}). Document date: ${belgeTarihi}. CELEX: ${k.celex}. Title: ${k.baslik}`;
  return {
    id: `eurlex:${k.celex}`,
    baslik: `${konu}: AB ${e.ad}`, // ayırt edici kısım önde (tekrar.mjs ayniOlay ilk kelimeye bakar)
    tarih,
    onem: e.onem,
    kategori: 'ekonomi',
    bolge: 'turkiye',
    ucretli: false,
    kaynakMetni: kaynakKesiti(metin, ust),
    kaynaklar: [{ ad: 'EUR-Lex', url: `https://eur-lex.europa.eu/legal-content/TR/TXT/?uri=CELEX:${k.celex}` }],
    kapak: kaynakKapagi({ kategori: 'ekonomi', konu: konu.length > 60 ? `${konu.slice(0, 59)}…` : konu, alt: `AB · ${e.ad}` }),
    kapakAlt: `${konu}, AB ${e.ad}`,
  };
}

export default {
  ad: 'eurlex',
  // ctx.getir ve ctx.bekle yalnız testler içindir.
  // ctx.kesilen: botun ilk çalıştırmasında limit dışında kalan kayıtlar görüldü sayılır (bkz. uyarlayici). İndirme
  // sınırı (EN_COK_BELGE) yüzünden kalanlar bildirilmez; sonraki çalıştırmada denenir.
  async hent({ simdi = new Date(), goruldu = () => false, limit, kesilen = () => {}, getir = fetch, bekle = sleep } = {}) {
    const fra = new Date(simdi.getTime() - PENCERE_GUN * 86_400_000).toISOString().slice(0, 10);
    const yeni = (await sorgula(fra, getir)).filter((k) => !goruldu(`eurlex:${k.celex}`));
    const adaylar = [];
    let indirilen = 0;
    for (const [n, k] of yeni.entries()) {
      if (limit != null && adaylar.length >= limit) {
        for (const kalan of yeni.slice(n)) kesilen(`eurlex:${kalan.celex}`);
        break;
      }
      if (indirilen >= EN_COK_BELGE) break;
      if (indirilen++ > 0) await bekle(ARA_MS);
      try {
        const metin = await belgeAl(k.celex, { getir });
        if (metin.length < EN_AZ_METIN) {
          console.warn(`[eurlex] ${k.celex}: metin çok kısa (${metin.length}); sonraki çalıştırmada yeniden denenecek`);
          continue;
        }
        adaylar.push(aday(k, metin));
      } catch (e) {
        console.warn(`[eurlex] ${k.celex}: belge alınamadı (${e.message}); sonraki çalıştırmada yeniden denenecek`);
      }
    }
    return adaylar;
  },
};
