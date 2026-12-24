# 03 – Teknik Mimari

Bu doküman uygulamanın nasıl kurulduğunu anlatır: mobil katmanlar, sunucu, aralarındaki iletişim sözleşmesi,
bildirimler, ortamlar ve verilen mimari kararlar. Yapay zekâya verilen her kod komutu bu dokümandaki kurallara
uymak zorundadır (bkz. bölüm 10).

## 1. Genel bakış

```mermaid
flowchart LR
    subgraph Telefon["Android telefon"]
        APP["LezzetPOS Mobil<br/>(Flutter)"]
        STORE[("Şifreli depo<br/>token, rol, sunucu adresi")]
    end
    subgraph Sunucu["Sunucu (IIS)"]
        MVC["ASP.NET MVC 5<br/>Controller'lar + JwtAuthorize"]
        EF["Entity Framework 6"]
    end
    DB[("SQL Server<br/>RestaurantAppDB")]
    WEB["Web paneli<br/>(tarayıcı: POS, mutfak, raporlar)"]
    FCM["Firebase Cloud<br/>Messaging"]

    APP -- "HTTPS + JSON<br/>Authorization: Bearer" --> MVC
    APP --- STORE
    WEB -- "HTTPS (oturum çerezi)" --> MVC
    MVC --> EF --> DB
    MVC -- "FCM HTTP v1" --> FCM -- "anlık bildirim" --> APP
```

- **Tek sunucu, iki istemci.** Web paneli ve mobil uygulama aynı controller action'larını çağırır. İş kuralları
  (fiyat, stok, masa, ödeme, yetki) yalnızca sunucuda bulunur; mobil uygulama bu kuralları kopyalamaz (NFR-10).
- **Veri cihazda tutulmaz.** Telefonda yalnızca oturum bilgileri (token, ad, rol) ve sunucu adresi saklanır (NFR-01).
- **Çok kiracılı.** Bir sunucu birden çok restorana hizmet eder; her kayıt `CompanyId` ile ayrılır ve şirket
  bilgisi istekten değil, token'ın içinden okunur (NFR-03, bkz. `04-veritabani-tasarimi.md`).

## 2. Teknoloji yığını

| Katman | Teknoloji | Sürüm |
|---|---|---|
| Mobil | Flutter / Dart | Dart SDK ^3.13, Android hedefli |
| HTTP | `http` | ^1.6 |
| Güvenli saklama | `flutter_secure_storage` (Android Keystore) | ^11.2 |
| Bildirim | `firebase_core`, `firebase_messaging`, `flutter_local_notifications` | ^5.1 / ^17.0 / ^22.3 |
| Harici uygulama açma | `url_launcher` (harita, telefon araması) | ^6.3 |
| Yerelleştirme | `flutter_localizations` (tr-TR) | SDK |
| Sunucu | ASP.NET MVC 5, .NET Framework 4.7.2 | — |
| Veri erişimi | Entity Framework 6 (veritabanı öncelikli, EDMX) | — |
| Veritabanı | SQL Server (Express) | — |
| Kimlik | JWT (HS256), PBKDF2-SHA256 şifre özeti | — |

## 3. Mobil uygulamanın katmanları

```
lib/
├── main.dart              Uygulama girişi: Firebase + oturum yüklenir, ilk ekran seçilir
├── core/                  Uygulama genelinde kullanılan altyapı (ekran bilmez)
│   ├── api_client.dart    Sunucuyla tüm HTTP konuşması, hata dönüşümü
│   ├── session.dart       AppSession: token, rol, giriş/çıkış, profil
│   ├── theme.dart         Ortak tema (renkler, yazı tipleri, bileşen stilleri)
│   └── format.dart        Para ve tarih biçimleri (1.234,50 ₺)
├── models/                Sunucu JSON'unu tipli Dart nesnelerine çeviren sınıflar (fromJson)
├── services/              Bir modülün sunucu uç noktaları (WaiterService, CourierService, ReportService, PushService)
├── screens/               Ekranlar; rol bazlı alt klasörler (waiter/, admin/)
└── widgets/               Birden çok ekranda kullanılan parçalar (kart, rozet, düğme, alt sayfa; feedback.dart: boş/hata kartı, bağlantı uyarısı, mesaj şeridi, oturum kapatma, profil düğmesi)

test/                      Otomatik testler (07-test-ve-kalite.md); fake_server.dart sahte sunucudur
```

