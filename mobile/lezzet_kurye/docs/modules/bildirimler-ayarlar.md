# Modül: Bildirimler ve ayarlar

## 1. Amaç ve gereksinimler
Anlık bildirimler, bildirim geçmişi ve telefondaki uygulama ayarları.
NTF-01…04, PROF-03.

## 2. Ekranlar

| # | Ekran | İçerik | Durum |
|---|---|---|---|
| — | Anlık bildirim | Kurye: atama, hazır, iptal (kanal `deliveries`). Garson: masa siparişi hazır (kanal `tables`). Uygulama açıkken yerel bildirim gösterilir ve açık liste yenilenir. | ✅ |
| 7 | Bildirimler | Okunmamışlar üstte; dokununca ilgili ekran (sipariş, masa); "Tümünü okundu yap"; kaydırarak silme | 🔜 |
| 6 | Ayarlar | Sunucu adresi, bildirimleri aç/kapat, uygulama sürümü | 🔜 |

## 3. Uç noktalar
- Var: `/Device/RegisterToken` (form: `token` = FID, `platform`, `appName`), `/Device/UnregisterToken`.
- **Eklenecek (NTF-03, 04):** yeni tablo `Notifications` (Id, CompanyId, UserId, Title, Body, Type, RelatedId,
  IsRead, CreatedDate) ve `NotificationController` (`[JwtAuthorize]`, her rol): `GetMine`, `MarkRead(id)`,
  `MarkAllRead`, `Delete(id)`. Hepsi `UserId == CurrentUserId && CompanyId == CurrentCompanyId` süzgeçli.
  `Helpers/PushNotifier.NotifyUser` gönderdiği her bildirimi bu tabloya da yazar; böylece telefon kapalıyken
  gelen bildirim de listede görünür. Şema betiği `Database/` altında numaralı ve tekrar çalıştırılabilir yazılır.
- Ayarlar sunucu çağırmaz; değerler `flutter_secure_storage`'da tutulur. "Bildirimleri kapat" cihazı
  `UnregisterToken` ile sunucudan siler, açınca yeniden kaydeder.

## 4. İş kuralları
- Bildirim metinleri sunucuda (`Helpers/CourierNotifications`, `Helpers/WaiterNotifications`); mobil metin
  üretmez.
- Kullanıcı yalnız kendi bildirimlerini görür ve siler; başka kullanıcının bildirim numarası "bulunamadı".
- Bildirim geçmişi 30 günden eski kayıtları tutmaz (sunucu temizler).

## 5. Dosyalar
Var: `services/push_service.dart`. Planlı: `services/notification_service.dart`,
`models/notification_models.dart`, `screens/notifications/notifications_screen.dart`,
`screens/settings_screen.dart`.

## 6. Test senaryoları

| No | Senaryo | Beklenen | Durum |
|---|---|---|---|
| BA-01 | Uygulama kapalıyken kuryeye atama | Telefon bildirimi | ✅ |
| BA-02 | Uygulama açıkken garsona "hazır" | Yerel bildirim + liste yenilenir | ✅ |
| BA-03 | Çıkıştan sonra bildirim | Gelmez | ✅ |
| BA-04 | Bildirimler ekranında okunmamış bildirime dokunma | İlgili ekran açılır, bildirim okunmuş olur | 🔜 |
| BA-05 | Başka kullanıcının bildirim numarasıyla `MarkRead` | "bulunamadı" | 🔜 |
| BA-06 | Ayarlarda bildirimleri kapatma | Sunucudaki cihaz kaydı silinir, bildirim gelmez | 🔜 |
| BA-07 | Ayarlarda sunucu adresini değiştirme | Uygulama yeniden açılınca da aynı adres | 🔜 |
