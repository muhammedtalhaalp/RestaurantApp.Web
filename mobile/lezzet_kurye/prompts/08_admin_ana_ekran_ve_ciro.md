# 08 – Admin Ana Ekranı ve Ciro

**Amaç:** Admin'e bugünün özetini ve dönem bazında ciro raporunu göstermek.

**Bağlam:** P‑2.3 rapor modelleri, P‑3 ortak parçalar. Web "Ciro ve Grafikler" sayfasının kullandığı
`/Admin/GetFinancialData` ve `/Admin/GetChannelReport` kullanılır. Ciro = ödenen + kalan (iptaller hariç);
içecekler en çok satanlara girmez. Mobil hiçbir toplamı yeniden hesaplamaz.

## Promptlar

### P‑8.1 – Sunucu: ödeme dağılımı
```text
AdminController.GetChannelReport(period): cevaba payments (nakit, kart, yemek kartı, online,
ödenmemiş) ve totals.averageTicket eklenir. Var olan alanlar değişmez; web sayfası etkilenmez.
```

### P‑8.2 – Rapor servisi
```text
lib/services/report_service.dart: ReportService(ApiClient).
- fetchFinancial(period): GET /Admin/GetFinancialData?period=<daily|weekly|monthly> →
  FinancialSummary (bugün ve dünün aynı saati karşılaştırması, grafik, en çok satanlar).
- fetchChannels(period): GET /Admin/GetChannelReport?period=<today|week|month> → ChannelReport.
- fetchRevenue(period): ikisi aynı anda → RevenueReport.
ReportPeriod enum: today ("Bugün"), week ("Son 7 gün"), month ("Son 30 gün"); her birinin
financialKey ve rangeKey değeri.
```

### P‑8.3 – Rapor parçaları
```text
lib/widgets/report_widgets.dart:
StatTile(label, value, compared, large) + DeltaText (düne göre "+%12,5", yukarı/aşağı ok ve renk),
IconTile, ReportSection(başlık + kart), ReportLine(label, detail, value, bold; "₺" tek başına alt
satıra düşmez), PaymentLines, LimitedList (ilk n satır + "Tümünü göster"), PeriodChips,
TopProductLines, DayBar (önceki/sonraki gün okları, ortada tarih, dokununca seçim; ileri gün yok),
ReportBarChart (paketsiz çubuk grafik: en yüksek çubuk vurgulu, çubuğa dokununca değer altta,
gelmemiş dilimler boş).
```

### P‑8.4 – Admin ana ekranı
```text
lib/screens/admin/admin_home_screen.dart: "Merhaba <ad>", restoran; ProfileButton.
HeroCard içinde StatTile'lar: Bugünkü ciro, Sipariş, Ortalama adisyon (düne göre değişim);
"Karşılaştırma, dünün bu saatine kadar olan satışla yapılır."
"Raporlar" kartları (başlık + kısa açıklama): Ciro ("Ödeme türleri, grafik, satış kanalları"),
Gün Sonu ("Günün satışı, kasa, iade ve iptaller"), Satış Tahmini ("Beklenen satış ve malzeme
ihtiyacı"), Mutfak Performansı ("Hazırlık süreleri ve gecikenler"), Mutfak Raporu ("Günün
siparişleri ve içerikleri"). "Yönetim": Personel ("Ekleme, düzenleme, işten çıkarma"). Admin telefonu bildirime kaydedilmez. Aşağı çekince yenilenir.
```

### P‑8.5 – Ciro ekranı
```text
lib/screens/admin/revenue_screen.dart: "Ciro".
PeriodChips (Bugün / Son 7 gün / Son 30 gün). Toplam ciro (büyük), Sipariş, Ortalama adisyon.
Ödeme türleri (PaymentLines; ödenmemiş varsa ayrı). Satış grafiği (ReportBarChart; başlıkta
hangi dilim olduğu yazar). Satış kanalları: brüt, "Platform komisyonu", "Komisyon sonrası net".
En çok satan yemekler (son 30 gün, içecek yok). Dönem hızlı değişince yalnız son isteğin cevabı
yazılır.
```

## Kabul Kriterleri
- **AC‑8.1** Admin ana ekranındaki değerler web'deki Ciro sayfasıyla aynı (AR‑01).
- **AC‑8.2** "Son 7 gün" toplamı web'deki aynı dönemle birebir (AR‑02).
- **AC‑8.3** En çok satanlarda içecek yok (AR‑06).
- **AC‑8.4** Garson token'ı `/Admin/GetFinancialData`'da 403 alır (AR‑07).
- **AC‑8.5** Süre, yüzde ve miktar biçimleri doğru (OT‑04).

## Kapsam Dışı
- Gün kapatma, fiyat ve menü değişikliği (web'de).
- Excel dışa aktarma.

## Çıktılar
`Controllers/AdminController.cs` (GetChannelReport, sunucu); `lib/services/report_service.dart`,
`lib/widgets/report_widgets.dart`, `lib/screens/admin/admin_home_screen.dart`, `lib/screens/admin/revenue_screen.dart`
