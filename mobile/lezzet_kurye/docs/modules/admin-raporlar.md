# Modül: Admin raporları

## 1. Amaç ve gereksinimler
İşletme sahibinin dükkân dışındayken satış, gün sonu, tahmin ve mutfak bilgilerini okuması. Bütün ekranlar
salt okunurdur; hesaplar sunucuda yapılır, mobil yalnız gösterir (FIN-06, NFR-10).
AUTH-02 (A), AUTH-10 (A), FIN-01…07, EOD-01…04, FCST-01…05, KIT-01…03.

## 2. Ekranlar (`screens/admin/`)

Bütün ekranlar hazır; her birinin ana ekranda kartı vardır.

| # | Ekran | İçerik |
|---|---|---|
| 15 | Admin ana ekranı | Bugünkü ciro, sipariş sayısı, ortalama adisyon (düne göre değişim); diğer rapor ekranlarına ve Personel'e kartlar; profil düğmesi |
| 16 | Ciro | Bugün / son 7 gün / son 30 gün seçimi; toplam ciro, sipariş sayısı, ortalama adisyon, ödeme türleri, satış grafiği, satış kanalları (brüt, komisyon, net), en çok satan yemekler (her dönemde son 30 gün) |
| 17 | Gün sonu | Önceki / sonraki gün okları; tarihe dokununca ayın günleri (satış, sipariş sayısı, kapanış durumu). Günün durumu: kapatıldı (kim, ne zaman, fark), gün açık ya da kapatılmadı; raporun kapsadığı saat aralığı. Satış, sipariş sayısı, ortalama adisyon, ödeme türleri; kasa (açılış, alınan, kuryeden gelen, olması gereken, sayılan, fark), kuryede kalan nakit; sebebiyle iade ve iptaller (ilk 5), indirim ve ikram toplamı |
| 18 | Satış tahmini | Tahmin günü (Bugün / Yarın, sunucunun gününe göre): beklenen porsiyon, içecek adedi, tahmini ciro, geçen haftanın aynı günü gerçekleşen porsiyon; yemekler (ilk 10, tümünü göster, geçen haftaki satışla), içecekler ayrı ve adet olarak; satış beklenmeyen ürün sayısı; güvenilirlik (yüksek / orta / düşük, sade açıklamayla); malzeme ihtiyacı (miktar, yaklaşık tutar) |
| 19 | Mutfak performansı | Bugün / son 7 gün / son 30 gün: ortalama hazırlık süresi, hazırlanan sipariş ve porsiyon, 15 dakikada çıkanların oranı ve geciken sayısı, saatlere göre ortalama süre, en çok çıkan yemekler |
| 20 | Mutfak raporu | Gün okları, tarihe dokununca takvim; sipariş sayısı ve toplam tutar (iptal hariç); süzgeç: Tümü / Masa / Paket / İade / İptal; sipariş kartları. Karta dokununca: adımların saatleri, not, ürünler ve fiyatları, iade ve iptal sebebi |

## 3. Uç noktalar (hepsi web'de var; yeni action gerekmez)

| Ekran | Uç nokta | Parametre |
|---|---|---|
| 15, 16 | `/Admin/GetFinancialData` | `period`: `daily` / `weekly` / `monthly`; yalnız grafiğin dilimlerini belirler (2 saatlik / son 7 gün / son 6 ay) |
| 16 | `/Admin/GetChannelReport` | `period`: `today` / `week` (son 7 gün) / `month` (son 30 gün) |
| 17 | `/DailyReport/GetReport`, `/DailyReport/GetMonth` | `date` (YYYY-AA-GG), `month` |
| 18 | `/Forecast/GetLatest` | — |
| 19 | `/Kitchen/GetKitchenPerformanceData` | `filter`: `today` / `week` / `month` |
| 20 | `/Admin/GetKitchenReportByDate` | `reportDate` |

**Kullanılan cevap alanları** (`models/report_models.dart`)

