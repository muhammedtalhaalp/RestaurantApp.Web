# Modül: Admin raporları

## 1. Amaç ve gereksinimler
İşletme sahibinin dükkân dışındayken satış, gün sonu, tahmin ve mutfak bilgilerini okuması. Bütün ekranlar
salt okunurdur; hesaplar sunucuda yapılır, mobil yalnız gösterir (FIN-06, NFR-10).
AUTH-02 (A), AUTH-10 (A), FIN-01…07, EOD-01…04, FCST-01…05, KIT-01…03.

## 2. Ekranlar (`screens/admin/`)

Admin ana ekranı (`admin_home_screen.dart`) şimdilik karşılama, restoran adı ve profil düğmesinden oluşur; tablodaki
özet ve raporlar planlıdır.

| # | Ekran | İçerik |
|---|---|---|
| 15 | Admin ana ekranı | Bugünkü ciro, sipariş sayısı, ortalama adisyon (düne göre değişim); diğer rapor ekranlarına ve Personel'e kartlar; profil düğmesi |
| 16 | Ciro | Bugün / hafta / ay seçimi; toplamlar, ödeme türleri, saatlik grafik, kanal tablosu (brüt, komisyon, net), en çok satan yemekler |
| 17 | Gün sonu | Tarih seçici; satış, ödeme türleri, iade ve iptaller, kasa (açılış, beklenen, sayılan, fark), kuryede kalan nakit; kapanış bilgisi ya da "gün açık" |
| 18 | Satış tahmini | Tahmin günü: beklenen porsiyon, içecek adedi, ciro; ürün listesi (ilk 10, tümünü göster), içecekler ayrı; güvenilirlik etiketi; malzeme ihtiyacı |
| 19 | Mutfak performansı | Bugün / hafta / ay: ortalama hazırlık süresi, sipariş sayısı, ürünlere göre süreler |
| 20 | Mutfak raporu | Tarih seçici; mutfaktan çıkan siparişler, içerikleri, tutarları |

## 3. Uç noktalar (hepsi web'de var; yeni action gerekmez)

| Ekran | Uç nokta | Parametre |
|---|---|---|
| 15, 16 | `/Admin/GetFinancialData` | `period` (web Ciro ve Grafikler sayfasının değerleri) |
| 16 | `/Admin/GetChannelReport` | `period` |
| 17 | `/DailyReport/GetReport`, `/DailyReport/GetMonth` | `date` (YYYY-AA-GG), `month` |
| 18 | `/Forecast/GetLatest` | — |
| 19 | `/Kitchen/GetKitchenPerformanceData` | `filter`: `today` / `week` / `month` |
| 20 | `/Admin/GetKitchenReportByDate` | `reportDate` |

Cevap alanları ekran yazılırken action okunarak `models/report_models.dart`'a çıkarılır ve bu tabloya eklenir.

## 4. İş kuralları
- **Sunucuda:** ciro = sipariş değeri (ödenen + kalan; `TotalAmount` tek başına kalan borçtur), iptaller
  hariç; bir sipariş oluşturulduğu zamanın gününe sayılır; gün sınırı restoranın gün sonu ayarına göredir;
  içecekler ("adetle satılır" kategori) en çok satanlara ve porsiyon sayılarına girmez (FIN-07); tahmin
  sunucudaki araçla üretilir.
- **Mobilde:** hiçbir toplam, yüzde ya da kâr mobilde yeniden hesaplanmaz, cevapta yoksa gösterilmez; para
  `formatMoney`, yemekler "porsiyon", içecekler "adet"; rapor ekranları kendiliğinden yenilenmez, aşağı
  çekilince yenilenir; gün kapatma, ayar değiştirme ve menü işlemleri mobilde yoktur.
- **Yetki:** bu ekranlar yalnız Admin ana ekranından açılır. Mutfak raporu uç noktası yalnız Admin'e açıktır
  (YT-01 çözüldü; sunucu tarafı `tests/api/yetki_testi.py` ile denetlenir).

## 5. Dosyalar (planlı)
`services/report_service.dart`, `models/report_models.dart`, `screens/admin/admin_home_screen.dart`,
`revenue_screen.dart`, `day_end_screen.dart`, `forecast_screen.dart`, `kitchen_performance_screen.dart`,
`kitchen_report_screen.dart`.

## 6. Test senaryoları

| No | Senaryo | Beklenen |
|---|---|---|
| AR-01 | Admin girişi | Admin ana ekranı; değerler web'deki Ciro sayfasıyla aynı |
| AR-02 | Ciro'da "bu hafta" | Toplam, web'de aynı dönemle birebir |
| AR-03 | Gün sonunda kapatılmış bir gün | Kapanış bilgisi, sayılan nakit ve fark web'le aynı |
| AR-04 | Gün sonunda bugün (açık gün) | "Gün açık"; kapat düğmesi yok |
| AR-05 | Tahmin hiç üretilmemiş restoran | Nedenini anlatan boş durum |
| AR-06 | En çok satanlar | İçecek yok |
| AR-07 | Garson token'ıyla `/Admin/GetFinancialData` | 403 |
| AR-08 | Garson token'ıyla `/Admin/GetKitchenReportByDate` | 403 |
