// BIS'in toplu indirme dosyaları (https://data.bis.org/bulkdownload): stats.bis.org API'si kapalıyken aynı veri buradan
// alınır. API 23-30 Aralık 2026'da bir hafta 503 verdi, bu dosyalar açık kaldı.
import { inflateRawSync } from 'node:zlib';
import { USER_AGENT } from '../haberler/lib.mjs';

// Zip içindeki ilk dosyanın metni. Boyut ve konum merkezî dizinden okunur (yerel başlıkta sıfır olabilir).
export function zipIlkDosya(buf) {
  const son = buf.lastIndexOf(Buffer.from('504b0506', 'hex'));
  if (son < 0) throw new Error('zip dosyası bozuk');
  const dizin = buf.readUInt32LE(son + 16);
  const yontem = buf.readUInt16LE(dizin + 10);
  const boyut = buf.readUInt32LE(dizin + 20);
  const yerel = buf.readUInt32LE(dizin + 42);
  const bas = yerel + 30 + buf.readUInt16LE(yerel + 26) + buf.readUInt16LE(yerel + 28);
  const veri = buf.subarray(bas, bas + boyut);
  if (yontem !== 0 && yontem !== 8) throw new Error(`zip yöntemi desteklenmiyor: ${yontem}`);
  return (yontem === 8 ? inflateRawSync(veri) : veri).toString('utf8');
}

export async function bisTopluIndir(akis) {
  const adres = `https://data.bis.org/static/bulk/${akis}_csv_col.zip`;
  const r = await fetch(adres, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}: ${adres}`);
  return zipIlkDosya(Buffer.from(await r.arrayBuffer()));
}
