import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const HEDEF_JSON = resolve(__dirname, '../../src/data/abd-tahvil.json');
const HEDEF_SVG = resolve(__dirname, '../../public/grafikler/turkiye-abd-tahvil-akimlari.svg');

// 1. FRED CSV İndirici
async function fredCsvCek(seriesId) {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${seriesId}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Finfolis Data Bot)' }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) {
    throw new Error(`FRED verisi çekilemedi (${seriesId}): ${res.status} ${res.statusText}`);
  }
  const text = await res.text();
  const rows = text.trim().split('\n').map((l) => l.trim().split(','));
  const data = new Map();
  for (let i = 1; i < rows.length; i++) {
    const [date, valStr] = rows[i];
    const val = parseFloat(valStr);
    if (!isNaN(val)) {
      // date: YYYY-MM-DD -> key: YYYY-MM
      const donem = date.slice(0, 7);
      data.set(donem, val);
    }
  }
  return data;
}

// 2. EVDS TCMB Verisi İndirici (Rezervdeki Menkul Kıymetler - TP.REZVARPD.K3)
async function evdsMenkulKiymetCek() {
  // Secret başında/sonunda BOM (U+FEFF) veya boşluk olursa fetch başlığı düşer; temizlenir.
  let apiKey = process.env.EVDS_API_KEY?.replace(/^[\uFEFF\s]+|[\uFEFF\s]+$/g, '');
  if (!apiKey) {
    try {
      const configPath = resolve(homedir(), '.evds-mcp.json');
      const conf = JSON.parse(readFileSync(configPath, 'utf8').replace(/^\uFEFF+/, ''));
      apiKey = conf.api_key;
    } catch {
      throw new Error('EVDS API anahtarı bulunamadı (~/.evds-mcp.json veya EVDS_API_KEY); eski veri korunuyor.');
    }
  }

  const baslangic = '01-01-2018';
  const bugun = new Date();
  const bitis = [bugun.getDate(), bugun.getMonth() + 1].map((n) => String(n).padStart(2, '0')).join('-') + `-${bugun.getFullYear()}`;
  const url = `https://evds3.tcmb.gov.tr/igmevdsms-dis/series=TP.REZVARPD.K3&startDate=${baslangic}&endDate=${bitis}&type=json`;

  const res = await fetch(url, { headers: { key: apiKey }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`EVDS API hatası (TP.REZVARPD.K3): ${res.status} ${res.statusText}`);
  const json = await res.json();
  const data = new Map();
  for (const it of json.items ?? []) {
    if (!it.Tarih || !it.TP_REZVARPD_K3) continue;
    const [yil, ay] = it.Tarih.split('-');
    const val = parseFloat(it.TP_REZVARPD_K3);
    if (!isNaN(val)) data.set(`${yil}-${ay.padStart(2, '0')}`, val);
  }
  if (!data.size) throw new Error('EVDS TP.REZVARPD.K3 serisi boş döndü; eski veri korunuyor.');
  return data;
}

function ayAdiTr(donem) {
  const [yil, ay] = donem.split('-');
  const aylar = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const ad = aylar[parseInt(ay, 10) - 1] || ay;
  return `${ad} ${yil}`;
}

// Purchase window shown on the pages. Flows of the window months are compared with the TCMB stock change over the same
// months, so the baseline is the end of the month before the window.
export const ALIM_DONEMI = { etiket: 'Nisan–Ağustos 2026', ilk: '2026-04', son: '2026-08' };

export function alimDonemiOzeti(seri, donem = ALIM_DONEMI) {
  const bas = seri.findIndex((s) => s.donem === donem.ilk);
  const bit = seri.findIndex((s) => s.donem === donem.son);
  if (bas < 1 || bit < bas) throw new Error(`Alım dönemi seride yok: ${donem.ilk}/${donem.son}`);
  const tcmbBasStok = seri[bas - 1].tcmbStok;
  const tcmbSonStok = seri[bit].tcmbStok;
  if (tcmbBasStok == null || tcmbSonStok == null) throw new Error(`TCMB stoku eksik: ${donem.ilk}/${donem.son}`);
  return {
    ...donem,
    ticNetMilyonUsd: seri.slice(bas, bit + 1).reduce((t, s) => t + s.netAkim, 0),
    tcmbBasEtiket: seri[bas - 1].etiket,
    tcmbBasStok,
    tcmbSonEtiket: seri[bit].etiket,
    tcmbSonStok,
    tcmbFarkMilyonUsd: tcmbSonStok - tcmbBasStok,
  };
}

// 3. SVG Grafik Üretici (Finfolis kurumsal renk dili: #f4f3ee zemin, #1b1b1b mürekkep, #3f7350 yükseliş, #a3243b düşüş, #c2502b pişmiş toprak)
export function svgUret(seri) {
  const sonSeri = seri.slice(-30);
  const W = 960;
  const H = 540;
  const padL = 75;
  const padR = 40;
  const padT = 70;
  const padB = 80;

  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const minV = -16000;
  const maxV = 12000;

  const yToPx = (v) => padT + innerH - ((v - minV) / (maxV - minV)) * innerH;
  const sifirY = yToPx(0);

  // Izgara çizgileri
  const izgaraDegerleri = [-15000, -10000, -5000, 0, 5000, 10000];
  let izgaraSvg = '';
  for (const iv of izgaraDegerleri) {
    const y = yToPx(iv);
    const isZero = iv === 0;
    izgaraSvg += `
      <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${isZero ? '#1b1b1b' : '#cfccc2'}" stroke-width="${isZero ? 1.5 : 1}" stroke-dasharray="${isZero ? 'none' : '3 3'}" />
      <text x="${padL - 12}" y="${y + 4}" fill="${isZero ? '#1b1b1b' : '#5d5b55'}" font-size="12" font-family="Bricolage Grotesque, system-ui, sans-serif" font-weight="${isZero ? '700' : '500'}" text-anchor="end">
        ${iv === 0 ? '0' : (iv > 0 ? '+' : '') + (iv / 1000).toFixed(0) + '.000'}
      </text>
    `;
  }

  // Barlar
  const n = sonSeri.length;
  const barSlotW = innerW / n;
  const barW = Math.max(12, barSlotW * 0.72);

  let barlarSvg = '';
  let etiketlerSvg = '';

  // Alım dönemi vurgusu (Finfolis kâğıt-2 ve pişmiş toprak)
  const nisanIdx = sonSeri.findIndex((s) => s.donem === ALIM_DONEMI.ilk);
  const agustosIdx = sonSeri.findIndex((s) => s.donem === ALIM_DONEMI.son);
  let vurguKutusuSvg = '';
  if (nisanIdx !== -1 && agustosIdx !== -1) {
    const basX = padL + nisanIdx * barSlotW - 4;
    const bitX = padL + (agustosIdx + 1) * barSlotW + 4;
    const kutuW = bitX - basX;
    const kutuY = yToPx(2200);
    const kutuH = yToPx(-1500) - kutuY;
    vurguKutusuSvg = `
      <rect x="${basX}" y="${kutuY}" width="${kutuW}" height="${kutuH}" fill="#ece9df" stroke="#cfccc2" stroke-width="1" rx="4" />
      <text x="${basX + kutuW / 2}" y="${kutuY - 10}" fill="#c2502b" font-size="11" font-weight="700" font-family="Bricolage Grotesque, system-ui, sans-serif" text-anchor="middle">Nisan–Ağustos: +$4,0 Mr</text>
    `;
  }

  sonSeri.forEach((item, i) => {
    const x = padL + i * barSlotW + (barSlotW - barW) / 2;
    const val = item.netAkim;
    const yVal = yToPx(val);

    const barY = val >= 0 ? yVal : sifirY;
    const barH = Math.max(2, Math.abs(yVal - sifirY));

    // Finfolis Veri Renkleri: Pozitif = #3f7350 (Yükseliş yeşili), Negatif = #a3243b (Düşüş kırmızısı)
    const dolgu = val >= 0 ? '#3f7350' : '#a3243b';

    barlarSvg += `
      <rect x="${x.toFixed(1)}" y="${barY.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" fill="${dolgu}" rx="1" />
    `;

    if (Math.abs(val) >= 4500) {
      const etiketY = val >= 0 ? barY - 8 : barY + barH + 16;
      const renk = val >= 0 ? '#3f7350' : '#a3243b';
      etiketlerSvg += `
        <text x="${(x + barW / 2).toFixed(1)}" y="${etiketY.toFixed(1)}" fill="${renk}" font-size="12" font-weight="700" font-family="Bricolage Grotesque, system-ui, sans-serif" text-anchor="middle">
          ${val > 0 ? '+' : ''}${val.toLocaleString('tr-TR')}
        </text>
      `;
    }

    if (item.donem.endsWith('-03') || item.donem.endsWith('-09') || i === n - 1) {
      const tx = x + barW / 2;
      etiketlerSvg += `
        <text x="${tx.toFixed(1)}" y="${H - padB + 24}" fill="#5d5b55" font-size="11" font-weight="600" font-family="Bricolage Grotesque, system-ui, sans-serif" text-anchor="middle" transform="rotate(-30 ${tx} ${H - padB + 24})">
          ${item.donem}
        </text>
      `;
    }
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%">
  <rect width="${W}" height="${H}" fill="#f4f3ee" />

  <!-- Başlık Grubu -->
  <text x="${padL}" y="32" fill="#1b1b1b" font-size="18" font-weight="700" font-family="Bricolage Grotesque, system-ui, sans-serif">
    Türkiye'nin Aylık ABD Hazine Tahvili Net Alım-Satımları
  </text>
  <text x="${padL}" y="52" fill="#5d5b55" font-size="12" font-family="Bricolage Grotesque, system-ui, sans-serif">
    Kaynak: ABD Hazine Bakanlığı (TIC) &amp; FRED (Series: FORTREASNET12807) · Milyon USD · finfolis
  </text>

  <!-- Arka plan vurgusu -->
  ${vurguKutusuSvg}

  <!-- Izgara -->
  ${izgaraSvg}

  <!-- Barlar -->
  ${barlarSvg}

  <!-- Etiketler -->
  ${etiketlerSvg}

  <!-- Lejant -->
  <g transform="translate(${W - padR - 260}, 24)">
    <rect x="0" y="0" width="12" height="12" fill="#3f7350" rx="1" />
    <text x="18" y="10" fill="#1b1b1b" font-size="11" font-weight="600" font-family="Bricolage Grotesque, system-ui, sans-serif">▲ Net Alım (#3f7350)</text>
    <rect x="135" y="0" width="12" height="12" fill="#a3243b" rx="1" />
    <text x="153" y="10" fill="#1b1b1b" font-size="11" font-weight="600" font-family="Bricolage Grotesque, system-ui, sans-serif">▼ Net Satış (#a3243b)</text>
  </g>
</svg>`;
}

async function main() {
  console.log('--- ABD Hazine Tahvili (TIC) ve TCMB Verileri Çekiliyor ---');

  const [ticAkim, ticStok, tcmbMenkul] = await Promise.all([
    fredCsvCek('FORTREASNET12807'),
    fredCsvCek('FORTREASPOS12807'),
    evdsMenkulKiymetCek(),
  ]);

  console.log(`TIC Akım veri sayısı: ${ticAkim.size}`);
  console.log(`TIC Stok veri sayısı: ${ticStok.size}`);
  console.log(`TCMB Menkul Kıymet veri sayısı: ${tcmbMenkul.size}`);

  const donemler = Array.from(ticAkim.keys()).sort();
  const baslangicDonem = '2018-01';
  const filtrelenmis = donemler.filter((d) => d >= baslangicDonem);

  const seri = [];
  let oncekiTcmbStok = null;

  for (const donem of filtrelenmis) {
    const netAkim = ticAkim.get(donem) ?? 0;
    const stok = ticStok.get(donem) ?? null;
    const tcmbStok = tcmbMenkul.get(donem) ?? null;

    let tcmbAylikFark = null;
    if (tcmbStok !== null && oncekiTcmbStok !== null) {
      tcmbAylikFark = tcmbStok - oncekiTcmbStok;
    }
    if (tcmbStok !== null) {
      oncekiTcmbStok = tcmbStok;
    }

    seri.push({
      donem,
      etiket: ayAdiTr(donem),
      netAkim,
      stok,
      tcmbStok,
      tcmbAylikFark,
    });
  }

  const sonVeri = seri.at(-1);

  const ozet = {
    guncellenme: new Date().toISOString(),
    sonDonem: sonVeri.donem,
    sonEtiket: sonVeri.etiket,
    sonNetAkimMilyonUsd: sonVeri.netAkim,
    sonToplamStokMilyonUsd: sonVeri.stok,
    sonTcmbMenkulStokMilyonUsd: sonVeri.tcmbStok,
    alimDonemi: alimDonemiOzeti(seri),
    seri,
  };

  mkdirSync(dirname(HEDEF_JSON), { recursive: true });
  writeFileSync(HEDEF_JSON, JSON.stringify(ozet, null, 2), 'utf-8');
  console.log(`✓ Veri kaydedildi: ${HEDEF_JSON}`);

  mkdirSync(dirname(HEDEF_SVG), { recursive: true });
  const svgContent = svgUret(seri);
  writeFileSync(HEDEF_SVG, svgContent, 'utf-8');
  console.log(`✓ SVG Grafik kaydedildi: ${HEDEF_SVG}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('Hata:', err);
    process.exit(1);
  });
}
