// Haberde hem tablo hem grafik varsa biri 30 Aralık 2026'dan önceki düzeltme turundan gelmiştir ve kaynağa karşı
// denetlenmemiştir (yayin-kurulu.mjs). Hangisi olduğu kayıtlı değil: rakamlarının hepsi denetlenmiş metinde geçen gösterilir.
const rakamlar = (t) => [...String(t).matchAll(/\d[\d.,]*/g)].map((m) => m[0].replace(/[.,]+$/, ''));

/** @param {{ tablo?: any, grafik?: any }} veri @param {string} metin haberin başlığı, özeti ve gövdesi */
export function haberGorseli({ tablo, grafik }, metin) {
  if (!tablo || !grafik) return { tablo, grafik };
  const metinde = new Set(rakamlar(metin));
  const hepsi = (t) => rakamlar(t).every((r) => metinde.has(r));
  if (hepsi(tablo.satirlar.flat().join(' '))) return { tablo };
  if (hepsi(grafik.satirlar.map((s) => s.metin).join(' '))) return { grafik };
  return {};
}
