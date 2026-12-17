// Bir betiğin içindeki kısmi hatayı veri alarmına yazar (scripts/veri-calistir.sh ve scripts/veri-durumu-bildir.mjs ile
// aynı dosyalar). Betik 0 ile bittiği hâlde verinin bir kısmı alınamadıysa kullanılır: resmi-veri'nin serileri, sektör
// karnesinin endeksleri. VERI_BETIKLER ve VERI_HATALAR yoksa (yerelde, testlerde) hiçbir şey yapmaz.
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// hata: null ise adım başarılı sayılır (açık alarm kapanır); metin ise alarm o metinle açılır.
export async function alarmKaydet(ad, hata, ortam = process.env) {
  const { VERI_BETIKLER, VERI_HATALAR } = ortam;
  if (!VERI_BETIKLER || !VERI_HATALAR) return false;
  await appendFile(VERI_BETIKLER, `${ad}\n`);
  if (hata) {
    await mkdir(VERI_HATALAR, { recursive: true });
    await writeFile(path.join(VERI_HATALAR, `${ad}.err`), `${hata}\n`);
  }
  return true;
}

// "3/52 seri alınamadı: ufe (400 Bad Request), …": alarm satırına sığsın diye her hata kısaltılır.
export function ozetle(hatalar, toplam, birim) {
  if (!hatalar.length) return null;
  const parca = hatalar.map(({ ad, mesaj }) => `${ad} (${String(mesaj).replace(/https?:\/\/\S+/gi, '').replace(/[:\s]+$/, '').slice(0, 60)})`);
  return `${hatalar.length}/${toplam} ${birim} alınamadı: ${parca.join(', ')}`;
}
