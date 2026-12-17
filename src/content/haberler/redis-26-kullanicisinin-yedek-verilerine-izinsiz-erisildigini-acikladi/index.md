---
title: "Redis 26 kullanıcısının yedek verilerine izinsiz erişildiğini açıkladı"
description: "Saldırganlar kimlik bilgilerini çalarak GitHub depolarına kötü amaçlı iş akışları yerleştirdi. Olay 16 Aralık 2026 tarihinde kamuoyuna duyuruldu."
date: 2026-12-17T04:58:54.000Z
category: "borsa"
tur: "haber"
uretim: "bot"
kaynaklar: []
kaynakIzi: "v1.oxdddthjVXhdPl+Q.oAYfAS/BDkeWXa43ehYbyTMz+KM8PcGdpfXnxPRF1+TRqC0E1MwMvnCdqgvc6v1TiRmq+WVL4QB8yOKhmrQRQWvDVvaFJ6WtyOFjraQlNuFvjA8I7CQ8wunIQpKEg0/IukveGDvjkYp5i3M3PBGR16Mjtcj8M+Je"
rakamlar:
  - etiket: "Kullanıcı sayısı"
    deger: "26"
  - etiket: "Veri boyutu"
    deger: "8,4 MB"
why_matters: "Saldırı, şirketlerin üçüncü taraf yazılım araçları ve tedarik zinciri güvenliğinin müşteri verilerini korumadaki kritik rolünü gösteriyor."
key_points:
  - "Redis 26 kullanıcısının yedek verilerine erişildiğini açıkladı"
  - "Saldırı 13 Aralık tarihinde üçüncü taraf bir test aracı üzerinden başladı"
  - "Erişilen yedek veri miktarı 8,4 MB olarak açıklandı"
cover: kapak.png
coverAlt: "Kullanıcı sayısı 26"
coverSitede: false
---

Bellek içi veri deposunu geliştiren şirket Redis, saldırganların 26 kullanıcıya ait yedek verilere eriştiğini bildirdi. Şirketin bilgi güvenliği baş yöneticisi Riaz Lakhani tarafından kaleme alınan olay raporuna göre, izinsiz erişim 13 Aralık tarihinde şirketin yazılım test sonuçlarını yönetmek için kullandığı üçüncü taraf bir araçta başladı. Saldırgan buradan kimlik bilgilerini elde ederek Redis kod depolarına kötü amaçlı iş akışları ekledi. Söz konusu iş akışları 14 Aralık tarihinde 18:45 ile 19:00 UTC saatleri arasında 15 dakikalık bir süre içinde yüklendi. RediSearch ve RedisTimeSeries dahil olmak üzere hem halka açık hem de dahili dokuz depo etkilendi. Saldırgan daha sonra müşteri verilerine ulaştı ve üçüncü taraf hizmetler aracılığıyla yönetilen altyapıda saklanan 26 giriş seviyesi müşteri veritabanından çekilen 8,4 MB boyutundaki yedek veriye erişildi.

Saldırganın paketlerde veya sürümlerde herhangi bir değişiklik yaptığına dair kanıt bulunamadı. Şirket, tehlikeye atılan GitHub belirteçlerini iptal etti ve Açık Kaynak imza anahtarını yeniledi. Aikido ve StepSecurity güvenlik firmalarından araştırmacılar olayı bağımsız olarak inceledi ve müdahale edilmeden önce sürekli entegrasyon ve sürekli dağıtım sırlarına ulaşılabileceğine işaret etti. Redis ise tüm etkilenen 26 müşteriyle doğrudan iletişime geçildiğini bildirdi.

Saldırganlar doğrudan Redis'in çekirdek sistemlerine sızmadı, bunun yerine test sonuçları için kullanılan çevre birimi hizmeti üzerinden içeri girdi. Lakhani'nin açıklamasına göre olay 16 Aralık 2026 tarihinde kamuoyuna açıklandı ve sonraki süreçte anahtarlar Linux dağıtım formatları için ayrıldı.
