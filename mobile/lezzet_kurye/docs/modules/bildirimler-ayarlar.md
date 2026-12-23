# Modül: Bildirimler ve ayarlar

## 1. Amaç ve gereksinimler
Anlık bildirimler, bildirim geçmişi ve telefondaki uygulama ayarları.
NTF-01…04, PROF-03.

## 2. Ekranlar

| # | Ekran | İçerik | Durum |
|---|---|---|---|
| — | Anlık bildirim | Kurye: atama, hazır, iptal (kanal `deliveries`). Garson: masa siparişi hazır (kanal `tables`). Uygulama açıkken yerel bildirim gösterilir ve açık liste yenilenir. | ✅ |
| 7 | Bildirimler | Ana ekrandaki zilden açılır (garson ve kurye; Admin'e bildirim gitmez). En yeni üstte, "Bugün", "Dün", tarih başlıkları, saat; okunmamış kalın, kenarı renkli ve noktalı. Dokununca okundu olur ve ilgili ekran açılır: garsonda masa ekranı, kuryede Teslimatlarım. Sipariş kapanmış / iptal / başka kuryeye geçmişse sade mesaj. "Tümünü okundu yap (n)" listenin üstünde; sola kaydırınca silinir, 4 sn "Geri al". Boş, yükleniyor, hata ve eski veri durumları var. | ✅ |
| 6 | Ayarlar | Profil → "Uygulama Ayarları" (profil yüklenemese de açılır). "Telefona bildirim gelsin" anahtarı (garson ve kurye; Admin'de yok), sunucu adresi ve "Değiştir" (sorulur, oturum kapanır), uygulama adı ve sürümü (`package_info_plus`). | ✅ |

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
  - Garsonda bildirim çubuğundaki "Masa-1: sipariş hazır"a dokununca, listedeki dokunmayla aynı yer açılır: masa
    hâlâ doluysa o masanın ekranı, kapanmışsa "Bu siparişin masası kapanmış." (`PushService.opened`,
    `takeLaunchData`; telefona giden veride `tableId` vardır). Kuryede uygulama zaten Teslimatlarım'la açılır.
- Ayarlar değerleri `flutter_secure_storage`'da tutulur (`push_enabled`, sunucu adresi). Yalnız "bildirimleri kapat"
  sunucuya gider: cihazı `/Device/UnregisterToken` (`logout=false`) ile siler; bu çağrı Sistem Kayıtları'na çıkış
  yazmaz (çıkıştaki çağrı yazar). Açınca cihaz yeniden kaydolur. Kapalıyken bildirimler tabloya yine düşer ve
  zildeki listede görünür; yalnız telefona gelmez. Sunucuya ulaşılamazsa ayar değişmez.

## 4. İş kuralları
- Bildirim metinleri sunucuda (`Helpers/CourierNotifications`, `Helpers/WaiterNotifications`); mobil metin
  üretmez.
- Kullanıcı yalnız kendi bildirimlerini görür ve siler; başka kullanıcının bildirim numarası "bulunamadı".
- Bildirim geçmişi 30 günden eski kayıtları tutmaz (sunucu, kullanıcıya yeni bildirim yazarken temizler).
- Okundu yapma ve silme işletme verisi olmadığından Sistem Kayıtları'na yazılmaz (`ActivityLogCoverageTests` istisnası).

## 5. Dosyalar
Var: `services/push_service.dart`, `services/notification_service.dart`, `models/notification_models.dart`,
`screens/notifications/notifications_screen.dart`, `screens/notifications/notification_bell.dart`.
`screens/settings_screen.dart`, `widgets/server_address_dialog.dart` (giriş ekranıyla ortak).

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
| BA-06 | Ayarlarda bildirimleri kapatma | Sunucudaki cihaz kaydı silinir (bildirim gönderilecek telefon kalmaz), çıkış kaydı yazılmaz; uygulama yeniden açılınca kapalı kalır ve kaydolmaz; açınca yeniden kaydolur | ✅ |
| BA-07 | Ayarlarda sunucu adresini değiştirme | Önce sorulur; hatalı adres (http/https yok) reddedilir; aynı adres sormaz; onaylanınca çıkış yapılır ve giriş ekranına dönülür; uygulama yeniden açılınca aynı adres | ✅ |
| BA-12 | Garson, bildirim çubuğundaki "sipariş hazır" bildirimine dokunur | Uygulama o masanın ekranıyla açılır; masa kapanmışsa sade mesaj; bildirim okunmuş olur | Okundu olması ✅; masanın açılması kodda var, telefonda bildirim çubuğundan henüz denenmedi |

Gerçek telefonda 23 Aralık tam testinde (restoran 1 hesaplarıyla) yeniden denenenler: BA-02, BA-03, BA-04, BA-06,
BA-09 (bkz. `prompts/2026-12-23-01-telefonda-tam-test.md`).
