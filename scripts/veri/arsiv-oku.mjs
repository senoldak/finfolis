// Yalnız dosya yoksa yedek döner. Bozuk dosyada hata verir: arşiv boş sayılıp üstüne yazılmasın.
import { readFile } from 'node:fs/promises';

export async function arsivOku(yol, yedek) {
  let metin;
  try {
    metin = await readFile(yol, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return yedek;
    throw e;
  }
  return JSON.parse(metin);
}