| Uç nokta | Alanlar |
|---|---|
| `GetFinancialData` | `todayRevenue`, `todayOrderCount`, `avgOrderAmount`; `comparison` {`revenue`, `orderCount`, `avgOrderAmount`} (dünün aynı saatine kadar); `revenueChart` ve `topProductsChart` {`labels`, `data`} (başlamamış saat `null`) |
| `GetChannelReport` | `totals` {`orderCount`, `gross`, `commission`, `net`, `averageTicket`}; `payments` {`cash`, `card`, `mealCard`, `online`, `unpaid`}; `rows` {`channel`, `label`, `isPlatform`, `orderCount`, `gross`, `commission`, `net`} |
| `GetReport` | `date`, `today`; `period` {`kind`, `start`, `end`, `isOpen`}; `summary` {`grossSales`, `orderCount`, `averageTicket`, `tableOrders`, `deliveryOrders`, `openOrders`}; `payments` (yukarıdakiyle aynı alanlar); `cashDrawer` {`counterCash`, `courierSettledCash`, `courierPendingCash`, `courierPendingCount`, `expectedWithoutOpening`}; `returns` ve `cancellations` {`amount`, `items`}; `actions` {`discountTotal`, `complimentaryTotal`}; `closing` {`openingCash`, `expectedCash`, `countedCash`, `difference`, `note`, `closedBy`, `closedAt`, `updatedAt`, `liveExpectedCash`, `changedSinceClose`} (kapanmadıysa `null`) |
| `GetKitchenPerformanceData` | `data` {`totalOrders`, `totalPortions`, `avgPrepTimeMinutes`, `delayedOrdersCount`, `onTimeSuccessRate`, `chartLabels`, `chartAvgTimes` (siparişi olmayan saat 0 gelir), `topProducts` {`productName`, `totalCount`}} |
| `GetKitchenReportByDate` | `date`, `today`; `summary` {`orderCount`, `tableOrders`, `deliveryOrders`, `cancelledOrders`, `totalAmount`}; `data` {`orderId`, `orderType`, `status`, `cancelReason`, `title`, `orderTime`, `readyTime`, `lastDeliveryTime`, `tableClosedTime`, `orderNote`, `totalAmount`, `items` {`productName`, `quantity`, `unitPrice`, `totalLinePrice`, `isReturned`, `returnReason`}} (olmamış adımın saati `--:--`) |
| `GetLatest` | `data` (hiç tahmin yoksa `null`) {`forecastDate`, `today`, `isStale`, `historyDays`; `summary` {`portions`, `pieces`, `revenue`, `lastWeekPortions`}; `trust` {`key`, `label`, `ratio`, `testDays`, `dayError`, `dayAverage`, `pieceError`, `pieceAverage`} (ölçülemediyse `null`); `forecasts` {`name`, `byPiece`, `isAvailable`, `quantity`, `lastWeekActual`}; `ingredientNeeds` {`name`, `unit`, `quantity`, `cost`}; `recipeProductCount`} |
| `GetMonth` | `totalSales`; `days` {`date`, `orderCount`, `grossSales`, `closed`, `isOpen`, `difference`} |

`payments` ve `averageTicket` Ciro ekran için ortak action'a eklendi; aynı siparişlerden hesaplanır, ödeme türlerinin
toplamı `gross` değerine eşittir.

## 4. İş kuralları
- **Sunucuda:** ciro = sipariş değeri (ödenen + kalan; `TotalAmount` tek başına kalan borçtur), iptaller
  hariç; bir sipariş oluşturulduğu zamanın gününe sayılır; gün sınırı restoranın gün sonu ayarına göredir;
  içecekler ("adetle satılır" kategori) en çok satanlara ve porsiyon sayılarına girmez (FIN-07); tahmin
  sunucudaki araçla üretilir.
- **Gün sonu (sunucuda):** kasada olması gereken = açılış + kuryesiz siparişlerin nakdi + o gün teslim alınan kurye
  nakdi; kuryede kalan nakit kasada sayılmaz. Gösterilen fark kapanış anındaki farktır. `kind` değeri `acik` (son
  kapanıştan şimdiye), `sabit` (her gün aynı saatte biter), `kapanis` (kapanışta saklanan aralık) ya da `takvim`
  (kapatılmamış geçmiş gün) olur. Web'deki personel kırılımı, sipariş listesi ve işlem kaydı mobilde yoktur.
