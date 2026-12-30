import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// 1. Read EVDS key
export function evdsAnahtariAl() {
  let key = process.env.EVDS_API_KEY;
  if (!key) {
    try {
      const configPath = resolve(homedir(), '.evds-mcp.json');
      const conf = JSON.parse(readFileSync(configPath, 'utf8').replace(/^\uFEFF+/, ''));
      key = conf.api_key;
    } catch {}
  }
  return key ? String(key).replace(/^[\uFEFF\s]+|[\uFEFF\s]+$/g, '') : null;
}

export function formatTarihEvds(d = new Date()) {
  const gun = String(d.getDate()).padStart(2, '0');
  const ay = String(d.getMonth() + 1).padStart(2, '0');
  const yil = d.getFullYear();
  return `${gun}-${ay}-${yil}`;
}

async function fetchEvds(series, start = '01-01-2004', end = formatTarihEvds()) {
  const apiKey = evdsAnahtariAl();
  if (!apiKey) throw new Error('EVDS API anahtarı bulunamadı (~/.evds-mcp.json veya EVDS_API_KEY)');
  const url = `https://evds3.tcmb.gov.tr/igmevdsms-dis/series=${series}&startDate=${start}&endDate=${end}&type=json`;
  const res = await fetch(url, { headers: { key: apiKey }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`EVDS error ${res.status} for ${series}`);
  const data = await res.json();
  return data.items || [];
}

// 2. Fetch BIST 100 from Yahoo Finance
async function fetchBist100() {
  const url = 'https://query1.finance.yahoo.com/v8/finance/chart/XU100.IS?range=25y&interval=1mo';
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30_000) });
  const data = await res.json();
  const quote = data.chart.result[0];
  const timestamps = quote.timestamp;
  const closes = quote.indicators.quote[0].close;
  
  const map = {};
  for (let i = 0; i < timestamps.length; i++) {
    const c = closes[i];
    if (c !== null && c !== undefined) {
      const dt = new Date(timestamps[i] * 1000);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      map[ym] = c;
    }
  }
  return map;
}

const TR_MONTHS = {
  '01': 'Ocak', '02': 'Şubat', '03': 'Mart', '04': 'Nisan',
  '05': 'Mayıs', '06': 'Haziran', '07': 'Temmuz', '08': 'Ağustos',
  '09': 'Eylül', '10': 'Ekim', '11': 'Kasım', '12': 'Aralık'
};

const TARIHSEL_OLAYLAR = {
  '2006-05': 'Gelişmekte olan piyasalar dalgalanması ve kur şoku',
  '2006-06': '2006 kur şoku sonrası faiz artışları',
  '2008-04': 'AK Parti kapatma davası süreci ve küresel kredi daralması',
  '2008-09': 'Lehman Brothers iflası ve Küresel Finans Krizi başlangıcı',
  '2008-10': 'Küresel Finans Krizi panik dönemi ve piyasa çöküşü',
  '2008-11': 'Küresel resesyon derinleşmesi ve küresel teşvik paketleri',
  '2009-01': 'Küresel sanayi üretimi dip seviyesi',
  '2018-08': 'Rahip Brunson krizi ve tarihi döviz kuru şoku',
  '2018-09': 'TCMB 625 baz puan faiz artırımı ve kur dengelenmesi',
  '2019-04': 'İstanbul yerel seçimleri iptal kararı belirsizliği',
  '2019-05': 'İstanbul seçim tekrarı süreci ve döviz volatilitesi',
  '2020-04': 'COVID-19 pandemi kapanmaları ve küresel ekonomik durma',
  '2020-05': 'Pandemi kısıtlamaları ve kademeli normalleşme',
  '2021-03': 'TCMB Başkanı Naci Ağbal görevden alma şoku',
  '2021-04': 'Merkez Bankası yönetim değişimi sonrası güven kaybı',
  '2021-11': 'Politika faizi indirimleri ve enflasyonist kur yükselişi',
  '2021-12': 'Dolar/TL 18 seviyesi ve KKM (Kur Korumalı Mevduat) ilanı',
  '2022-04': 'Rusya-Ukrayna savaşı sonrası küresel emtia şoku',
  '2022-07': 'Küresel resesyon endişeleri ve yurt içi enflasyonist ralli',
  '2023-06': '2023 genel seçimleri sonrası ortodoks politikaya geçiş',
  '2023-07': 'Vergi artışları (KDV, ÖTV) ve döviz kuru devalüasyonu',
  '2023-08': 'TCMB 750 baz puan faiz artırımı ve tüketici güveni çöküşü',
  '2024-09': 'Sıkı para politikası ve iç talepte belirgin yavaşlama',
  '2026-10': 'Dezenflasyon süreci ve yüksek reel faiz ortamı'
};