Bağımlılık yönü tek yönlüdür:

```mermaid
flowchart TD
    S[screens] --> W[widgets]
    S --> SV[services]
    S --> M[models]
    SV --> C[core: ApiClient / AppSession]
    SV --> M
    W --> M
    C -.-> X((sunucu))
```

**Katman kuralları**

1. Ekran sunucuya doğrudan istek atmaz; her zaman bir *service* metodunu çağırır. Böylece uç nokta adresleri
   ve gönderilen alan adları tek yerde durur.
2. Service, sunucunun JSON cevabını *model* nesnesine çevirip döner; ekran ham `Map` ile çalışmaz.
3. `core/` hiçbir ekranı ve modülü tanımaz.
4. Yeni bir rolün ekranları `screens/<rol>/` altında, o rolün uç noktaları `services/<modül>_service.dart`
   dosyasında toplanır. Planlanan dosyalar:

| Modül | Service | Ekran klasörü |
|---|---|---|
| Admin ana ekranı, ciro, gün sonu, satış tahmini, mutfak raporları | `report_service.dart` | `screens/admin/` |
| Personel | `staff_service.dart` | `screens/admin/staff/` |
| Kurye teslimat geçmişi | `courier_service.dart` (mevcut) | `screens/` |
| Bildirimler | `notification_service.dart` | `screens/notifications/` |
| Teslimat geçmişi | `courier_service.dart` (`fetchHistory`) | `screens/delivery_history_screen.dart` |
| Ayarlar | `push_service.dart` (`setEnabled`), `core/session.dart` | `screens/settings_screen.dart`, `widgets/server_address_dialog.dart` |
| Ayarlar | telefonda saklanır (`flutter_secure_storage`) | `screens/` |

### 3.1 Durum yönetimi
Ekran durumu `StatefulWidget` + `setState` ile tutulur. Uygulama genelindeki tek paylaşılan durum oturumdur
(`AppSession.instance`, tekil nesne). Her veri ekranı aynı üç durumu ele alır (NFR-06):

| Durum | Ne gösterilir |
|---|---|
| Yükleniyor | Ortadaki yükleniyor göstergesi; yenilemede liste yerinde kalır |
| Hata | Anlaşılır mesaj + "Tekrar dene" düğmesi |
| Boş | Açıklayıcı ikon ve metin ("Bugün teslimatınız yok") |
| Veri | Liste / içerik; aşağı çekince yenilenir |

Karar: ayrı bir durum yönetimi kütüphanesi (Provider, Riverpod, Bloc) kullanılmadı; ekranların paylaştığı
durum yalnızca oturumdan ibaret. Paylaşılan durum artarsa (ör. okunmamış bildirim sayısı birden çok ekranda)
bu karar yeniden değerlendirilir ve buraya yazılır.

### 3.2 Gezinme
```mermaid
flowchart TD
    A[Uygulama açılır] --> B{Kayıtlı oturum var mı?}
    B -- Hayır --> L[Giriş]
    B -- Evet --> H[Role göre ana ekran]
    L -- "giriş başarılı" --> P{Geçici şifre mi?}
    P -- Evet --> SP[İlk şifre belirleme] --> H
    P -- Hayır --> H
    H -- "Garson" --> G[Garson ana ekranı: Masalar / Hazır siparişler]
    H -- "Kurye" --> K[Teslimatlarım]
    H -- "Admin" --> AD[Admin ana ekranı<br/>Ciro, Gün sonu, Satış tahmini, Mutfak raporları, Personel]
    L -- "Kayıt olun" --> R[Kayıt: form, e-posta kodu] -- "kod doğru, otomatik giriş" --> H
    L -- "Şifremi unuttum" --> F[E-posta, kod ve yeni şifre] --> L
    G & K & AD -- "401" --> L
```

