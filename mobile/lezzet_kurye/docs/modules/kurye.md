# Modül: Kurye

## 1. Amaç ve gereksinimler
Kuryenin kendisine atanan paket siparişleri teslim etmesi ve gün içindeki teslimatlarını görmesi.
DLV-01…05, NTF-01.

## 2. Ekranlar

| # | Ekran | Dosya | İçerik | Durum |
|---|---|---|---|---|
| 13 | Teslimatlarım | `screens/deliveries_screen.dart` | Özet (bugün teslim, elimdeki nakit, bugün kart), aktif siparişler (mutfakta / hazır / yolda), harita ve arama, "Yola çıktım", "Teslim ettim" + tahsilat alt sayfası; 45 sn'de bir ve bildirim gelince yenilenir | ✅ |
| 14 | Teslimat geçmişi | `screens/delivery_history_screen.dart` | Teslimatlarım'daki "Geçmiş"ten açılır. Üstte gün seçici (oklar + takvim; bugünü sunucu söyler, ileri gün seçilmez). O günün teslimat sayısı ve toplamı; toplanan nakit, kart, online; kasaya teslim: o günden teslim edilmeyen ve elde kalan toplam nakit. Altta teslimatlar: saat, sipariş no, kanal, müşteri, adres, ödeme, tutar, nakitse "Kasaya verildi / verilmedi". Boş, yükleniyor, hata ve eski veri durumları. | ✅ |

## 3. Uç noktalar
- `/Courier/GetMyOrders` → `data.active`, `data.summary` (`deliveredTodayCount`, `cashOnHand`, `cardToday`),
  `data.recent` (bugünün son 15 teslimatı).
- `/Courier/MarkOutForDelivery` (form: `orderId`), `/Courier/CompleteDelivery` (form: `orderId`,
  `paymentMethod`: `Nakit` | `Kart`).
- `GET /Courier/GetMyHistory?date=yyyy-MM-dd` (2026-12-21; tarih yoksa bugün): `CourierId == kendisi`,
  durum `Tamamlandı`, gün `CompletedDate`'e göre takvim günü. Cevap `{date, today, summary:{count, cash, card,
  online, total, unsettledCash, cashOnHand}, orders:[{orderId, channel, externalOrderNo, customerName, address,
  completedTime, paymentLabel, orderValue, cash, settled, settledTime}]}`. Bütün toplamlar sunucuda; ileri tarih
  ve bozuk tarih reddedilir. Kasaya teslim (`SettleCourier`) web'de kasiyerde kalır.

## 4. İş kuralları
- **Sunucuda (`Helpers/DeliveryWorkflow`, web panosuyla ortak):** yola çıkmak için mutfak tamam olmalı;
  online ödenmiş siparişte tahsilat istenmez; kapıda ödemede tutar nakit ya da karta yazılır; gel-al siparişi
  kuryeye atanamaz.
- **Mobilde:** ödeme yöntemi seçilmeden "Teslim ettim" onaylanmaz; acil siparişler üstte (sunucu sırasıyla).

## 5. Dosyalar
`services/courier_service.dart`, `models/courier_models.dart`, `screens/deliveries_screen.dart`,
`widgets/order_card.dart`, `widgets/complete_delivery_sheet.dart`, `widgets/channel_badge.dart`,
`screens/delivery_history_screen.dart`.

## 6. Test senaryoları

| No | Senaryo | Beklenen | Durum |
|---|---|---|---|
| KU-01 | Kasiyer siparişi kuryeye atar | Kuryeye bildirim; sipariş "mutfakta" listede | ✅ |
| KU-02 | Mutfak hazır etmeden "Yola çıktım" | Düğme yok / sunucu reddeder | ✅ |
| KU-03 | Kapıda nakit teslim | Elimdeki nakit artar; sipariş aktif listeden düşer | ✅ |
| KU-04 | Online ödenmiş sipariş | Tahsilat sorulmadan tamamlanır | ✅ |
| KU-05 | Sipariş iptal edilir | İptal bildirimi; sipariş listeden düşer | ✅ |
| KU-06 | Geçmişte dünü seçme | Dünün teslimatları ve tutarları; başka kuryenin siparişi yok | ✅ |
| KU-07 | Kasiyer kurye kasasını kapatır | Geçmişte "kasaya teslim edilmemiş" 0 ₺ | ✅ |
| KU-08 | Geçmişte ileri tarih ya da garson/Admin hesabıyla çağrı | "İleri bir tarih seçilemez." / 403 | ✅ |

Gerçek telefonda 23 Aralık tam testinde denenenler: KU-01, KU-02 (düğme "Mutfağın hazırlamasını bekleyin"), KU-03,
KU-07; geçmişte o günün toplamları web'deki tutarlarla aynı. Aynı testte üstteki "Elimdeki Nakit" kutusunun adı telefonun
yazı boyutunda kesiliyordu; artık iki satıra iniyor ve üç kutu aynı boyda kalıyor.
