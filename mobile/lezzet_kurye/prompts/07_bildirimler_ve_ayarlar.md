# 07 – Bildirimler ve Ayarlar

**Amaç:** Telefona anlık bildirim almak, gelen bildirimlerin geçmişini göstermek ve uygulama ayarlarını yönetmek.

**Bağlam:** Sunucu bildirimleri Firebase Cloud Messaging HTTP v1 ile gönderir (`Helpers/PushNotifier`); metinler
`Helpers/CourierNotifications` ve `WaiterNotifications`'dadır, mobil metin üretmez. Cihaz klasik FCM token yerine
Firebase Installation ID (FID) ile tanınır. Admin'e bildirim gitmez.

## Promptlar

### P‑7.1 – Bildirim tablosu ve uç noktalar (sunucu)
```text
Database/033_Notifications.sql (tekrar çalıştırılabilir): Notifications (NotificationId,
UserId, CompanyId, Type, Title, Body, OrderId (FK yok), TableId, IsRead, CreatedDate).
PushNotifier.NotifyUser önce bu tabloya yazar (Firebase anahtarı yoksa da), push verisine
notificationId ekler; kullanıcıya yeni kayıt yazarken 30 günden eski kayıtlarını siler.
NotificationController (Garson, Kurye): GetMine (bildirimler, okunmamış sayısı, sunucunun bugünü,
saklama günü, sipariş hâlâ açık mı, masa adı), GetUnreadCount, MarkRead(id), MarkAllRead,
Delete(id). Herkes yalnız kendi kaydına dokunur; başkasının id'si "Bildirim bulunamadı.".
EDMX, baseline şema ve CompanyEraser güncellenir.
```

### P‑7.2 – Anlık bildirim servisi
```text
lib/services/push_service.dart: PushService (tek örnek).
- init(): Firebase başlatılır, iki Android kanalı: "deliveries" (kurye) ve "tables" (garson).
- registerDevice(): FirebaseMessaging.register() ile gelen FID → POST /Device/RegisterToken.
  unregisterDevice(): POST /Device/UnregisterToken (çıkışta).
- Uygulama açıkken gelen bildirim flutter_local_notifications ile gösterilir ve events
  akışına verilir (ana ekran yenilensin).
- Bildirim çubuğundan açılınca opened akışı; uygulamayı kapalıyken açtıysa takeLaunchData().
  Veride notificationId varsa okundu yapılır, tableId varsa garsonun masa ekranı açılır.
- setEnabled(value): "push_enabled" saklanır; kapatınca /Device/UnregisterToken
  {token, logout:"false"} (çıkış kaydı yazılmaz), açınca yeniden kayıt.
```

### P‑7.3 – Bildirimler ekranı
```text
lib/services/notification_service.dart: GET /Notification/GetMine, GetUnreadCount;
POST MarkRead {id}, MarkAllRead, Delete {id}.
lib/screens/notifications/notifications_screen.dart: "Bildirimler".
En yeni üstte; "Bugün", "Dün", tarih başlıkları (sunucunun bugününe göre), saat. Okunmamış
kalın, kenarı renkli ve noktalı. "Tümünü okundu yap (n)". Dokununca okundu olur: garsonda
masanın ekranı, kuryede Teslimatlarım açılır; sipariş kapanmış/iptal ise sade mesaj.
Sola kaydırınca silinir, 4 sn "Geri al" (SnackBar persist:false); süre dolunca sunucudan silinir.
Altta "Bildirimler n gün saklanır. Silmek için sola kaydırın." Boşsa ne zaman bildirim
geleceğini anlatan EmptyCard.
```

### P‑7.4 – Zil
```text
lib/screens/notifications/notification_bell.dart: NotificationBell(onClosed). Garson ve kurye
ana ekranının üstünde; okunmamış sayısı rozet. Yeni push gelince, okundu yapılınca ve uygulama
öne gelince sayı yenilenir. Dokununca NotificationsScreen; kapanınca onClosed.
```

### P‑7.5 – Ayarlar ve sunucu adresi
```text
lib/screens/settings_screen.dart: "Ayarlar" (Profil → Uygulama Ayarları).
- "Telefona bildirim gelsin" anahtarı (yalnız Garson ve Kurye) → PushService.setEnabled.
- Sunucu adresi ve "Değiştir": "Sunucu değişsin mi?" onayı; onaylanırsa çıkış ve giriş ekranı.
- Uygulama adı ve sürümü (package_info_plus).
lib/widgets/server_address_dialog.dart: showServerAddressDialog(context, current):
"Sunucu Adresi"; http:// ya da https:// ile başlamalı, sondaki "/" atılır; "Varsayılan" ve
"Kaydet". Giriş ekranı ve Ayarlar ortak kullanır; adres AppSession.setBaseUrl ile saklanır.
```

## Kabul Kriterleri
- **AC‑7.1** Uygulama kapalıyken kuryeye atama bildirimi gelir (BA‑01); açıkken garsona "hazır" yerel bildirim olarak görünür, liste yenilenir (BA‑02); çıkıştan sonra gelmez (BA‑03).
- **AC‑7.2** Okunmamış bildirime dokununca okundu olur ve ilgili ekran açılır (BA‑04, OT‑27); kapanmış masa / iptal teslimatta sade mesaj (BA‑08).
- **AC‑7.3** Başkasının bildirim numarası "bulunamadı" (BA‑05); Admin `GetMine`'da 403 alır (BA‑11).
- **AC‑7.4** Kaydırarak silip "Geri al" bildirimi geri getirir; geri alınmazsa sunucudan silinir (BA‑09).
- **AC‑7.5** Telefonu kayıtlı olmayan garsonda da bildirim tabloya düşer, rozet artar (BA‑10).
- **AC‑7.6** Bildirimi kapatınca cihaz kaydı silinir, açınca yeniden kaydolur (BA‑06).
- **AC‑7.7** Sunucu adresi değişince sorulur; hatalı adres reddedilir; adres saklanır (BA‑07, OT‑17).
- **AC‑7.8** Bildirim çubuğundaki "sipariş hazır"a dokununca uygulama o masanın ekranıyla açılır (BA‑12).

## Kapsam Dışı
- Admin'e bildirim ve Admin'de bildirim ekranı.
- Duyurular (web'de, üst şeritte).

## Çıktılar
`Database/033_Notifications.sql`, `Controllers/NotificationController.cs`, `Helpers/PushNotifier.cs` (sunucu);
`lib/services/push_service.dart`, `lib/services/notification_service.dart`,
`lib/screens/notifications/notifications_screen.dart`, `notification_bell.dart`, `lib/screens/settings_screen.dart`,
`lib/widgets/server_address_dialog.dart`
