// EUR-Lex: AB'nin Türkiye'ye yönelik ticaret önlemleri (anti-damping ve telafi vergileri, soruşturma ilanları, gümrük
// birliği kararları). Publications Office SPARQL ucu anahtarsızdır; seçim, belgenin Cellar'a girdiği tarihe
// (cmr:creationDate) ve İngilizce başlıkta Türkiye/Turkey geçmesine göre yapılır.
// Lisans: EUR-Lex 2011/833/AB yeniden kullanım kararı altındadır (bkz. src/lib/lisans-notu.mjs, HARIC).

// Haber değeri olan türler. Dışarıda: dava kayıtları, konsolide metinler, çalışma belgeleri, Parlamento kararları,
// Konsey kararı önerileri (karar çıkınca DEC_ADOPT_INTERNATION olarak gelir).
export const TURLER = new Set(['ANNOUNC', 'REG', 'REG_IMPL', 'DEC_IMPL', 'DEC_ADOPT_INTERNATION']);
// R(01): düzeltme. Başlıkta CFSP ya da kısıtlayıcı önlem: Doğu Akdeniz sondaj yaptırımları (ekonomi haberi değil).
const ELENEN_CELEX = /R\(\d+\)$/;
const ELENEN_BASLIK = /\(CFSP\)|restrictive measures|\bcorrect(?:ing|s)\b/i;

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

// ── Metin kesiti ───────────────────────────────────────────────────────

export const KESIT_ENCOK = 4000; // = uyarlayici KAYNAK_METNI_ENCOK
const MADDE_BASI = 1500;
const TURKIYE_ONCESI = 200;

// Kararın madde bölümü (vergi oranları ve şirket adları) başından MADDE_BASI karakter; Türkiye satırları bunun
// dışındaysa (çok ülkeli tablolar) Türkiye'nin baştan sonraki ilk geçişinden bir pencere eklenir. Madde bölümü yoksa
// (ilanlar) belgenin başı.
export function kaynakKesiti(metin, ust) {
  const yer = KESIT_ENCOK - ust.length - 1;
  const m = metin.search(/HAS ADOPTED TH/i);
  if (m < 0) return `${ust}\n${metin.slice(0, yer)}`;
  const madde = metin.slice(m);
  const bas = madde.slice(0, MADDE_BASI);
  let j = -1;
  for (const x of madde.matchAll(/Türkiye|Turkey/g)) {
    if (x.index >= MADDE_BASI) {
      j = x.index;
      break;
    }
  }
  if (j < 0) return `${ust}\n${madde.slice(0, yer)}`;
  const ara = '\n…\n';
  const pencere = madde.slice(Math.max(MADDE_BASI, j - TURKIYE_ONCESI)).slice(0, yer - bas.length - ara.length);
  return `${ust}\n${bas}${ara}${pencere}`;
}
