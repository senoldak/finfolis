import { aciklayiciMi, diziZinciriMi } from './yazi-turu.mjs';
import { KISISEL_SAYFA } from './kunye.mjs';

// Kısa tanıtım (sahibinin onayladığı metin): yazar sayfasının meta açıklaması ve JSON-LD. Sayfadaki uzun metin hakkinda.mjs'de.
const ACIKLAMA =
  'Şenol Dak gazeteci ve yayıncıdır. kifobu, finfolis, jenDume ve tidsrøst haber sitelerini kurdu ve dördünün de yayın yönetmenidir. Gazetecilik çalışmaları 2022’de kifobu’nun ilk bülteniyle başladı.';

// Analiz, açıklayıcı/referans ve köşe yazılarının görünen yazarı. Rutin haber ve bültenlerde site adı kullanılır.
export const YAZAR = {
  ad: 'Şenol Dak',
  unvan: 'Gazeteci',
  rol: 'Gazeteci · Öğretmen · Üretken Yapay Zekâ Sistemleri · Veri Analizi ve Araştırma',
  slug: 'senol-dak',
  yol: '/yazar/senol-dak/',
  aciklama: ACIKLAMA,
};

// Analiz, açıklayıcı/referans (Forklart karşılığı) ya da köşe yazısı/sahip yazısı mı? Yalnız bu yazılarda Şenol Dak imzası kullanılır;
// diğer tüm haber ve bültenlerde yayıncı tüzel kişilik (site adı) görünür.
export function kisiYazariMi(veri) {
  if (!veri) return false;
  // Zincirin rapor dizisi bölümünde Şenol Dak yazar değil, yalnız editördür (yazar kuruluştur).
  if (diziZinciriMi(veri)) return false;
  return (
    veri.yaziTuru === 'analiz' ||
    aciklayiciMi(veri) ||
    veri.yaziTuru === 'kose' ||
    veri.yaziTuru === 'kose-yazisi' ||
    veri.tur === 'kose-yazisi' ||
    veri.tur === 'analiz' ||
    (veri.author === YAZAR.ad && veri.uretim !== 'bot') ||
    (veri.uretim === 'editor' && Boolean(veri.author))
  );
}

// Yazarın kimlik adresi (JSON-LD @id) ve sayfa adresi.
export function yazarUrl(siteUrl) {
  return `${siteUrl}${YAZAR.yol}`;
}

// Haber sayfasındaki NewsArticle.author düğümü (yayıncı Organization olarak ayrı kalır).
export function yazarSemasi(siteUrl, orgId) {
  const url = yazarUrl(siteUrl);
  return { '@type': 'Person', '@id': `${url}#person`, name: YAZAR.ad, jobTitle: YAZAR.unvan, url, sameAs: [KISISEL_SAYFA], worksFor: { '@id': orgId } };
}

// Yazarlık: 'kisi' (Şenol Dak yazar), 'dizi' (zincirin dizi bölümü: yazar kuruluş, Şenol Dak yalnız editör), 'kurulus'.
export function yazarTuru(veri) {
  if (diziZinciriMi(veri)) return 'dizi';
  return kisiYazariMi(veri) ? 'kisi' : 'kurulus';
}