- Rol → ana ekran eşlemesi tek bir yerde, `screens/home_for_role.dart` içindedir.
- Sunucu 401 döndüğünde (token süresi doldu, hesap pasif yapıldı) ekran yığını temizlenip giriş ekranı açılır
  (`Navigator.pushAndRemoveUntil`); kullanıcı geri tuşuyla korumalı ekrana dönemez.
- Ekranlar arası geçiş `Navigator.push` ile yapılır; adlandırılmış rota kullanılmaz.

## 4. İletişim sözleşmesi (mobil ↔ sunucu)

### 4.1 İstek
| Konu | Kural |
|---|---|
| Adres | `<sunucu>/<Controller>/<Action>` (ör. `/Order/GetTables`) |
| Kimlik | `Authorization: Bearer <JWT>` |
| İstemci | `X-Client-App: lezzet-kurye` → sunucu yetkisiz isteğe sayfa yönlendirmesi yerine 401/403 JSON döner |
| GET | Parametreler sorgu dizesinde (`?tableId=7`) |
| POST | Varsayılan `application/x-www-form-urlencoded` (MVC action parametreleri form alanından okunur). İç içe veri bekleyen action'lar (`/Order/CreateOrder`'ın ürün listesi) için JSON (`postJson`) |
| Çerez | `ASP.NET_SessionId` saklanır ve geri gönderilir; e-posta doğrulama kodu sunucu oturumunda tutulur |
| Zaman aşımı | 15 saniye |

### 4.2 Cevap
Sunucu her zaman JSON döner:

```json
{ "success": true,  "message": "İşlem tamam.", "data": { } }
{ "success": false, "code": "forbidden", "message": "Bu işlem için yetkiniz yok." }
```

### 4.3 Hata dönüşümü (`ApiClient._send`)
| Durum | İstemcide | Kullanıcıya |
|---|---|---|
| Zaman aşımı | `ApiException` | "Sunucu cevap vermedi. Bağlantınızı kontrol edip tekrar deneyin." |
| Bağlantı yok / adres yanlış | `ApiException` | "Sunucuya ulaşılamadı. İnternet bağlantınızı ve sunucu adresini kontrol edin." |
| 401 | `UnauthorizedException` | Sunucunun mesajı; giriş ekranına dönülür |
| 403 | `ApiException` | Sunucunun mesajı (ör. "Bu işlem için yetkiniz yok.") |
| 200 dışında bir kod / JSON değil | `ApiException` | "Sunucu hatası (kod). Lütfen biraz sonra tekrar deneyin." |
| `success: false` | `ApiException` | Sunucunun mesajı (iş kuralı ihlali, ör. "Ürün tükendi") |

Sunucu hata ayrıntısını (istisna metni) cevaba koymaz; ayrıntı sunucudaki günlüğe kısa bir kodla yazılır ve
kullanıcıya yalnızca o kod gösterilir. Mobil uygulama da istisna metnini ekrana yazmaz.

### 4.4 Mobilin kullandığı uç noktalar
| Modül | Uç nokta | Yöntem |
|---|---|---|
| Kimlik | `/Auth/ApiLogin`, `/Auth/SetInitialPassword`, `/Auth/GetUserProfile`, `/Auth/UpdateUserProfile`, `/Auth/SendPasswordResetCode`, `/Auth/VerifyOtpCode`, `/Auth/ConfirmNewPassword`, `/Auth/ApiRegister`, `/Auth/RegisterVerify`, `/Auth/RegisterResendCode`, `/Auth/ForgotPasswordSendCode`, `/Auth/ForgotPasswordReset` | POST / GET |
| Cihaz | `/Device/RegisterToken`, `/Device/UnregisterToken` | POST |
| Garson | `/Order/GetTables`, `/Admin/GetActiveOrderByTableId`, `/Category/GetCategories`, `/Order/GetProducts`, `/Order/CreateOrder` (JSON), `/Admin/GetPendingDeliveryOrders`, `/Admin/GetOrderDetails`, `/Order/ApproveOrderDelivery` | GET / POST |
| Kurye | `/Courier/GetMyOrders`, `/Courier/MarkOutForDelivery`, `/Courier/CompleteDelivery` | GET / POST |
| Admin raporları | `/Admin/GetFinancialData`, `/Admin/GetChannelReport`, `/DailyReport/GetReport`, `/DailyReport/GetMonth` | GET |

