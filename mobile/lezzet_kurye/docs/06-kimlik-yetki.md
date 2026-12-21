# 06 – Kimlik Doğrulama ve Yetki

Bu doküman, mobil uygulamada kimin giriş yapabildiğini, oturumun nasıl tutulduğunu ve hangi rolün hangi
işlemi yapabildiğini anlatır. Bilgiler sunucu kodundan (`AuthController`, `Filters/JwtAuthorizeAttribute`,
controller'lardaki `[JwtAuthorize(Roles = …)]` satırları) ve mobil koddan (`core/session.dart`,
`core/api_client.dart`) okunmuştur. Planlı ekranlar "🔜" ile işaretlidir.

## 1. Roller

| Rol | Mobilde | Ana ekran | Not |
|---|---|---|---|
| Admin | ✅ (kalan raporlar 🔜) | Admin ana ekranı | Restoranı kaydeden kişi. Mobilde rapor okur, personel yönetir. |
| Garson | ✅ | Masalar / Hazır siparişler | |
| Kurye | ✅ | Teslimatlarım | Yalnızca kendisine atanmış siparişleri görür. |
| Kasiyer, Mutfak Şefi, Mutfak | ✗ | — | Web panelini kullanır; mobil girişte reddedilir. |

Rol adları sunucuda Türkçe ve birebir bu yazımla karşılaştırılır. Mobilde rol listesi tek yerdedir:
`AppSession.mobileRoles`; ana ekran seçimi `screens/home_for_role.dart` içindedir.

## 2. Giriş

```mermaid
sequenceDiagram
    participant U as Kullanıcı
    participant App as Mobil
    participant API as /Auth/ApiLogin
    U->>App: e-posta + şifre
    App->>API: POST (form) Username, Password
    alt 15 dk içinde 5 hatalı (hesap) / 20 hatalı (IP)
        API-->>App: success:false "… dakika sonra tekrar deneyin"
    else şifre yanlış / hesap pasif
        API-->>App: success:false "E-posta veya şifre hatalı!"
    else doğru
        API-->>App: token, fullName, role, mustChangePassword
        App->>App: rol mobilde destekleniyor mu?
        alt desteklenmiyor
            App-->>U: "Bu uygulama yönetici, garson ve kurye hesapları içindir…"
        else mustChangePassword
            App-->>U: İlk şifre belirleme ekranı (token yalnız bellekte)
        else
            App->>App: token, ad, rol şifreli depoya
            App-->>U: Role göre ana ekran
        end
    end
```

- Pasif hesap ile yanlış şifre aynı mesajı alır; hesabın var olup olmadığı belli edilmez.
- Rol denetimi sunucu cevabından sonra mobilde yapılır; desteklenmeyen rolün token'ı saklanmaz ve hemen
  silinir. Bu bir kolaylıktır, asıl yetki sunucudadır (bölüm 5).

## 3. Token ve oturum

| Konu | Değer |
|---|---|
| Biçim | JWT, HS256; içinde kullanıcı no, kullanıcı adı, rol ve `CompanyId` |
| Süre | 8 saat |
| Mobilde saklama | `flutter_secure_storage` (Android Keystore): token, ad, rol, sunucu adresi |
| Gönderim | Her istekte `Authorization: Bearer <token>` + `X-Client-App: lezzet-kurye` |
| Sunucu oturumu (çerez) | `ASP.NET_SessionId` saklanır; yalnızca e-posta kodları (şifre değişikliği, kayıt, şifremi unuttum) için gerekir |
| Çıkış | Önce `/Device/UnregisterToken` (bildirim kaydı silinir), sonra token, ad ve rol depodan silinir |

**Sunucunun her istekte yaptığı denetim** (`JwtAuthorizeAttribute`, sırasıyla):

| # | Denetim | Başarısızsa (mobil) |
|---|---|---|
| 1 | Token var mı | 401 `unauthorized` "Oturum açmanız gerekiyor." |
| 2 | İmza, süre, `CompanyId` talebi | 401 "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın." |
| 3 | Hesap hâlâ aktif mi, rolü ya da şirketi değişti mi (`UserStatus`, 30 sn önbellek) | 401 "Hesabınız artık etkin değil. Lütfen tekrar giriş yapın." |
| 4 | Geçici şifre belirlenmiş mi | 403 `password_change_required` |
| 5 | Rol, action'ın izin verdiği rollerden mi | 403 `forbidden` "Bu işlem için yetkiniz yok." |
| 6 | Restoranın deneme süresi dolmuş mu | 403 `trial_expired` |

