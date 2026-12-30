# 06 – Kurye

**Amaç:** Kuryenin kendisine atanmış paket siparişlerini görmesini, yola çıkıp teslim etmesini, kapıda ödemeyi
almasını ve geçmiş günlerin teslimatlarına bakmasını sağlamak.

**Bağlam:** P‑1.2 ApiClient, P‑2.2 kurye modelleri, P‑3 ortak parçalar. Adım kuralları sunucuda
`Helpers/DeliveryWorkflow`'dadır (web panosuyla ortak): yola çıkmak için mutfak tamam olmalı, online ödenmişte
tahsilat yoktur. Kurye yalnız `CourierId`'si kendisi olan siparişleri görür.

## Promptlar

### P‑6.1 – Kurye servisi
```text
lib/services/courier_service.dart: CourierService(ApiClient).
- fetchDashboard(): GET /Courier/GetMyOrders → CourierDashboard.
- fetchHistory(day): GET /Courier/GetMyHistory?date=YYYY-MM-DD (day null ise sunucunun bugünü).
- markOutForDelivery(orderId): POST /Courier/MarkOutForDelivery.
- completeDelivery(orderId, paymentMethod): POST /Courier/CompleteDelivery
  (paymentMethod "Nakit" / "Kart" ya da tahsilat yoksa boş).
```

### P‑6.2 – Teslimatlarım
```text
lib/screens/deliveries_screen.dart: DeliveriesScreen ("Teslimatlarım").
Üstte bildirim zili, ProfileButton ve "Geçmiş" düğmesi (DeliveryHistoryScreen).
Özet kutuları: Aktif, Bugün Teslim, Elimdeki Nakit (AppColors.cash).
Aktif siparişler OrderCard olarak (acil olanlar önce, sunucu sırasıyla); altta bugün teslim
edilenler ("#no · müşteri", saat, ödeme şekli). 45 sn'de bir ve bildirim gelince yenilenir;
yenileme sessizdir (liste titremez). Sunucuya ulaşılamıyorsa "Sunucu: <adres>" ve
"Tekrar Dene". Boşsa EmptyCard.
```

### P‑6.3 – Teslimat kartı
```text
lib/widgets/order_card.dart: OrderCard(order, isNew, isBusy, onOutForDelivery, onComplete).
- Üst şerit aşamaya göre renkli: mutfakta (kitchen), hazır (ready), yolda (onTheWay); süre.
- "#no", ChannelBadge (yalnız kanal adı; platform numarası altta "Platform no: …" satırında).
- Adres kutusu; "Ara" (tel:) ve "Yol Tarifi" (harita, enlem/boylam ya da adres) url_launcher ile;
  uygun uygulama yoksa "Bu işlem için uygun bir uygulama bulunamadı."
- Not kutusu, "n ürün" açılır listesi ("2× Adana Kebap").
- Ödeme kutusu: online ise "Ödendi · Tahsilat yok", değilse "Tahsil edilecek · <plan>" ve tutar,
  para üstü bilgisi.
- Ana düğme: mutfakta → pasif "Mutfağın hazırlamasını bekleyin"; hazır → "Siparişi Aldım,
  Yola Çıktım"; yolda → yeşil "Teslim Ettim".
lib/widgets/channel_badge.dart: ChannelInfo.of(key) (Telefon, GelAl, Yemeksepeti, Getir,
Trendyol, Diger; renkler ve logolar web'deki delivery-channels.js ile aynı, assets/channels).
```

### P‑6.4 – Teslimatı tamamlama
```text
lib/widgets/complete_delivery_sheet.dart: showCompleteDeliverySheet(context, order) alt sayfa:
"Teslimatı Tamamla", "#no · müşteri". Tahsilat varsa "Tahsil edilecek tutar" ve "Ödeme nasıl
alındı?" Nakit / Kart seçimi; seçilmeden onaylanmaz. "Vazgeç". Sonuç CompleteDeliveryResult.
```

### P‑6.5 – Teslimat geçmişi
```text
Sunucu: CourierController.GetMyHistory(date): seçilen günün (CompletedDate) teslimatları ve
toplamları; yalnız kuryenin kendi siparişleri; ileri tarih reddedilir; sunucunun bugünü döner.
lib/screens/delivery_history_screen.dart: "Teslimat Geçmişi". Üstte DayBar (önceki/sonraki gün,
takvim; ileri gün seçilmez). "n teslimat", "Toplam …"; Nakit, Kart, "Online ödenmiş · Platform
tahsil etti"; kasaya teslim kutusu: "Bu günden teslim edilmeyen" ve "Elimdeki toplam nakit"
(kasiyer teslim alınca 0, yeşil). Altta o günün teslimatları: saat, #no, kanal, müşteri, adres,
ödeme, tutar, "Kasaya verildi / verilmedi". Hızlı ok basışında yalnız son cevap yazılır.
```

## Kabul Kriterleri
- **AC‑6.1** Atanan sipariş kuryeye bildirimle gelir, "mutfakta" görünür (KU‑01).
- **AC‑6.2** Mutfak hazır demeden "Yola çıktım" basılamaz (KU‑02).
- **AC‑6.3** Kapıda nakit teslimde elimdeki nakit artar, sipariş aktif listeden düşer (KU‑03).
- **AC‑6.4** Online ödenmiş sipariş tahsilat sorulmadan tamamlanır (KU‑04, OT‑25).
- **AC‑6.5** İptal edilen sipariş bildirimle listeden düşer (KU‑05).
- **AC‑6.6** Geçmişte günün teslimatları ve toplamları; kasaya teslimden sonra 0 ₺ (KU‑06, KU‑07, OT‑26).
- **AC‑6.7** İleri tarih "İleri bir tarih seçilemez."; garson ve Admin 403 alır (KU‑08).

## Kapsam Dışı
- Kurye atama ve sipariş iptali (web panosunda).
- Canlı konum takibi.

## Çıktılar
`lib/services/courier_service.dart`, `lib/screens/deliveries_screen.dart`, `lib/screens/delivery_history_screen.dart`,
`lib/widgets/order_card.dart`, `lib/widgets/channel_badge.dart`, `lib/widgets/complete_delivery_sheet.dart`,
`assets/channels/*`
