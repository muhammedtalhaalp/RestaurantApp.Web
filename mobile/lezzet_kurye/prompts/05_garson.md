# 05 – Garson

**Amaç:** Garsonun masaları görmesini, masadan sipariş almasını ve hazır yemeği servis ettiğini işaretlemesini sağlamak.

**Bağlam:** P‑1.2 ApiClient, P‑2.1 garson modelleri, P‑3 ortak parçalar. Sipariş web POS'un kullandığı
`/Order/CreateOrder` ile gider; böylece mutfak ekranına aynı şekilde düşer. Fiyat sunucuda veritabanından alınır.

## Promptlar

### P‑5.1 – Garson servisi
```text
lib/services/waiter_service.dart: WaiterService(ApiClient).
- fetchTables(): GET /Order/GetTables → List<TableInfo>.
- fetchTableOrder(tableId): GET /Admin/GetActiveOrderByTableId?tableId= → TableOrder
  (sipariş yoksa boş TableOrder).
- fetchMenu(): GET /Category/GetCategories ve /Order/GetProducts aynı anda; pasif kategoriler
  çıkarılır.
- sendOrder(tableId, lines, note, isPriority): postJson /Order/CreateOrder
  {OrderType:"Masa", TableId, OrderNote, IsPriority, Items:[{ProductId, Quantity}]}. Fiyat
  gönderilmez. Sunucunun mesajını döner.
- fetchPendingOrders(): GET /Admin/GetPendingDeliveryOrders. fetchOrderItems(orderId):
  GET /Admin/GetOrderDetails?orderId=. markServed(orderId): POST /Order/ApproveOrderDelivery.
```

### P‑5.2 – Garson ana ekranı
```text
lib/screens/waiter/waiter_home_screen.dart: WaiterHomeScreen.
Alt gezinme çubuğunda iki sekme: "Masalar" ve "Hazır Siparişler" (hazır sayısı rozetli). Üstte bildirim zili ve
ProfileButton. 30 sn'de bir, uygulama öne gelince ve bildirim gelince yeniler.
"Hazır Siparişler" sekmesinde geri tuşu önce Masalar'a döner (ExitGuard onBack). Bildirime dokunarak
açılırsa (push verisindeki tableId) ilgili masanın ekranı açılır.
```

### P‑5.3 – Masalar
```text
lib/screens/waiter/tables_tab.dart: TablesTab(tables, error, onRefresh, onOpenTable).
Üstte "Dolu" ve "Boş" sayı kutuları: dokununca yalnız o masalar, tekrar dokununca hepsi;
sayılar seçili bölümündür; süzgeç açıkken "Yalnız dolu masalar · Tümünü göster" yazar. Bölüm çipleri
("Hepsi", Salon, Bahçe…; masalardan çıkarılır).
Izgarada masa kartı: ad, bölüm, dolu ise kalan tutar (formatMoney), acil masa işaretli.
Karta dokununca masa detayı.
```

### P‑5.4 – Masa detayı
```text
lib/screens/waiter/table_detail_screen.dart: masadaki ürünler; her satırda "2× Adana Kebap",
fiyat ve mutfak durumu çipi (Hazırlanıyor / Hazır / Servis edildi). Üst kartta kalan tutar,
ürün sayısı ve "Ödeme kasada alınır". Hazır kalem varsa yeşil "Hazır n ürünü servis ettim"
düğmesi (markServed). Altta "Sipariş Ekle" (masa boşsa "Sipariş Al") → MenuScreen. Aşağı çekince yenilenir.
```

### P‑5.5 – Menü ve sepet
```text
lib/screens/waiter/menu_screen.dart: "Sipariş Al".
Arama (searchKey), kategori çipleri, ürün listesi; satışta olmayan üründe "Tükendi" ve +
düğmesi yok. Sepet Cart sınıfında. Altta "Sepeti Gör (n)". Sepet alt sayfası: satırlar,
adet değiştirme, sipariş notu (tek not), "Acil sipariş" anahtarı ("Mutfak ekranında öne
alınır"), toplam, "Mutfağa Gönder". Gönderince sunucunun mesajı, masa ekranına dönülür.
Sunucu reddederse (ör. satışa kapalı ürün) mesajı gösterilir, sepet durur.
```

### P‑5.6 – Hazır siparişler
```text
lib/screens/waiter/ready_orders_tab.dart: ReadyOrdersTab(orders, error, onRefresh).
Masa adı, "#sipariş no · saat", hazır kalemler. Satıra dokununca alt sayfada kalemler
(fetchOrderItems) ve "Hazır n ürünü servis ettim" (hazır kalem yoksa pasif "Mutfakta hazırlanıyor").
Boşsa EmptyCard.
lib/screens/waiter/waiter_widgets.dart: ItemStatusChip.
```

## Kabul Kriterleri
- **AC‑5.1** Bölüm çipi masaları süzer (GA‑01, OT‑31).
- **AC‑5.2** Boş masaya 2 ürün gönderilince masa dolu olur, sipariş mutfak ekranına düşer; fiyat gönderilmez (GA‑02, OT‑19).
- **AC‑5.3** Dolu masaya ekleme aynı siparişe gider (GA‑03).
- **AC‑5.4** Mutfak hazır deyince garsona bildirim gelir, Hazır sekmesinde görünür (GA‑04).
- **AC‑5.5** "Servis ettim" sonrası kalem Hazır listesinden düşer (GA‑05, OT‑23).
- **AC‑5.6** Satışa kapalı üründe sunucunun mesajı görünür, sipariş oluşmaz (GA‑06, OT‑20).
- **AC‑5.7** İnternet kesikken eski liste durur, üstünde uyarı (GA‑07).
- **AC‑5.8** Pasif kategori ve ürünleri menüde görünmez (OT‑22).

## Kapsam Dışı
- Ödeme alma, ikram, indirim (kasada, web'de).
- Ürün başına not (tek sipariş notu var).
- Müşteri QR menüsü (web'de).

## Çıktılar
`lib/services/waiter_service.dart`, `lib/screens/waiter/waiter_home_screen.dart`, `tables_tab.dart`,
`table_detail_screen.dart`, `menu_screen.dart`, `ready_orders_tab.dart`, `waiter_widgets.dart`
