# 11 – Satış Tahmini

**Amaç:** Admin'e tahmin gününde beklenen porsiyonları, ciroyu ve malzeme ihtiyacını sade Türkçeyle göstermek.

**Bağlam:** P‑8.2 ReportService. Tahmini sunucudaki `tools/sales-forecast` programı hesaplar ve
`/Forecast/GetLatest` ile verir. Gösterilecek adet, toplamlar ve güvenilirlik `Helpers/ForecastSummary`'den gelir;
mobil hesaplamaz. Tahmin yol göstericidir; stoğu, üretimi ya da fiyatı değiştirmez.

## Promptlar

### P‑11.1 – Servis ve model
```text
ReportService.fetchForecast(): GET /Forecast/GetLatest → SalesForecast? (hiç tahmin yoksa null).
SalesForecast: tarih, eski mi, geçmiş gün sayısı, porsiyon, adet (içecek), tahmini ciro, geçen hafta
aynı günün porsiyonu ve gerçekleşen satış, ürünler (ForecastProduct: ad, kategori, adet, birim
porsiyon/adet, geçen hafta, satışta mı, içecek mi), ForecastTrust (sınama günleri, günlük toplam
sapması, ortalama, oran, içecek sapması), malzeme ihtiyacı (IngredientNeed: ad, miktar, birim,
yaklaşık maliyet; yalnız maliyet kartı olan ürünlerden), kartı olan ürün sayısı.
```

### P‑11.2 – Satış tahmini ekranı
```text
lib/screens/admin/forecast_screen.dart: "Satış Tahmini".
HeroCard: "Yarın · 31.12.2026 Perşembe" (ya da "Bugün · …"), "Yaklaşık n porsiyon", "Ayrıca
yaklaşık n adet içecek ve paketli ürün", "Tahmini ciro" ("İçecekler dahil"), "Geçen hafta aynı
gün" ve varsa "Gerçekleşen satış"; altında "Geçmiş satışlarınıza bakılarak hesaplandı. Kesin
değildir, hazırlık yaparken yol gösterir."
Eski tahminde uyarı: "Bu tahmin eski: en son <tarih> için hesaplandı…".
"Tahmin ne kadar güvenilir?": 21 günden azsa "Henüz ölçülemedi…"; varsa "Son n günde denendiğinde
günün toplamı ortalama x porsiyon şaştı…" ve oran; içecek sapması ayrı cümle.
Ürünler "Yemekler" ve "İçecek ve paketli ürünler" başlıklarıyla ("Beklenen satış, çoktan aza";
"Geçen hafta n"; satışta değilse "· şu an satışta değil"; satış beklenmeyenler tek cümlede).
"Malzeme ihtiyacı" ("Fire dahil"; miktar ve "Yaklaşık … ₺"); kart yoksa web'deki Maliyet
Hesaplama'ya yönlendiren cümle.
Boş durumlar: "Henüz tahmin yok." / "İlk tahmin hazırlanınca burada görünecek."; az veride
"Tahmin için biraz daha satış gerekiyor." ve kaç gün olduğu; hesaplanamayan gün için
"<tarih> günü tahmin edilemedi.".
Yöntem adları, MAE ve %20 hedefi gösterilmez.
```

## Kabul Kriterleri
- **AC‑11.1** Hiç tahmin yoksa nedenini anlatan boş durum (AR‑05).
- **AC‑11.2** Porsiyon, adet, ciro ve güvenilirlik web'deki Satış Tahmini ile aynı (AR‑11).
- **AC‑11.3** Verisi az ya da tahmini eski restoranda nedeni yazar, eski tahmin uyarıyla gösterilir (AR‑12).
- **AC‑11.4** Garson ve kurye token'ı `/Forecast/GetLatest`'te 403 alır (AR‑13).

## Kapsam Dışı
- Tahmini telefonda yeniden hesaplatma.
- Stok ya da sipariş önerisi.

## Çıktılar
`lib/services/report_service.dart`, `lib/models/report_models.dart`, `lib/screens/admin/forecast_screen.dart`
