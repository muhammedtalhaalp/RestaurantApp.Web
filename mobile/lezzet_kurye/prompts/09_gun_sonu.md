# 09 – Gün Sonu

**Amaç:** Admin'e seçilen günün satışını, ödeme türlerini, kasasını, iade ve iptallerini salt okunur göstermek.

**Bağlam:** P‑8.2 ReportService, P‑8.3 rapor parçaları. Web "Gün Sonu" sayfasının kullandığı
`/DailyReport/GetReport` ve `GetMonth` kullanılır. Günün sınırı restoranın gün sonu ayarına göredir; "bugün"ü
sunucu söyler. Kasa hesabı sunucudadır.

## Promptlar

### P‑9.1 – Servis ve modeller
```text
ReportService.fetchDay(day): GET /DailyReport/GetReport?date=YYYY-MM-DD (day null ise sunucunun
bugünü) → DayReport. fetchMonth(month): GET /DailyReport/GetMonth?month=YYYY-MM → MonthSummary.
DayReport: tarih, bugün mü, aralık türü (acik / sabit / kapanis / takvim) ve saatleri, satış,
sipariş, ortalama adisyon, ödeme türleri, ödenmemiş, indirim ve ikram toplamı, kasada alınan nakit,
kuryelerden teslim alınan, olması gereken, kuryede kalan, iadeler ve iptaller, DayClosing (kim,
ne zaman, açılış parası, olması gereken, sayılan, fark, not, kapanıştan sonra değişti mi).
```

### P‑9.2 – Gün sonu ekranı
```text
lib/screens/admin/day_end_screen.dart: "Gün Sonu".
Üstte DayBar (önceki/sonraki gün; tarihe dokununca MonthDaysSheet; bugünden ileri gidilmez).
Günün durumu kartı: kapatıldıysa kim ve ne zaman (düzeltildiyse "Düzeltildi: …"); açık günde
"Gün açık · Kasa sayımı ve gün kapatma web panelinde yapılır."; sayılmamış geçmiş günde
"Kapatılmadı". Raporun kapsadığı saat aralığı yazar ("<başlangıç> – şimdi"; kapanış yoksa
"Takvim günü gösteriliyor (00:00 – 24:00)").
StatTile: Toplam satış ("İptaller hariç"), Sipariş, Ortalama adisyon. Ödeme türleri; açık sipariş
varsa "n sipariş henüz kapanmadı". "İndirim ve ikram" bölümü (varsa).
Kasa: Açılış parası, Kasada alınan nakit, Kuryelerden teslim alınan, Kasada olması gereken,
(kapanışta) Kapanışta olması gereken, Sayılan nakit, Fark, not. Kuryede kalan nakit ayrı yazar:
"Kuryelerde teslim edilmemiş X var (n sipariş). Kasaya dahil değildir." Kapanıştan sonra
değiştiyse uyarı. İadeler ve İptaller: "#no · sebep", toplam (LimitedList).
Sipariş yoksa "Bu gün sipariş yok." EmptyCard.
Kapatma düğmesi yoktur. Oklara hızlı basınca yalnız son isteğin cevabı yazılır.
```

### P‑9.3 – Ayın günleri
```text
lib/screens/admin/month_days_sheet.dart: showMonthDaysSheet: ay başlığı ve önceki/sonraki ay;
her gün "3 Çarşamba", satış, "n sipariş", kapanış durumu. Güne dokununca o gün seçilir. Ay hızlı
değişince eski cevap yok sayılır.
```

## Kabul Kriterleri
- **AC‑9.1** Kapatılmış bir günün kapanış bilgisi, sayılan nakit ve farkı web'le aynı (AR‑03).
- **AC‑9.2** Bugün açık gün "Gün açık" görünür, kapatma düğmesi yoktur (AR‑04).

## Kapsam Dışı
- Günü kapatma ve kasa sayımı (web'de, Kasiyer/Admin).
- Web'deki personel kırılımı, sipariş listesi ve işlem kaydı tablosu.

## Çıktılar
`lib/services/report_service.dart`, `lib/models/report_models.dart`, `lib/screens/admin/day_end_screen.dart`,
`lib/screens/admin/month_days_sheet.dart`
