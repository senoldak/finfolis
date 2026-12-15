---
title: "Ledger Bitcoin Taproot açığını rastgelelik hatasına bağladı"
description: "Donanım cüzdan üreticisi Ledger, işletim sistemindeki rastgele sayı üreten bir fonksiyondaki hata nedeniyle sekiz uygulamanın etkilendiğini açıkladı. 15 Aralık 2026 tarihinde yayımlanan teknik rapora göre gizli kurtarma ifadeleri bu durumdan etkilenmedi."
date: 2026-12-15T15:54:09.000Z
category: "kripto"
tur: "haber"
uretim: "bot"
kaynaklar: []
kaynakIzi: "v1.Mgzm13tqZfpAlL98.vs+49KStbc5NgcBKhT0EpqeTuGav054wopEV3FMg+iFpmqGm+2SZIwUkMVGadYY42H7zQRZFLUxWsuOVasvUkdBqxq+YEk00oE75wXegOEE1JzmrrJ08jcBp1CmGCcFzLszRXCcHocy0FBP+950pQkGUOpA2bI2gOQJfd/iSIR9nq0IdRuqNHoIQ8TeCbsyrA78="
rakamlar:
  - etiket: "Galaxy Research Tahmini"
    deger: "1.211 BTC"
  - etiket: "Etkilenen Adres"
    deger: "52.000"
  - etiket: "Boşaltılan Adres"
    deger: "22"
sirada:
  tarih: "15 Aralık 2026"
  olay: "Ledger tarafından teknik rapor yayımlandı"
why_matters: "Donanım cüzdanlarındaki bir işletim sistemi hatası, kullanıcıların özel anahtarlarının sızmasına yol açabileceği için teknik bir risk oluşturmaktadır."
key_points:
  - "Hata, Bitcoin Taproot dahil olmak üzere sekiz uygulamayı etkiledi."
  - "Ledger, 11 Aralık 2026 tarihinde yayımlanan güncelleme ile sorunu giderdi."
  - "Galaxy Research, 52.000 adresin ve 1.211 BTC'nin risk altında olabileceğini tahmin etti."
cover: kapak.png
coverAlt: "Küresel · Ledger Bitcoin Taproot açığını rastgelelik hatasına bağladı"
coverSitede: false
---

Donanım cüzdan üreticisi Ledger, bazı Bitcoin Taproot kullanıcılarının özel anahtarlarını açığa çıkaran bir güvenlik kusurunun, işletim sistemindeki bir hatadan kaynaklandığını duyurdu. Şirket tarafından 15 Aralık 2026 tarihinde yayımlanan teknik rapora göre, Ledger işletim sisteminde rastgele sayılar üreten cx_bn_rng() adlı fonksiyonda bir sapma tespit edildi. Bu fonksiyon, 256 bitlik bir değer üretmek için 40 rastgele bayt kullanırken, işlem sırasında bu sayı 64 bayta yuvarlanıyor ve kalan 24 bayt sıfır olarak bırakılıyordu. Bu işlem sonucunda, üretilen değerlerin son altı biti her zaman 000001 şeklinde aynı kalıyordu.

Şirket, bu durumun Schnorr imzalarını kullanan uygulamaları etkilediğini belirtti. Bir nonce, her imza oluşturulurken kullanılan tek seferlik rastgele bir değerdir. Eğer bu değer kısmen tahmin edilebilir olursa, her imza özel anahtar hakkında bilgi sızdırabiliyor. Ledger'ın açıklamasına göre, bu kusurdan etkilenen sekiz uygulama arasında Bitcoin Taproot'un yanı sıra Kaspa, Qtum, Acre, Babylon Vault, Core, Hashi ve Solar yer alıyor. Şirket, gizli kurtarma ifadelerinin ve cihazın donanımsal rastgele sayı üretecinin bu durumdan etkilenmediğini vurguladı. Ayrıca, blokzinciri protokollerinin kendisinde bir sorun yaşanmadığı ifade edildi.

Ledger, söz konusu hatayı 11 Aralık 2026 tarihinde yayımladığı bir işletim sistemi güncellemesiyle giderdiğini bildirdi. Bu güncelleme, Ledger Nano S dahil olmak üzere tüm cihazlar için yayımlanan güncellenmiş uygulamalarla birlikte kullanıma sunuldu. Şirket, artık sayıların tamamının rastgele baytlarla doldurulduğunu belirtti. Sorun ilk olarak, Taproot adreslerinin boşaltıldığını fark eden yazılımcı Robert Clarke'ın bildirimleriyle gündeme gelmişti. Ledger, Clarke'ın raporunu 10 Aralık akşamı aldığını ve ertesi gün hatanın kaynağını bularak düzelttiğini açıkladı. Şirket, bundan sonra rastgele sayı sağlayan her işletim sistemi fonksiyonunda düzenli istatistiksel testler yapacağını ve sonuçları her sürümle birlikte yayımlayacağını duyurdu.

Galaxy Research, söz konusu güvenlik açığının yaklaşık 52.000 Taproot adresini kapsayabileceğini ve toplamda 1.211 BTC'lik bir risk oluşturabileceğini tahmin etti. Araştırma şirketi, bu durumla uyumlu şekilde boşaltılmış 22 adres tespit etti. Ledger, zincir üstü araştırma şirketleriyle iş birliği yaparak etkilenen fonları takip etmeye ve mümkün olan durumlarda dondurmaya çalıştığını belirtti. Ayrıca şirket, Kasım ayında yayımlanan 2.6.0 sürümü numaralı Bitcoin uygulaması güncellemesinin de bu istismar yolunu kapattığını ifade etti.