function formatLabel(ym) {
  const [y, m] = ym.split('-');
  return `${TR_MONTHS[m]} '${y.slice(2)}`;
}

async function run() {
  console.log('1. BIST 100 verisi çekiliyor...');
  const bist = await fetchBist100();

  console.log('2. EVDS serileri çekiliyor...');
  const bugun = formatTarihEvds();
  const tgeArc = await fetchEvds('TP.TG.EN', '01-01-2004', '31-12-2012');
  const tgeCur = await fetchEvds('TP.TG2.Y01', '01-01-2012', bugun);
  const rkgeItems = await fetchEvds('TP.GY1.N2.MA', '01-01-2005', bugun);
  const sanayiItems = await fetchEvds('TP.TSANAYMT2021.BCD', '01-01-2005', bugun);
  const rekItems = await fetchEvds('TP.RK.T1.Y', '01-01-2004', bugun);

  function parseSeries(items, keyName) {
    const map = {};
    for (const it of items) {
      const val = it[keyName];
      if (val !== null && val !== undefined) {
        const parts = it.Tarih.split('-');
        const ym = `${String(parts[0]).padStart(4, '0')}-${String(parts[1]).padStart(2, '0')}`;
        map[ym] = parseFloat(val);
      }
    }
    return map;
  }

  const tgeMap = parseSeries(tgeArc, 'TP_TG_EN');
  const tgeCurMap = parseSeries(tgeCur, 'TP_TG2_Y01');
  for (const [ym, v] of Object.entries(tgeCurMap)) {
    tgeMap[ym] = v;
  }

  const rkgeMap = parseSeries(rkgeItems, 'TP_GY1_N2_MA');
  const sanayiMap = parseSeries(sanayiItems, 'TP_TSANAYMT2021_BCD');
  const rekMap = parseSeries(rekItems, 'TP_RK_T1_Y');

  function buildShockTable(dataMap, metricName, unit = 'puan', sortMode = 'diff') {
    const dates = Object.keys(dataMap).sort();
    const rows = [];

    for (let i = 1; i < dates.length; i++) {
      const ym = dates[i];
      const prevYm = dates[i - 1];

      const val = dataMap[ym];
      const prevVal = dataMap[prevYm];
      const diff = val - prevVal;
      const pct = ((val - prevVal) / prevVal) * 100;

      const cCurr = bist[ym];
      const cPrev = bist[prevYm];

      let sameRet = null;
      if (cCurr && cPrev) {
        sameRet = Math.round(((cCurr - cPrev) / cPrev) * 1000) / 10;
      }

      let nextRet = null;
      if (i + 1 < dates.length) {
        const nextYm = dates[i + 1];
        const cNext = bist[nextYm];
        if (cNext && cCurr) {
          nextRet = Math.round(((cNext - cCurr) / cCurr) * 1000) / 10;
        }
      }

      let ret3m = null;
      if (i + 3 < dates.length) {
        const ym3 = dates[i + 3];
        const c3 = bist[ym3];
        if (c3 && cCurr) {
          ret3m = Math.round(((c3 - cCurr) / cCurr) * 1000) / 10;
        }
      }

      let ret6m = null;
      if (i + 6 < dates.length) {
        const ym6 = dates[i + 6];
        const c6 = bist[ym6];
        if (c6 && cCurr) {
          ret6m = Math.round(((c6 - cCurr) / cCurr) * 1000) / 10;
        }
      }

      rows.push({
        ym,
        label: formatLabel(ym),
        olay: TARIHSEL_OLAYLAR[ym] || `${formatLabel(ym)} dönemi piyasa dalgalanması`,
        val: Math.round(val * 100) / 100,
        diff: Math.round(diff * 100) / 100,
        pct: Math.round(pct * 100) / 100,
        sameRet,
        nextRet,
        ret3m,
        ret6m
      });
    }

    if (sortMode === 'diff') {
      rows.sort((a, b) => a.diff - b.diff);
    } else {
      rows.sort((a, b) => a.pct - b.pct);
    }

    const top10 = rows.slice(0, 10);
    const validSame = top10.filter(r => r.sameRet !== null);
    const positiveSameCount = validSame.filter(r => r.sameRet > 0).length;
    const positiveSameRatio = Math.round((positiveSameCount / validSame.length) * 100);

    const validNext = top10.filter(r => r.nextRet !== null);
    const positiveNextCount = validNext.filter(r => r.nextRet > 0).length;
    const positiveNextRatio = Math.round((positiveNextCount / validNext.length) * 100);

    const valid3m = top10.filter(r => r.ret3m !== null);
    const positive3mCount = valid3m.filter(r => r.ret3m > 0).length;
    const positive3mRatio = valid3m.length ? Math.round((positive3mCount / valid3m.length) * 100) : 0;

    const avgSame = validSame.length ? Math.round((validSame.reduce((acc, r) => acc + r.sameRet, 0) / validSame.length) * 10) / 10 : 0;
    const avgNext = validNext.length ? Math.round((validNext.reduce((acc, r) => acc + r.nextRet, 0) / validNext.length) * 10) / 10 : 0;
    const avg3m = valid3m.length ? Math.round((valid3m.reduce((acc, r) => acc + r.ret3m, 0) / valid3m.length) * 10) / 10 : 0;

    return {
      top10,
      istatistik: {
        ayniAyPozitifOrani: positiveSameRatio,
        sonrakiAyPozitifOrani: positiveNextRatio,
        sonraki3AyPozitifOrani: positive3mRatio,
        ortalamaAyniAyGetiri: avgSame,
        ortalamaSonrakiAyGetiri: avgNext,
        ortalama3AyGetiri: avg3m
      }
    };
  }

  console.log('3. Şok tabloları hesaplanıyor...');
  const sonuclar = {
    guncelleme: new Date().toISOString(),
    gostergeler: {
      tge: {
        id: 'tge',
        ad: 'Tüketici Güven Endeksi (TGE)',
        kisaAd: 'Tüketici Güveni',
        kaynak: 'TÜİK & TCMB',
        seriKod: 'TP.TG2.Y01 / TP.TG.EN',
        birim: 'puan',
        aciklama: 'Hanehalkının mevcut ve gelecek 12 aylık maddi durum ile genel ekonomik gidişata yönelik beklentilerini ölçer.',
        ...buildShockTable(tgeMap, 'TGE', 'puan', 'diff')
      },
      rkge: {
        id: 'rkge',
        ad: 'Reel Kesim Güven Endeksi (RKGE)',
        kisaAd: 'Reel Kesim',
        kaynak: 'TCMB',
        seriKod: 'TP.GY1.N2.MA',
        birim: 'puan',
        aciklama: 'İmalat sanayi yöneticilerinin sipariş, üretim, istihdam ve yatırım beklentilerini ölçen mevsimsellikten arındırılmış gösterge.',
        ...buildShockTable(rkgeMap, 'RKGE', 'puan', 'diff')
      },
      sanayi: {
        id: 'sanayi',
        ad: 'Sanayi Üretim Endeksi (SÜE)',
        kisaAd: 'Sanayi Üretimi',
        kaynak: 'TÜİK',
        seriKod: 'TP.TSANAYMT2021.BCD',
        birim: '%',
        aciklama: 'Madencilik, imalat ve enerji sektörlerinin reel fiziki üretim çıktısını gösteren mevsim ve takvimden arındırılmış endeks.',
        ...buildShockTable(sanayiMap, 'Sanayi', '%', 'pct')
      },
      rek: {
        id: 'rek',
        ad: 'Reel Efektif Döviz Kuru (REK)',
        kisaAd: 'Reel Döviz Kuru',
        kaynak: 'TCMB',
        seriKod: 'TP.RK.T1.Y',
        birim: '%',
        aciklama: 'Türk lirasının ticaret ortağı ülkelerin para birimlerine göre TÜFE bazlı reel değerini ölçen endeks.',
        ...buildShockTable(rekMap, 'REK', '%', 'pct')
      }
    }
  };

  const outPath = fileURLToPath(new URL('../src/data/makro-soklar.json', import.meta.url));
  writeFileSync(outPath, JSON.stringify(sonuclar, null, 2), 'utf8');
  console.log('4. Başarıyla kaydedildi:', outPath);
}

run().catch(err => {
  console.error('Hata:', err);
  process.exit(1);
});
