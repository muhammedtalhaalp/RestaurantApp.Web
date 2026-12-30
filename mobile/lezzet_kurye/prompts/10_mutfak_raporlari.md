# 10 – Mutfak Raporları

**Amaç:** Admin'e mutfağın hızını (Mutfak Performansı) ve seçilen günün mutfak siparişlerini (Mutfak Raporu)
salt okunur göstermek.

**Bağlam:** P‑8.2 ReportService, P‑8.3 rapor parçaları. Web'deki aynı adlı sayfaların uç noktaları kullanılır.
Hazırlık süresi siparişin girildiği andan mutfakta hazır olduğu ana kadardır (`ReadyDate`); içecekler porsiyona
ve en çok çıkanlara girmez. Gecikme eşiği 15 dakikadır.

## Promptlar

### P‑10.1 – Servis
```text
ReportService.fetchKitchenPerformance(period): GET /Kitchen/GetKitchenPerformanceData?filter=
<today|week|month> → KitchenPerformance (ortalama dakika, sipariş sayısı, 15 dk'da çıkan oranı,
geciken sipariş sayısı, porsiyon, saatlere göre ortalama, en çok çıkan yemekler).
ReportService.fetchKitchenDay(day): GET /Admin/GetKitchenReportByDate?reportDate=YYYY-MM-DD
(day null ise sunucunun bugünü) → KitchenDayReport (özet, siparişler: masa/paket, adımların
saatleri, not, kalemler, iade ve iptal sebepleri). İptal siparişler listede ama özette değil.
```

### P‑10.2 – Mutfak performansı
```text
lib/screens/admin/kitchen_performance_screen.dart: "Mutfak Performansı".
PeriodChips. HeroCard: "Ortalama hazırlık süresi" ("12,5 dk"; altında "Sipariş girildiğinden
mutfakta hazır olana kadar"), "Hazırlanan sipariş", "15 dakikada çıkan" (%). Geciken varsa
"n sipariş gecikti", yoksa "Geciken sipariş yok".
"Saatlere göre hazırlık süresi" (ReportBarChart, 08:00–24:00; "Siparişin girildiği saate göre
ortalama"; boşsa "08:00 – 24:00 arasında sipariş yok."). "En çok çıkan yemekler" ve
"n porsiyon yemek". Boşsa "Bu dönemde hazırlanan sipariş yok." Hızlı dönem değişiminde
yalnız son cevap yazılır.
```

### P‑10.3 – Mutfak raporu
```text
lib/screens/admin/kitchen_report_screen.dart: "Mutfak Raporu".
DayBar (takvim günü). Özet: Sipariş, Toplam tutar. Süzgeç çipleri sayılarla: Tümü, Masa, Paket,
İade, İptal. Sipariş satırı: masa adı ya da paket, saat, ilk ürünler ve "+n ürün", tutar;
iptal olan işaretli.
lib/screens/admin/kitchen_order_sheet.dart: satıra dokununca alt sayfa: "Sipariş #no", adımların
saatleri (Sipariş girildi, Mutfakta hazır, Masaya servis / Müşteriye teslim, Hesap kapandı),
"Not: …", ürünler ("2× Adana Kebap", "Tanesi …"), iade edilenin üstü çizili ve "İade edildi:
sebep", "İptal edildi: sebep", "Siparişin tutarı".
```

## Kabul Kriterleri
- **AC‑10.1** Garson token'ı `/Admin/GetKitchenReportByDate`'te 403 alır (AR‑08).
- **AC‑10.2** İptal ve iadeli günde iptal işaretli ve toplam dışında, iade edilen ürünün üstü çizili (AR‑09).
- **AC‑10.3** "Son 30 gün" sayıları web'deki Mutfak Performansı ile aynı (AR‑10).

## Kapsam Dışı
- Mutfak ekranı (sipariş hazırlama) mobilde yoktur; web'dedir.
- Hijyen ihlalleri.

## Çıktılar
`lib/services/report_service.dart`, `lib/models/report_models.dart`, `lib/screens/admin/kitchen_performance_screen.dart`,
`lib/screens/admin/kitchen_report_screen.dart`, `lib/screens/admin/kitchen_order_sheet.dart`