Yeni modüllerin uç noktaları ilgili modül dokümanında (`modules/`) listelenir; önce web'de var olan action
aranır, yoksa sunucuya **ortak** bir action eklenir (yalnızca mobile özel kopya yazılmaz).

## 5. Sunucu tarafı

- **Controller'lar** iş kuralını taşır; ayrı bir servis katmanı yoktur. Veritabanı bağlamı controller içinde
  oluşturulur.
- **`TenantController`** taban sınıfı, giriş yapmış kullanıcının `CurrentCompanyId` ve `CurrentUserId`
  değerlerini token'dan verir. Her sorgu bu şirkete göre süzülür; başka restoranın kaydı "bulunamadı" döner.
- **`[JwtAuthorize(Roles = "...")]`** her controller ve action üzerinde rol denetler. Sırası:
  1. Token: imza (HS256), süre (8 saat), `CompanyId` talebinin varlığı.
  2. Hesap: pasif mi, silinmiş mi, rolü ya da şirketi değişmiş mi (`UserStatus`, 30 sn önbellek). Pasif
     yapılan personelin elindeki token da en geç 30 saniye içinde geçersiz olur.
  3. Rol: action'ın izin verdiği roller.
  4. Geçici şifre: şifresini belirlememiş kullanıcı yalnızca şifre belirleme uç noktalarına erişir.
  5. Deneme süresi: süresi dolmuş restoran 403 `trial_expired` alır.
- **Şifreler** PBKDF2-SHA256 ile özetlenerek saklanır; girişte hesap başına 5, IP başına 20 hatalı deneme
  15 dakika içinde sınırlandırılır.

Yetki matrisi ve akışların ayrıntısı: `06-kimlik-yetki.md`.

## 6. Anlık bildirimler

```mermaid
sequenceDiagram
    participant App as Mobil uygulama
    participant FB as Firebase
    participant API as Sunucu
    participant DB as Veritabanı
    App->>FB: register()
    FB-->>App: Kurulum kimliği (FID)
    App->>API: POST /Device/RegisterToken (FID)
    API->>DB: UserDevices kaydı
    Note over API: Mutfak siparişi hazır işaretler
    API->>DB: Hangi kullanıcılar? (garsonlar / atanmış kurye)
    API->>FB: FCM HTTP v1, hedef = FID, kanal = tables / deliveries
    FB-->>App: Bildirim
    App->>API: Çıkışta POST /Device/UnregisterToken
```

- Cihaz, klasik FCM token yerine **Firebase Installation ID (FID)** ile tanınır.
- İki Android kanalı vardır: `deliveries` (kurye) ve `tables` (garson).
- Uygulama açıkken bildirimi Android göstermez; `PushService` yerel bildirim olarak gösterir ve açık ekrana
  haber verir (liste kendini yeniler).
- Sunucunun Firebase servis hesabı anahtarı gizlidir; depoda bulunmaz.
- Gönderilen her bildirim sunucuda `Notifications` tablosuna da yazılır (NTF-03); Firebase anahtarı yokken ya da
  telefon kapalıyken de kayıt düşer. Telefona giden veriye kaydın numarası (`notificationId`) eklenir; bildirime
  dokunarak açılan uygulama o kaydı okundu yapar. Ana ekrandaki zil okunmamış sayısını gösterir.

## 7. Ortamlar

