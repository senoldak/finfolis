// Yazı dizisi: aynı `dizi.kimlik`i taşıyan yazılar birbirine bağlanır (src/content.config.ts `dizi` alanı).
// Sayfada "Dizinin yazıları" kutusu çıkar (src/components/haber/DiziKutusu.astro). Şema bu nesneyi kullanır.
import { z } from 'astro/zod';

export const DIZI_KIMLIK = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Ön bilgideki `dizi` bloğu (yazı işleri zinciri yazar). `toplam` planlanan bölüm sayısı; yoksa yayımlananlar sayılır.
export const diziSemasi = z.object({
  kimlik: z.string().regex(DIZI_KIMLIK),
  ad: z.string().min(3),
  sira: z.number().int().min(1),
  toplam: z.number().int().min(1).optional(),
});

/**
 * Yazının dizisindeki yayımlanmış yazılar, bölüm sırasıyla (yazının kendisi dahil). Dizisi yoksa boş.
 * @param post  sayfadaki yazı
 * @param adaylar  yayımlanmış yazılar
 */
export function diziYazilari(post, adaylar) {
  const kimlik = post?.data?.dizi?.kimlik;
  if (!kimlik) return [];
  const yazilar = adaylar.filter((p) => p.data?.dizi?.kimlik === kimlik);
  if (!yazilar.some((p) => p.id === post.id)) yazilar.push(post);
  return yazilar.sort((a, b) => a.data.dizi.sira - b.data.dizi.sira || a.data.date - b.data.date);
}