Mobil tarafta 401 her zaman giriş ekranına döndürür (`goToLogin`, ekran yığını temizlenir); 403'te sunucunun
mesajı gösterilir ve kullanıcı ekranda kalır.

Sonuç: Admin bir personeli pasif yaptığında o personelin telefonundaki token en geç 30 saniye içinde
geçersiz olur; personel bir sonraki istekte giriş ekranına düşer.

## 4. Şifre akışları

| Akış | Uç noktalar | Kural | Durum |
|---|---|---|---|
| İlk şifre (AUTH-04) | `/Auth/SetInitialPassword` | Admin'in eklediği personel geçici 6 haneli şifreyle girer; kendi şifresini belirleyene kadar sunucu diğer istekleri 403 ile reddeder. Yalnız bu uç nokta ve `/Device/*` açıktır. | ✅ |
| Şifre değiştirme (PROF-02) | `/Auth/SendPasswordResetCode` → `/Auth/VerifyOtpCode` → `/Auth/ConfirmNewPassword` | Kod e-postaya gider, sunucu oturumunda tutulur (çerez gerekir). | ✅ |
| Şifremi unuttum (AUTH-08) | `/Auth/ForgotPasswordSendCode` → `/Auth/ForgotPasswordReset` | Oturum açmadan. Kayıtlı olsun olmasın aynı cevap; kod 6 hane, 5 yanlışta iptal; aynı hesaba dakikada 1, saatte 5 kod. | ✅ |
| Kayıt (AUTH-07) | `/Auth/ApiRegister` → `/Auth/RegisterVerify` (+ `/Auth/RegisterResendCode`) | Bilgiler kod doğrulanana kadar sunucu oturumunda bekler (10 dk, 5 yanlış, 3 yeniden gönderim); IP başına saatte 5 kayıt. Kayıt olan kişi yeni restoranın Admin'i olur, 14 gün deneme başlar. Sunucu token döndürmez; mobil ardından `ApiLogin` ile giriş yapar. | ✅ |

Şifreler sunucuda PBKDF2-SHA256 ile özetlenir; mobil şifreyi hiçbir yerde saklamaz.

## 5. Yetki matrisi (rol × işlem)

✅ izinli · ✗ sunucu reddeder (403) · — ilgili değil.
"Sunucu" sütunu yetkiyi veren `[JwtAuthorize]` satırını gösterir; mobilde düğme gizlemek tek başına yetki
sayılmaz (NFR-02).

### 5.1 Kimlik ve ortak

| İşlem | Uç nokta | A | G | Ku | Sunucu |
|---|---|---|---|---|---|
| Giriş, kayıt, şifremi unuttum | `/Auth/ApiLogin`, `ApiRegister`, `RegisterVerify`, `ForgotPassword*` | ✅ | ✅ | ✅ | Oturum gerektirmez |
| İlk şifre | `/Auth/SetInitialPassword` | ✅ | ✅ | ✅ | `[JwtAuthorize]` + `[AllowPasswordChange]` |
| Profil görme / güncelleme | `/Auth/GetUserProfile`, `UpdateUserProfile` | ✅ | ✅ | ✅ | `[JwtAuthorize]` (her rol) |
| Şifre değiştirme | `/Auth/SendPasswordResetCode`, `VerifyOtpCode`, `ConfirmNewPassword` | ✅ | ✅ | ✅ | `[JwtAuthorize]` |
| Bildirim cihazı kaydı | `/Device/RegisterToken`, `UnregisterToken` | ✅ | ✅ | ✅ | `[JwtAuthorize]` + `[AllowPasswordChange]` |
| Bildirim geçmişi | `/Notification/GetMine`, `GetUnreadCount`, `MarkRead`, `MarkAllRead`, `Delete` | ✗ | ✅ | ✅ | `NotificationController`: Garson, Kurye; yalnız kendi bildirimi, başkasınınki "bulunamadı" |

### 5.2 Garson işlemleri

