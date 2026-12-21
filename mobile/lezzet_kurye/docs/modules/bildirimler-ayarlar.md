# Modül: Bildirimler ve ayarlar

## 1. Amaç ve gereksinimler
Anlık bildirimler, bildirim geçmişi ve telefondaki uygulama ayarları.
NTF-01…04, PROF-03.

## 2. Ekranlar

| # | Ekran | İçerik | Durum |
|---|---|---|---|
| — | Anlık bildirim | Kurye: atama, hazır, iptal (kanal `deliveries`). Garson: masa siparişi hazır (kanal `tables`). Uygulama açıkken yerel bildirim gösterilir ve açık liste yenilenir. | ✅ |
| 7 | Bildirimler | Ana ekrandaki zilden açılır (garson ve kurye; Admin'e bildirim gitmez). En yeni üstte, "Bugün", "Dün", tarih başlıkları, saat; okunmamış kalın, kenarı renkli ve noktalı. Dokununca okundu olur ve ilgili ekran açılır: garsonda masa ekranı, kuryede Teslimatlarım. Sipariş kapanmış / iptal / başka kuryeye geçmişse sade mesaj. "Tümünü okundu yap (n)" listenin üstünde; sola kaydırınca silinir, 4 sn "Geri al". Boş, yükleniyor, hata ve eski veri durumları var. | ✅ |
| 6 | Ayarlar | Sunucu adresi, bildirimleri aç/kapat, uygulama sürümü | 🔜 |

## 3. Uç noktalar
- Var: `/Device/RegisterToken` (form: `token` = FID, `platform`, `appName`), `/Device/UnregisterToken`.
- Var (NTF-03, 04; 2026-12-21): tablo `Notifications` (`Database/033_Notifications.sql`, bkz.
  `04-veritabani-tasarimi.md` bölüm 8) ve `NotificationController` (`[JwtAuthorize(Roles = "Garson,Kurye")]`):
  - `GET /Notification/GetMine` → `{today, keepDays, unreadCount, items:[{id, type, title, body, orderId, isRead,
    createdDate, orderOpen, tableId, tableName, tableSection}]}` (en yeni 200). `orderOpen`: sipariş hâlâ açık mı,
    kuryede hâlâ ona atanmış mı; masa bilgisi siparişten canlı okunur.
  - `GET /Notification/GetUnreadCount` (zilin rozeti), `POST MarkRead(id)`, `POST MarkAllRead`, `POST Delete(id)`.
  - Hepsi `UserId == CurrentUserId && CompanyId == CurrentCompanyId` süzgeçli; başkasının numarası "Bildirim bulunamadı.".
  - `Helpers/PushNotifier.NotifyUser` her bildirimi önce bu tabloya yazar, sonra (anahtar varsa) telefona gönderir;
    telefona giden veriye `notificationId` eklenir. Bildirime dokunarak açılan uygulama onu okundu yapar
    (uygulama kapalıyken açıldıysa oturum yüklenince).
- Ayarlar sunucu çağırmaz; değerler `flutter_secure_storage`'da tutulur. "Bildirimleri kapat" cihazı
  `UnregisterToken` ile sunucudan siler, açınca yeniden kaydeder.

## 4. İş kuralları
- Bildirim metinleri sunucuda (`Helpers/CourierNotifications`, `Helpers/WaiterNotifications`); mobil metin
  üretmez.
- Kullanıcı yalnız kendi bildirimlerini görür ve siler; başka kullanıcının bildirim numarası "bulunamadı".
- Bildirim geçmişi 30 günden eski kayıtları tutmaz (sunucu, kullanıcıya yeni bildirim yazarken temizler).
- Okundu yapma ve silme işletme verisi olmadığından Sistem Kayıtları'na yazılmaz (`ActivityLogCoverageTests` istisnası).

## 5. Dosyalar
Var: `services/push_service.dart`, `services/notification_service.dart`, `models/notification_models.dart`,
`screens/notifications/notifications_screen.dart`, `screens/notifications/notification_bell.dart`.
Planlı: `screens/settings_screen.dart`.

## 6. Test senaryoları

| No | Senaryo | Beklenen | Durum |
|---|---|---|---|
| BA-01 | Uygulama kapalıyken kuryeye atama | Telefon bildirimi | ✅ |
| BA-02 | Uygulama açıkken garsona "hazır" | Yerel bildirim + liste yenilenir | ✅ |
| BA-03 | Çıkıştan sonra bildirim | Gelmez | ✅ |
| BA-04 | Bildirimler ekranında okunmamış bildirime dokunma | İlgili ekran açılır, bildirim okunmuş olur | ✅ |
| BA-05 | Başka kullanıcının bildirim numarasıyla `MarkRead` | "bulunamadı" | ✅ |
| BA-08 | Kapanmış masanın / iptal edilen teslimatın bildirimine dokunma | Ekran açılmaz, sade mesaj | ✅ |
| BA-09 | Kaydırarak silip "Geri al" | Bildirim geri gelir; geri alınmazsa şerit kapanınca sunucudan silinir | ✅ |
| BA-10 | Kayıtlı telefonu olmayan garsona mutfak "hazır" | Bildirim yine tabloya düşer, zil rozeti artar | ✅ |
| BA-11 | Admin `GetMine` çağırır | 403 | ✅ |
| BA-06 | Ayarlarda bildirimleri kapatma | Sunucudaki cihaz kaydı silinir, bildirim gelmez | 🔜 |
| BA-07 | Ayarlarda sunucu adresini değiştirme | Uygulama yeniden açılınca da aynı adres | 🔜 |
