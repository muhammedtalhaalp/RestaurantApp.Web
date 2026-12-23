# Modül: Garson

## 1. Amaç ve gereksinimler
Garsonun masaları görmesi, sipariş vermesi ve hazır siparişleri servis etmesi.
TBL-01, TBL-02, ORD-01…03, NTF-02.

## 2. Ekranlar

| # | Ekran | Dosya | İçerik |
|---|---|---|---|
| 8 | Garson ana ekranı | `screens/waiter/waiter_home_screen.dart` | İki sekme (Masalar, Hazır), bildirim zili, profil düğmesi; 30 sn'de bir ve bildirim gelince yenilenir. "Hazır" sekmesinde geri tuşu Masalar'a döner |
| 9 | Masalar | `screens/waiter/tables_tab.dart` | Dolu / Boş sayıları (dokununca yalnız o masalar; tekrar dokununca hepsi; sayılar seçili bölümün), bölüm çipleri, masa kartları (boş/dolu, tutar) |
| 10 | Masa detayı | `screens/waiter/table_detail_screen.dart` | Kalemler ve mutfak durumu (hazırlanıyor / hazır / servis edildi), "Servis ettim", "Sipariş ekle" |
| 11 | Menü ve sepet | `screens/waiter/menu_screen.dart` | Kategoriler, ürünler, adet, sipariş notu, "Mutfağa gönder" |
| 12 | Hazır siparişler | `screens/waiter/ready_orders_tab.dart` | Mutfaktan çıkmış, servis bekleyen kalemler |

## 3. Uç noktalar
`/Order/GetTables`, `/Admin/GetActiveOrderByTableId?tableId=`, `/Category/GetCategories`,
`/Order/GetProducts`, `/Order/CreateOrder` (JSON: `TableId`, `OrderType: "Masa"`, `OrderNote`, ürünler ve
adetler), `/Admin/GetPendingDeliveryOrders`, `/Admin/GetOrderDetails?orderId=`, `/Order/ApproveOrderDelivery`
(form: `orderId`). Hepsi web POS ve sipariş takibiyle aynıdır.

## 4. İş kuralları
- **Sunucuda:** fiyat veritabanından alınır; bir satır en çok 999 adet; satışa kapalı ürün reddedilir; masada
  açık sipariş varsa kalemler ona eklenir; paket siparişler "servis ettim" ile kapatılamaz; mutfak durumu
  `AppOrderDetails.ReturnReason` alanından okunur (`null` hazırlanıyor, `Hazır`, `Servis Edildi`).
- **Mobilde:** sipariş notu kalem başına değil siparişin tamamı için tektir (web ile aynı karar); ikram,
  indirim, iade ve ödeme mobilde yoktur (kasada yapılır); bağlantı koparsa eski veri `ConnectionWarning` ile
  gösterilir.

## 5. Dosyalar
`services/waiter_service.dart`, `models/waiter_models.dart`, `screens/waiter/*`, `widgets/feedback.dart`.

## 6. Test senaryoları

| No | Senaryo | Beklenen |
|---|---|---|
| GA-01 | Bölüm çipine dokunma | Yalnız o bölümün masaları |
| GA-02 | Boş masaya 2 ürün ekleyip gönderme | Masa dolu olur, mutfak ekranında sipariş görünür, tutar sunucu fiyatıyla |
| GA-03 | Dolu masaya ürün ekleme | Aynı siparişe eklenir, yeni sipariş açılmaz |
| GA-04 | Mutfak kalemi hazır işaretler | Garsona bildirim; Hazır sekmesinde kalem; masa detayında "hazır" |
| GA-05 | "Servis ettim" | Kalem "servis edildi" olur, Hazır listesinden düşer |
| GA-06 | Web'de satışa kapatılmış ürünü sepette gönderme | Sunucunun mesajı gösterilir, sipariş oluşmaz |
| GA-07 | İnternet kesikken yenileme | Eski liste yerinde, üstünde bağlantı uyarısı |

Gerçek telefonda 23 Aralık tam testinde denenenler: GA-02, GA-03, GA-04, GA-05; ayrıca Dolu / Boş süzgeci, menüde
Türkçe harfsiz arama ("kofte") ve satışa kapalı üründe "Tükendi". Sipariş web'in mutfak ekranına (`GetActiveOrders`)
düştü, mutfak "hazır" deyince telefona bildirim geldi.