| Ortam | Sunucu adresi | Not |
|---|---|---|
| Geliştirme (USB) | `http://localhost:50693` | Telefon USB ile bağlı; `adb reverse tcp:50693 tcp:50693` telefondaki localhost'u bilgisayardaki IIS Express'e yönlendirir |
| Demo / teslim | HTTPS adresi (Aşama 3'te belirlenecek) | Giriş ekranından sunucu adresi değiştirilebilir (AUTH-09) |

- Düz HTTP yalnızca **debug** derlemesinde açıktır (`android/app/src/debug/AndroidManifest.xml`); release
  derlemesi yalnızca HTTPS ile konuşur (NFR-04).
- Sunucu adresi, token ve rol telefonda `flutter_secure_storage` ile şifreli saklanır.

## 8. Güvenlik özeti

| Tehdit | Önlem |
|---|---|
| Token'ın çalınması | Şifreli depo; 8 saat süre; çıkışta silinir; pasif hesapta 30 sn içinde geçersiz |
| Başka restoranın verisine erişim | Şirket bilgisi yalnızca token'dan; her sorguda `CompanyId` süzgeci |
| Mobilde gizlenen düğmeyi atlatmak | Her action sunucuda rol denetler; mobilde gizlemek yalnızca kullanım kolaylığıdır (NFR-02) |
| İstemcinin fiyat göndermesi | Sunucu fiyatı veritabanından alır, istemcinin gönderdiğini yok sayar |
| Şifre tahmini | Deneme sınırı (5 / hesap, 20 / IP, 15 dk) |
| Gizli bilgilerin depoya girmesi | Sunucu gizli ayarları ve Firebase anahtarı depo dışında; mobilde gizli bilgi yok (NFR-05) |
| Hata ayrıntısının sızması | İstisna metni cevaba yazılmaz, yalnızca günlük kodu döner |

## 9. Mimari kararlar

| No | Karar | Gerekçe | Sonuç |
|---|---|---|---|
| MK-01 | Mobil için ayrı API yazılmadı; web'in action'ları kullanılıyor | İş kuralı tek yerde kalır, web ve mobil aynı sonucu verir | Bazı cevaplar web'e göre biçimlenmiş; mobil modeller buna uyar |
| MK-02 | `X-Client-App` başlığı | MVC varsayılanı yetkisiz isteği giriş sayfasına yönlendirir; mobil HTML değil JSON bekler | Sunucu bu başlıkta 401/403 JSON döner |
| MK-03 | Form gövdesi, yalnız gerekirse JSON | MVC action'ları form alanlarını bağlar | Service katmanı hangi yöntemi kullanacağını bilir |
| MK-04 | Durum yönetimi kütüphanesi yok | Paylaşılan durum yalnızca oturum | Bkz. 3.1; gerekirse yeniden değerlendirilir |
| MK-05 | FCM'de FID kullanımı | Klasik token yeni Firebase projesinde "FCM Registration failed" veriyor | Sunucu `fid` alanıyla hedefler |
| MK-06 | Tek uygulama, role göre ana ekran | Kurulum ve güncelleme tek APK; personel rol değiştirse de uygulama aynı | `home_for_role.dart` tek karar noktası |

## 10. Yapay zekâ komutları için kurallar

Bu projede kod üretirken (Claude Code) şu kurallara uyulur; komut kayıtları (`prompts/`) bu bölüme atıf yapar:

1. Gereksinim numarası olmadan özellik eklenmez (`02-fonksiyonel-gereksinimler.md`).
2. Katman kurallarına uyulur (bölüm 3): ekran → service → `ApiClient`.
3. Sunucuda var olan bir action yeniden yazılmaz; eksik davranış ortak action'a eklenir ve web de bundan yararlanır.
4. Her veri ekranı yükleniyor / hata / boş durumlarını ele alır.
5. Yetki her zaman sunucuda denetlenir; mobildeki gizleme ek kolaylıktır.
6. Kullanıcıya gösterilen metinler Türkçedir; para `format.dart` ile biçimlenir.
7. Değişiklikten sonra `flutter analyze` temiz olmalı, `flutter test` geçmeli ve kabul ölçütleri cihazda denenmelidir.
   Yeni iş kuralı ya da sunucu cevabı okuyan kod için `test/` altına OT kodlu test yazılır.
8. Kod davranışı dokümandan ayrılırsa önce doküman güncellenir, sonra komut kaydına not düşülür.
9. Her kod dosyasının ilk satırına onu oluşturan komut kaydı yazılır (`// PDD kaydı: …`); değiştiren kayıt ikinci satıra eklenir.