| İşlem | Uç nokta | A | G | Ku | Sunucu |
|---|---|---|---|---|---|
| Masaları listeleme | `/Order/GetTables` | ✅ | ✅ | ✗ | `OrderController`: Admin, Garson, Kasiyer, Mutfak Şefi, Mutfak |
| Ürünler | `/Order/GetProducts` | ✅ | ✅ | ✗ | aynı |
| Kategoriler | `/Category/GetCategories` | ✅ | ✅ | ✗ | `CategoryController`: Admin, Garson, Kasiyer |
| Masadaki açık sipariş | `/Admin/GetActiveOrderByTableId` | ✅ | ✅ | ✗ | Admin, Garson, Kasiyer |
| Sipariş verme | `/Order/CreateOrder` | ✅ | ✅ | ✗ | Admin, Garson, Kasiyer; fiyat veritabanından |
| Hazır siparişler | `/Admin/GetPendingDeliveryOrders`, `GetOrderDetails` | ✅ | ✅ | ✗ | Admin, Garson, Kasiyer |
| Servis ettim | `/Order/ApproveOrderDelivery` | ✅ | ✅ | ✗ | Admin, Garson, Kasiyer; paket siparişi reddeder |

Mobilde bu ekranlar yalnız Garson'a açılır. Admin sunucuda izinli olsa da Admin'in mobil ana ekranında masa
ekranları yoktur (kapsam kararı, `02` bölüm 13).

### 5.3 Kurye işlemleri

| İşlem | Uç nokta | A | G | Ku | Sunucu |
|---|---|---|---|---|---|
| Teslimatlarım | `/Courier/GetMyOrders` | ✗ | ✗ | ✅ | `CourierController`: yalnız Kurye; sorgu `CourierId == kendisi` |
| Teslimat geçmişi | `/Courier/GetMyHistory?date=` | ✗ | ✗ | ✅ | Aynı süzgeç; ileri tarih reddedilir |
| Bildirimleri kapatma (Ayarlar) | `/Device/UnregisterToken` (`logout=false`) | ✗ | ✅ | ✅ | Yalnız kendi cihaz kaydı silinir; Sistem Kayıtları'na çıkış yazılmaz |
| Yola çıktı | `/Courier/MarkOutForDelivery` | ✗ | ✗ | ✅ | aynı; başka kuryenin siparişi "bulunamadı" |
| Teslim et + tahsilat | `/Courier/CompleteDelivery` | ✗ | ✗ | ✅ | aynı; kurallar `DeliveryWorkflow`'da (web ile ortak) |

Kurye satırında Admin'in de ✗ olması bilinçlidir: kurye ekranı "bana atanmış siparişler" demektir. Admin ve
kasiyer paket servis panosunu web'de (`/Delivery/*`) kullanır.

### 5.4 Admin işlemleri

| İşlem | Uç nokta | A | G | Ku | Sunucu |
|---|---|---|---|---|---|
| Bugünün özeti, satış grafiği, en çok satanlar | `/Admin/GetFinancialData` | ✅ | ✗ | ✗ | yalnız Admin |
| Dönem cirosu, ödeme türleri, kanallar (komisyon) | `/Admin/GetChannelReport` | ✅ | ✗ | ✗ | yalnız Admin |
| Gün sonu raporu, ayın günleri | `/DailyReport/GetReport`, `GetMonth` | ✅ | ✗ | ✗ | Admin, Kasiyer |
| Satış tahmini | `/Forecast/GetLatest` | ✅ | ✗ | ✗ | `ForecastController`: yalnız Admin |
| Mutfak performansı | `/Kitchen/GetKitchenPerformanceData` | ✅ | ✗ | ✗ | Admin, Mutfak Şefi, Mutfak |
| Mutfak raporu | `/Admin/GetKitchenReportByDate` | ✅ | ✗ | ✗ | yalnız Admin (YT-01 çözüldü, 2026-12-14) |
| Personel listesi | `/Admin/GetStaffList` | ✅ | ✗ | ✗ | yalnız Admin; `includeInactive=true` pasifleri de getirir |
| Personel ekleme | `/Admin/AddStaff` | ✅ | ✗ | ✗ | yalnız Admin |
| Personel silme / pasif yapma | `/Admin/DeleteStaff` | ✅ | ✗ | ✗ | yalnız Admin; Admin hesapları bu action'la değiştirilemez |
| Personel düzenleme / yeniden etkinleştirme | `/Admin/UpdateStaff`, `/Admin/ActivateStaff` | ✅ | ✗ | ✗ | yalnız Admin; Admin hesapları ve Admin rolü hariç |

