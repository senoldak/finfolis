// Liste sayfalarından hangileri site haritasına girmez? astro.config.mjs (sitemap filter) kullanır.
//
// 17.12.2026 (sahibinin kararı): Haritadaki 317 sayfanın 289'u liste sayfasıydı ve bunlar çoğunlukla Google'a kapalı
// haberlere bağlantı veriyordu (src/lib/arama-gorunurluk.mjs). Google bu sayfaları içi boş sayar. Kategori ve konunun
// 2. ve sonraki sayfaları ile tek tek arşiv günleri haritadan çıkar; sayfalar sitede ve okura açık kalır (noindex yok).
// Kategori ve konu ana sayfaları ile /arsiv/ haritada kalır. Geri almak için bu fonksiyonu false döndür.

const SAYFALAMA = /^\/(kategori|konu)\/[^/]+\/\d+\/$/;
const ARSIV_GUNU = /^\/arsiv\/\d{4}-\d{2}-\d{2}\/$/;

/** @param {string} yol URL yolu, ör. "/kategori/ekonomi/2/" */
export const haritadanCikanListe = (yol) => SAYFALAMA.test(yol) || ARSIV_GUNU.test(yol);
