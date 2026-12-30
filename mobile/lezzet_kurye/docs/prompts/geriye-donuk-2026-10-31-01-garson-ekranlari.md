# Geriye Dönük: Garson Ekranları

- **Tarih:** 2026-10-31 (PDD sürecinden önce)
- **Kaynak:** commit `74d4b99` "Garson mobil ekranları: masalar, sipariş alma, hazır bildirimi"
- **Komut metni:** O gün verilen komut kaydedilmedi. Konuşma kaydı da yok. Aşağıdaki özet, commit mesajından ve
  kodun ilk hâlinden 2026-12-24'te derlendi. **Verilen komutun birebir kopyası değildir.**
- **Bugünkü gereksinim karşılıkları:** AUTH-10, TBL-01, TBL-02, ORD-01…ORD-03, NTF-02
- **Amaç:** Garson için masalar, sipariş alma ve hazır bildirimi ekranlarını yapmak.
- **Kabul kriterleri:** GA-01…GA-07; OT-18…OT-24, OT-31.

## İstenen işin özeti (commit'ten)

Kurye uygulaması garsonlar için de kullanılsın ("LezzetPOS"); girişte role göre ekran açılsın, diğer roller web
panelini kullansın.

- **Masalar:** Salon / Bahçe bölümleri, boş / dolu, kalan tutar, acil masa.
- **Masa detayı:** ürünler ve mutfak durumları, hazır ürünleri "servis ettim".
- **Sipariş al:** kategori, arama, "Tükendi", sepet, mutfağa not, acil sipariş. "Mutfağa Gönder" web POS'un
  kullandığı `CreateOrder`'ı kullanır, böylece sipariş mutfak ekranına düşer.
- **Hazır Siparişler** sekmesi rozetli olacak.
- Masadaki QR kullanılmaz; QR müşteri menüsü olarak kalır.

## Çıktılar

- **Mobil (oluşturulan dosyalar):**
  - `models/waiter_models.dart`, `services/waiter_service.dart`
  - `screens/home_for_role.dart`
  - `screens/waiter/waiter_home_screen.dart`, `tables_tab.dart`, `table_detail_screen.dart`, `menu_screen.dart`,
    `ready_orders_tab.dart`, `waiter_widgets.dart`
- **Mobil (değişen dosyalar):** `core/session.dart` (rol saklanır, eski kurye oturumu kurye sayılır),
  `core/api_client.dart` (JSON gövde), `push_service.dart` (iki bildirim kanalı).
- **Sunucu:**
  - `Helpers/WaiterNotifications`: mutfak bir masa siparişini hazır yapınca o restoranın aktif garsonlarına
    bildirim gider.
  - `PushNotifier`'a kanal parametresi eklendi.
  - `GetActiveOrderByTableId` her ürünün siparişini de döner.

## Sonradan değişenler

- Arayüz kuralları: 2026-12-09-02, 2026-12-17-02.
- Dolu/boş süzgeci ve geri tuşu: 2026-12-21-01.
- Bildirim çubuğundan masa açılması: 2026-12-23-01.
- Sepetin `Cart` sınıfına taşınması: 2026-12-24-01.

## Doğrulama (bugünkü durum)

- **Telefon senaryoları:** GA-01…GA-07 (`modules/garson.md`). 2026-12-23'te gerçek telefonda denendi.
- **Otomatik testler:** OT-18…OT-24, OT-30, OT-31, OT-33.
