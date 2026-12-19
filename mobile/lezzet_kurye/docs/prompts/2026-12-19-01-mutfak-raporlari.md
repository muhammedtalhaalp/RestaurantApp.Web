# Mutfak Performansı ve Mutfak Raporu

- **Tarih:** 2026-12-19
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** KIT-01…03
- **Referans verilen dokümanlar:** modules/admin-raporlar.md, 05-arayuz-kurallari.md; sunucuda
  `KitchenController.GetKitchenPerformanceData`, `AdminController.GetKitchenReportByDate`

## Komut

```
bugün mobilde adminin mutfak performansı ve mutfak raporu ekranlarını yapalım. modules/admin-raporlar.md'deki 19 ve 20 numaralı ekranlara ve KIT-01…03'e göre git, arayüzde 05-arayuz-kurallari.md'ye uy. sırayla şöyle:

1. önce sunucuda GetKitchenPerformanceData ve GetKitchenReportByDate ne dönüyor ona bak, webdeki iki sayfayı da incele. mobil için yeni endpoint açma, eksik alan varsa ortak action'a ekle.
2. KIT-02 ürünlere göre hazırlık süresi istiyor ama veritabanında sadece siparişin hazır olma saati var, ürünün yok. uydurma bir sayı gösterme, gereksinimi saatlere göre süre ve en çok çıkan yemekler olarak düzelt, nedenini değişiklik tablosuna yaz.
3. performansta hafta 8 gün, ay takvim ayı alıyor, ciro sayfası son 7 ve son 30 gün alıyor. ikisi aynı olsun, webdeki düğme adlarını da ona göre düzelt.
4. en çok çıkan yemeklere iptal edilen siparişler de sayılıyor, onu çıkar.
5. mutfak raporunda iptal edilen sipariş normal sipariş gibi görünüyor ve günün toplamına giriyor. sunucu sipariş durumunu da dönsün, webde de mobilde de iptal diye belli olsun ve toplama girmesin. hazır olma saatini, günün özetini ve sunucunun bugününü de cevaba ekle.
6. mutfak performansı: dönem çipleri, ortalama hazırlık süresi, hazırlanan sipariş ve porsiyon, 15 dakikada çıkanların oranı ve geciken sayısı, saatlere göre ortalama süre grafiği, en çok çıkan yemekler.
7. grafikte sipariş olmayan saat sıfır dakika gibi görünmesin. cirodaki grafiği kopyalama, ikisinin kullanacağı hale getir. dönem çipleri de ortak olsun.
8. mutfak raporu: gün seçimi, özet, altında siparişler. kartta saat, masa ya da paket, ürünler ve tutar olsun. hepsi, masa, paket, iade ve iptal diye süzülebilsin.
9. karta basınca alttan ayrıntı açılsın: sipariş, hazır, servis ve kapanış saatleri, not, ürünler ve fiyatları, iade ya da iptal sebebi. müşterinin adresini gösterme.
10. mutfak raporu takvim gününe göre, gün sonu ise restoranın gün bitişine göre. sayılar farklı çıkabilir, ekranda hangi aralık olduğu yazsın.
11. yükleniyor, hata, eski veri ve sipariş olmayan gün durumlarını unutma, hızlı basınca eski cevap gelmesin.
12. sayıları veritabanından ayrıca alınan toplamlarla karşılaştır, iptalli ve iadeli bir günü de dene. garson token'ı 403 alsın. flutter analyze temiz olsun.
13. dokümanları güncelle, komutun kaydını prompts'a ekle.
```

## Sonuç
**Yeni dosyalar**
- `screens/admin/kitchen_performance_screen.dart`, `kitchen_report_screen.dart`, `kitchen_order_sheet.dart`

**Değişen dosyalar**
- Sunucu: `GetKitchenPerformanceData` son 7 / son 30 günü alır ve iptalleri yemek listesine saymaz.
  `GetKitchenReportByDate` cevabına `date`, `today`, `summary` ve siparişte `status`, `cancelReason`, `readyTime` eklendi.
  `GetFinancialData`'nın en çok satanları da iadeleri saymaz ve 30 günü aynı günden başlatır; yoksa iki ekran aynı yemek
  için farklı porsiyon gösteriyordu.
- Web: Mutfak Raporu'nda iptal etiketi, iptaller toplam dışında, Excel'de "Durum" sütunu; Mutfak Performansı'nda
  düğmeler "Son 7 Gün" ve "Son 30 Gün".
- `widgets/report_widgets.dart`: `PeriodChips`, `TopProductLines` ortak oldu; `RevenueBarChart` → `ReportBarChart`.
- `models/report_models.dart`, `services/report_service.dart`, `core/format.dart` (`formatDecimal`),
  `core/theme.dart` (takvim rengi), `screens/admin/admin_home_screen.dart` (iki kart).

**Kararlar**
- Gün seçimi için Gün Sonu'ndaki ay listesi değil, takvim açılır: o listedeki tutarlar restoranın gün bitişine göredir,
  bu ekranın toplamıyla çelişirdi.
- Süzgeçte yalnız o gün siparişi olan çipler görünür.

## İnceleme ve test
- Gerçek ekranlar geçici bir Flutter testiyle test sunucusuna bağlanarak denendi (390 px; 320 px ve 1,5 kat yazı).
- Son 7 ve son 30 günün sipariş sayısı, ortalama süresi ve geciken sayısı ile 30 günlük yemek listesi veritabanından
  ayrı alınan sayılarla aynı. 1 Aralık (bir iptal, bir iade): 28 sipariş, 15.065,00 ₺; 520,00 ₺'lik iptal toplamda yok.
- Arka arkaya 18 kez önceki güne basıldı, son seçilen günün verisi kaldı. İki bağlantı hatası durumu denendi.
- AR-08: `yetki_testi.py` 213 kontrolün tamamını geçti (Garson ve Kurye iki uç noktada da 403).
- Bulunan sorunlar: büyük yazıda grafiğin saatleri birbirine giriyordu, takvimin zemini uygulamanın renginde değildi.
  Düzeltildi.
- Bir denemede mutfak raporu isteği 15 saniyede cevap alamadı, nedeni bulunamadı. Sonraki dört denemede tekrarlamadı;
  ölçülen cevap süresi 0,04–0,26 saniye. Sipariş olmayan gün ve takvimden
  tarih seçme de denendi.
- Ortak parçalara geçen Ciro ekranı yeniden açıldı. Webdeki iki sayfa tarayıcıda kontrol edildi.
- Telefonda denenmedi. `flutter analyze`: sorun yok.

## Commit
Bu kaydın eklendiği commit: "Mobil: Mutfak Performansı ve Mutfak Raporu"
