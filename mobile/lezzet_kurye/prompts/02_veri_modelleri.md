# 02 – Veri Modelleri

**Amaç:** Sunucunun JSON cevaplarını tipli, değişmez Dart sınıflarına çevirmek.

**Bağlam:** P‑1.2 ApiClient cevapları `Map<String, dynamic>` döner. Alan adları web sayfalarının kullandığı
action'ların cevabıyla aynıdır. Para alanları `num` gelebilir; `double`'a çevrilir.

## Promptlar

### P‑2.1 – Garson modelleri
```text
lib/models/waiter_models.dart:
- TableInfo: tableId, name, section, isOccupied, remainingAmount (kalan tutar), isPriority (fromJson).
- MenuCategory: categoryId, name. MenuProduct: productId, name, price, categoryId, imageUrl, isAvailable
  (satışta değilse "Tükendi" gösterilir).
- ItemStatus: preparing / ready / served; parse(): ReturnReason null → preparing,
  "Hazır" → ready, "Servis Edildi" → served.
- TableOrderItem (orderId, ürün, adet, birim fiyat, durum), TableOrder (kalemler, kalan tutar);
  sipariş yoksa boş TableOrder döner, hata değildir.
- PendingOrder (hazır bekleyen sipariş, masa adı, saat), OrderDetailItem.
- CartLine(product, quantity) ve Cart: change(product, delta) adedi artırır/azaltır, 0'da
  satırı siler; quantityOf, count, total, lines. Ekrandan bağımsız, test edilebilir.
```

### P‑2.2 – Kurye modelleri
```text
lib/models/courier_models.dart:
- DeliveryStage: kitchen / ready / onTheWay; parse() sunucunun aşama anahtarından.
- OrderItem (ad, adet). CourierOrder: orderId, stage, channel, externalOrderNo, customerName,
  customerPhone, address, latitude/longitude, note, isPriority, paymentPlan (Online / KapidaNakit /
  KapidaKart) ve etiketi, changeFor (para üstü için verilecek), orderValue, dueAmount, bekleme ve
  yolda geçen dakika, kalemler; hasPaymentToCollect (dueAmount > 0; online ödenmişse 0).
- DeliveredOrder, CourierDashboard (bugün teslim sayısı, elimdeki nakit, bugün kart, aktif
  siparişler, bugün teslim edilenler).
- HistoryOrder ve DeliveryHistory (gün, teslimat sayısı, toplam, nakit, kart, online, o günden
  kasaya teslim edilmeyen, elde kalan toplam nakit, siparişler).
```

### P‑2.3 – Rapor modelleri
```text
lib/models/report_models.dart: ReportPeriod (bugün / son 7 gün / son 30 gün; sunucu
anahtarları), ComparedValue (bugün ve dün aynı saat), ChartPoint, TopProduct,
FinancialSummary, ChannelRow (brüt, komisyon, net), PaymentBreakdown (nakit, kart, yemek kartı,
online, ödenmemiş), ChannelReport, RevenueReport, DayClosing, DayLossItem, DayReport,
MonthDay, MonthSummary, KitchenPerformance, KitchenOrderItem, KitchenOrder, KitchenDayReport,
ForecastProduct, ForecastTrust, IngredientNeed, SalesForecast.
Hiçbiri toplam ya da ortalama hesaplamaz; sunucunun verdiği değeri taşır.
```

### P‑2.4 – Personel ve bildirim modelleri
```text
lib/models/staff_models.dart: StaffMember (id, ad soyad, e-posta, rol, isActive, avatar).
lib/models/notification_models.dart: AppNotification (id, type, title, body, orderId, createdDate,
isRead, orderOpen, tableId, tableName, tableSection), NotificationList (today: sunucunun bugünü,
keepDays: saklama günü, items).
```

## Kabul Kriterleri
- **AC‑2.1** Sepet: satır ekleme, adet, tutar, 0'da silme (OT‑18).
- **AC‑2.2** Boş masa hata değil, boş sipariştir (OT‑21).
- **AC‑2.3** Mutfak durumu ReturnReason'dan doğru okunur (OT‑23).
- **AC‑2.4** Online ödenmiş siparişte tahsilat istenmez (OT‑25, KU‑04).
- **AC‑2.5** Geçmiş toplamları ve kasaya teslim sunucudan okunur (OT‑26).
- **AC‑2.6** Bildirimin okunma, açık sipariş ve masa bilgisi okunur (OT‑27).
- **AC‑2.7** Masa durumu "Dolu" dolu sayılır, bölümsüz masa "Salon"dadır (OT‑24).

## Kapsam Dışı
- Modeller veritabanına ya da telefona yazılmaz.

## Çıktılar
`lib/models/waiter_models.dart`, `lib/models/courier_models.dart`, `lib/models/report_models.dart`,
`lib/models/staff_models.dart`, `lib/models/notification_models.dart`
