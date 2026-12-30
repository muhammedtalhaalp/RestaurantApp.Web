# Geriye Dönük: Kurye Uygulaması

- **Tarih:** 2026-10-28 (PDD sürecinden önce)
- **Kaynak:** commit `8d6bb97` "Kurye mobil uygulaması (Flutter) ve Firebase bildirimleri"
- **Komut metni:** O gün verilen komut kaydedilmedi. Konuşma kaydı da yok. Aşağıdaki özet, commit mesajından ve
  kodun ilk hâlinden 2026-12-24'te derlendi. **Verilen komutun birebir kopyası değildir.**
- **Bugünkü gereksinim karşılıkları:** AUTH-01, AUTH-02, AUTH-05, PROF-01, PROF-02, DLV-01…DLV-04, NTF-01
- **Amaç:** Kurye için giriş, teslimat listesi, tahsilat ve bildirimleri yapmak.
- **Kabul kriterleri:** KP-01…KP-07, KU-01…KU-05; OT-06…OT-17, OT-25.

## İstenen işin özeti (commit'ten)

Kuryeler için bir Android uygulaması: kurye girer, kendisine atanmış paket siparişleri görür, müşteriyi arar,
yol tarifi alır, "Yola Çıktım" ve "Teslim Ettim" der, kapıda ödemeyi nakit ya da kartla alır. Yeni teslimat,
sipariş hazır ve iptal durumlarında uygulama kapalıyken de bildirim gelir. Renkler ve platform logoları web
panelindekiyle aynı olur. Geliştirmede telefon sunucuya USB ile bağlanır (`adb reverse`).

## Çıktılar

- **Mobil (oluşturulan dosyalar):**
  - `core/api_client.dart`, `core/session.dart`, `core/theme.dart`, `core/format.dart`, `main.dart`
  - `models/courier_models.dart`, `services/courier_service.dart`, `services/push_service.dart`
  - `screens/login_screen.dart`, `screens/deliveries_screen.dart`, `screens/profile_screen.dart`
  - `widgets/order_card.dart`, `widgets/channel_badge.dart`, `widgets/complete_delivery_sheet.dart`
- **Sunucu:**
  - Mobil istemcilere yönlendirme yerine 401/403 JSON cevabı (`X-Client-App` başlığı).
  - `Database/008` `UserDevices` tablosu ve `DeviceController`.
  - `Helpers/PushNotifier` (FCM HTTP v1, ek paket yok) ve `Helpers/CourierNotifications`.
  - `Database/007`: "Garson/Kasiyer" rolü "Kasiyer" oldu.
- **Kararlar:**
  - Telefon kimliği olarak Firebase Installation ID kullanıldı. Klasik FCM token bu Firebase projesinde alınamadı
    (`03-teknik-mimari.md` bölüm 6).
  - Firebase hizmet hesabı anahtarı depoya girmez.

## Sonradan değişenler

Bu dosyaların PDD sürecindeki değişiklikleri her dosyanın ikinci satırında ve `README.md`'deki izlenebilirlik
tablosunda yazar. Başlıcaları:

- Arayüz kurallarına uyum: 2026-12-09-02.
- Admin girişi ve kayıt: 2026-12-15-01.
- Bildirim geçmişi: 2026-12-21-01.
- Teslimat geçmişi ve ayarlar: 2026-12-21-02.

## Doğrulama (bugünkü durum)

- **Telefon senaryoları:** KP-01…KP-07 (`modules/kimlik-profil.md`) ve KU-01…KU-05 (`modules/kurye.md`).
  2026-12-23'te gerçek telefonda denendi.
- **Otomatik testler:** OT-06…OT-17, OT-25, OT-28…OT-30, OT-32, OT-34.