Mobil Admin ekranları yalnızca bu uç noktaları okur. Gün kapatma (`/DailyReport/CloseDay`), ürün ve menü
işlemleri web'de kalır.

## 6. Web ile mobil arasındaki yetki farkları

Sunucu kodu okunurken görülen, mobil kapsamı etkileyen noktalar. Bu adımda kod değiştirilmedi; her birinin
nerede ele alınacağı yazılıdır.

| No | Bulgu | Etki | Nerede ele alınacak |
|---|---|---|---|
| YT-01 | **Çözüldü (2026-12-14):** uç nokta yalnız Admin'e açık. Önceki durum: `/Admin/GetKitchenReportByDate` Garson ve Kasiyer'e de açıktı, ama bu veriyi kullanan tek sayfa (`/Admin/KitchenReport`) yalnız Admin'e açık. | Garson token'ıyla günün siparişleri ve tutarları okunabiliyor. Uç noktanın Admin'e daraltılması önerilir; web'de onu kullanan başka sayfa olmadığı için web kırılmaz. | Mutfak raporu ekranı yazılırken (`modules/admin-raporlar.md`) |
| YT-02 | **Çözüldü (2026-12-14):** ortak `UpdateStaff` eklendi, web Personel Yönetimi kullanıyor. Önceki durum: personel adı, e-postası ve rolünü güncelleyen bir action yoktu. | STF-03 için sunucuya **ortak** bir action eklenmesi gerekir; web Personel Yönetimi de kullanabilir. | `modules/personel.md` |
| YT-03 | **Çözüldü (2026-12-14):** `GetStaffList(includeInactive)` ve `ActivateStaff` eklendi. Önceki durum: `GetStaffList` yalnız aktif personeli döndürüyordu. | STF-01'deki "aktiflik durumu" için pasifleri de isteğe bağlı döndüren bir parametre gerekir. | `modules/personel.md` |
| YT-04 | STF-05'in "kendini pasif yapamaz" kısmı sunucuda zaten sağlanıyor: `DeleteStaff` yalnız personel rollerini (Admin hariç) bulur. "Kendi rolünü değiştiremez" kısmı YT-02'deki yeni action'da denetlenecek. | `02`'deki STF notu buna göre düzeltildi. | — |
| YT-05 | Deneme süresi dolan restoranda giriş başarılı olur, ama sonraki her istek 403 `trial_expired` alır. | Mobil şimdilik bu mesajı her ekranda hata olarak gösterir. Ayrı bir bilgi ekranı kapsam dışı. | — |

## 7. Test edilecek yetki senaryoları

Bu senaryolar Aşama 4'teki testlerin girdisidir (NFR-02, NFR-11). Her biri mobil `X-Client-App` başlığıyla
çağrılıp HTTP kodu ve `code` alanı kontrol edilir.

| No | Senaryo | Beklenen |
|---|---|---|
| YS-01 | Token olmadan `/Order/GetTables` | 401 `unauthorized` |
| YS-02 | Süresi dolmuş / imzası bozuk token | 401 |
| YS-03 | Garson token'ı ile `/Admin/GetFinancialData` | 403 `forbidden` |
| YS-04 | Garson token'ı ile `/Courier/GetMyOrders` | 403 `forbidden` |
| YS-05 | Kurye token'ı ile `/Order/CreateOrder` | 403 `forbidden` |
| YS-06 | Kurye A, Kurye B'ye atanmış siparişi `/Courier/CompleteDelivery` ile kapatmaya çalışır | `success:false`, sipariş değişmez |
| YS-07 | Admin personeli pasif yapar; personelin açık uygulaması 30 sn sonra istek atar | 401, giriş ekranı |
| YS-08 | Geçici şifreli personel `/Order/GetTables` çağırır | 403 `password_change_required` |
| YS-09 | Kasiyer hesabıyla mobil giriş | Giriş ekranında "web panelini kullanır" mesajı, token saklanmaz |
| YS-10 | Restoran A'nın Admin'i, B'nin personel numarasıyla `/Admin/DeleteStaff` | "bulunamadı", B'nin personeli değişmez |
| YS-11 | Aynı hesaba 6. hatalı giriş | Bekleme mesajı |
