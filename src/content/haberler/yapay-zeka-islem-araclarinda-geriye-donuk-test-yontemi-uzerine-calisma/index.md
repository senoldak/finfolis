---
title: "Yapay zekâ işlem araçlarında geriye dönük test yöntemi üzerine çalışma"
description: "Everesteer tarafından yapılan bir araştırmada, yapay zekâ tabanlı işlem araçlarının performans testlerinde verilerin birbirine karışabildiği tespit edildi. Bu durum, modellerin başarı skorlarının olduğundan yüksek görünmesine yol açıyor."
date: 2026-12-02T00:50:25.000Z
category: "borsa"
tur: "haber"
uretim: "bot"
kaynaklar: []
kaynakIzi: "v1.LKfmgYV1kmkZ8KnR.y9szn4WEEcf9A0UDVDDoxATjnWCzOxxreJ+OjDc4BE66BYKFzZR+Hp8vkc53CXmCAo+jfYRbf1S0cG71OGARi2IYukNglCQjBDOe9fp2iTGHF/GyKB0+OUyBxGaNUtBtB8IS/FfgtRTboH4hD48rywwUhzXtIGfXksD7x0/UwIOz07Q4bmBWy0mXrp/F3CnjvM6Y9CPNRDpouOD64Ql7"
rakamlar:
  - etiket: "Simüle kıyaslama artışı"
    deger: "yüzde 94,6"
  - etiket: "En iyi ajan artışı"
    deger: "yüzde 75,6"
  - etiket: "Medyan ajan artışı"
    deger: "yüzde 33"
  - etiket: "Skor farkı (rastgele)"
    deger: "0,2"
tablo: {"baslik":"New York hackathon sanal bakiye artışları","sutunlar":["Model","Bakiye Artışı"],"satirlar":[["Everesteer kıyaslama","yüzde 94,6"],["En iyi yapay zekâ aracı","yüzde 75,6"],["Medyan yapay zekâ aracı","yüzde 33"]]}
why_matters: "Everesteer'e göre, yapay zekâ modellerinin performans testlerindeki bu durum, modellerin başarısının olduğundan yüksek görünmesine ve yatırımcıların hatalı verilere dayanmasına yol açabilir."
key_points:
  - "Everesteer'in simüle edilmiş kıyaslama modeli, New York'taki hackathon etkinliğinde yüzde 94,6 bakiye artışı sağladı."
  - "Rastgele seçilen doğrulama günlerinde, 28 çalışmanın 26'sında skorlar 0,2 puanın üzerinde yüksek çıktı."
  - "Boşluk kuralı uygulanan testlerde, hiçbir model skorunu 0,049 puandan fazla abartmadı."
cover: kapak.png
coverAlt: "Simüle kıyaslama artışı %94,6"
coverSitede: false
---

Everesteer, 27 Kasım 2026 tarihli bir ön baskı raporunda, yapay zekâ tabanlı işlem araçlarının performansını ölçmek için kullanılan geriye dönük test yöntemlerine ilişkin bulgularını paylaştı. Şirketin raporuna göre, eğitim ve doğrulama süreçlerinde kullanılan verilerin birbirine karışması, tahmin skorlarının gerçeğin üzerinde çıkmasına yol açıyor. Everesteer, şişirilmiş doğrulama skorlarını veri sızıntısına bağladı. Araştırmacılar, birbirine yakın işlem günlerinin benzer girdilere ve 20 günlük getiri pencerelerine sahip olduğunu belirtti. Bu nedenle, rastgele seçilen doğrulama günlerinde, modelin eğitim aşamasında gördüğü fiyat hareketlerinin test aşamasında da kullanılabildiği ifade edildi.

Everesteer araştırmacıları tarafından yürütülen bir çalışmada, eğitim verileri ile doğrulama günlerinin rastgele seçildiği 28 çalışmanın 26'sında, modellerin skorları özel test sonuçlarının 0,2 puan üzerinde çıktı. Şirket, eğitim ve doğrulama günleri arasında yeterli bir boşluk bırakılmasının, aynı fiyat hareketlerinin her iki dönemde de yer almasını engellediğini belirtti. Belirli bir boşluk kuralı uygulanan testlerde, hiçbir modelin skorunu 0,049 puandan fazla abartmadığı gözlemlendi.

Everesteer, kendi geliştirdiği kıyaslama platformunda ve New York'taki bir hackathon etkinliğinde yapay zekâ araçlarını kontrollü testlere tabi tuttu. Bu testlerde hiçbir yapay zekâ aracı, şirketin kendi kıyaslama modelinden daha iyi performans gösteremedi. New York'taki etkinlikte, Everesteer'in simüle edilmiş kıyaslama modelinin sanal bakiyesi yüzde 94,6 artarken, en iyi yapay zekâ aracının bakiyesi yüzde 75,6, medyan performans gösteren aracın bakiyesi ise yüzde 33 arttı.