- **Mutfak (sunucuda):** hazırlık süresi siparişin girilmesinden tamamı hazır olana kadardır; ürün bazında süre tutulmaz.
  Süre en fazla 120 dakika sayılır, 15 dakikayı geçen sipariş gecikmiştir. İptaller hiçbir sayıya girmez, raporda
  işaretli görünür. Mutfak raporu takvim gününe göredir (00:00 – 24:00); Gün sonu restoranın gün bitişine göre olduğu
  için toplamlar farklı çıkabilir, ekranda bu yazar. Müşterinin adresi cevapta vardır ama mobilde gösterilmez.
- **Satış tahmini (sunucuda):** gösterilen sayı önerilen yöntemin tam sayıya yuvarlanmış tahminidir. Toplamlar ve
  güvenilirlik `Helpers/ForecastSummary` sınıfında hesaplanır, web ve mobil aynı cevabı gösterir. Güvenilirlik, denenen
  günlerdeki ortalama sapmanın ortalama satışa oranıdır: %10 altı yüksek, %20 altı orta. 21 günden az satışta ölçülmez.
  Malzeme ihtiyacı web sayfasında yoktur, yalnız mobilde gösterilir.
- **Mobilde:** hiçbir toplam, ortalama ya da kâr mobilde yeniden hesaplanmaz, cevapta yoksa gösterilmez (düne göre değişim
  yüzdesi, web'deki gibi sunucunun verdiği iki değerden gösterim sırasında bulunur); para
  `formatMoney`, yemekler "porsiyon", içecekler "adet"; rapor ekranları kendiliğinden yenilenmez, aşağı
  çekilince yenilenir; gün kapatma, ayar değiştirme ve menü işlemleri mobilde yoktur.
- **Yetki:** bu ekranlar yalnız Admin ana ekranından açılır. Mutfak raporu uç noktası yalnız Admin'e açıktır
  (YT-01 çözüldü; sunucu tarafı `tests/api/yetki_testi.py` ile denetlenir).

## 5. Dosyalar
Hazır: `services/report_service.dart`, `models/report_models.dart`, `widgets/report_widgets.dart`,
`screens/admin/admin_home_screen.dart`, `revenue_screen.dart`, `day_end_screen.dart`, `month_days_sheet.dart`,
`kitchen_performance_screen.dart`, `kitchen_report_screen.dart`, `kitchen_order_sheet.dart`, `forecast_screen.dart`.

## 6. Test senaryoları

| No | Senaryo | Beklenen |
|---|---|---|
| AR-01 | Admin girişi | Admin ana ekranı; değerler web'deki Ciro sayfasıyla aynı |
| AR-02 | Ciro'da "Son 7 gün" | Toplam, web'de aynı dönemle birebir |
| AR-03 | Gün sonunda kapatılmış bir gün | Kapanış bilgisi, sayılan nakit ve fark web'le aynı |
| AR-04 | Gün sonunda bugün (açık gün) | "Gün açık"; kapat düğmesi yok |
| AR-05 | Tahmin hiç üretilmemiş restoran | Nedenini anlatan boş durum |
| AR-06 | En çok satanlar | İçecek yok |
| AR-07 | Garson token'ıyla `/Admin/GetFinancialData` | 403 |
| AR-08 | Garson token'ıyla `/Admin/GetKitchenReportByDate` | 403 |
| AR-09 | Mutfak raporunda iptal ve iade olan bir gün | İptal işaretli ve toplam dışında; iade edilen ürünün üstü çizili, sebebi ayrıntıda |
| AR-10 | Mutfak performansında "Son 30 gün" | Sayılar web'deki Mutfak Performansı ile aynı |
| AR-11 | Satış tahmini | Porsiyon, adet, ciro ve güvenilirlik webdeki Satış Tahmini ile aynı |
| AR-12 | Verisi az olan ya da tahmini eski kalmış restoran | Nedeni yazar; eski tahmin uyarıyla gösterilir |
| AR-13 | Garson ve kurye token\'ıyla `/Forecast/GetLatest` | 403 |

Gerçek telefonda 23 Aralık tam testinde denenenler: AR-01, AR-02, AR-03, AR-04, AR-05 (yeni kayıt olan boş
restoranda), AR-10 (bugün), AR-12 (eski tahmin uyarısı). Rakamlar aynı anda sunucudan okunanlarla aynıydı.
