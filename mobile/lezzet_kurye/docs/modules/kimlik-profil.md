# Modül: Kimlik ve profil

## 1. Amaç ve gereksinimler
Girişten çıkışa kadar oturumun yönetimi ve kullanıcının kendi hesabı.
AUTH-01…10, PROF-01…03. Akışların ve sunucu denetimlerinin ayrıntısı: `../06-kimlik-yetki.md`.

## 2. Ekranlar

| # | Ekran | Dosya | İçerik | Durum |
|---|---|---|---|---|
| 1 | Giriş | `screens/login_screen.dart` | E-posta, şifre, sunucu adresi (AUTH-09), "Şifremi unuttum" ve "Kayıt olun" bağlantıları | ✅ |
| 2 | İlk şifre belirleme | `screens/set_password_screen.dart` | Geçici şifre, yeni şifre, tekrar | ✅ |
| 3 | Kayıt + e-posta kodu | `screens/register_screen.dart` | Restoran adı, ad soyad, e-posta, şifre ve tekrarı → 6 haneli kod, tekrar gönder → otomatik giriş | ✅ |
| 4 | Şifremi unuttum | `screens/forgot_password_screen.dart` | E-posta → kod + yeni şifre → giriş ekranı | ✅ |
| 5 | Profil | `screens/profile_screen.dart` | Avatar (dokununca 30 hazır avatardan seçim), ad, e-posta, restoran; ad/e-posta güncelleme; kodla şifre değiştirme; çıkış | ✅ |

## 3. Uç noktalar

| Uç nokta | Yöntem | Gönderilen | Kullanılan cevap |
|---|---|---|---|
| `/Auth/ApiLogin` | POST form | `Username`, `Password` | `token`, `fullName`, `role`, `mustChangePassword`, `avatar` |
| `/Auth/SetInitialPassword` | POST form | `currentPassword`, `newPassword` | `success`, `message` |
| `/Auth/GetUserProfile` | GET | — | `data.fullName`, `email`, `role`, `companyName`, `avatar` |
| `/Auth/UpdateUserProfile` | POST form | `FullName`, `Email` | `fullName`, `message` |
| `/Auth/SetAvatar` | POST form | `avatar` (`a01` … `a30`; boş = baş harfler) | `avatar` |
| `/Auth/SendPasswordResetCode` → `VerifyOtpCode` → `ConfirmNewPassword` | POST form | `code`, `newPassword` | `message` |
| `/Auth/ApiRegister` | POST form | `CompanyName`, `FullName`, `Username` (= e-posta), `Email`, `Password` | `message` |
| `/Auth/RegisterVerify`, `RegisterResendCode` | POST form | `code` (yalnız `RegisterVerify`) | `success`, `message` |
| `/Auth/ForgotPasswordSendCode`, `ForgotPasswordReset` | POST form | `email`, `code`, `newPassword` | `message` |

Kayıt ve şifremi unuttum için sunucuda yeni action yazılmaz; web giriş sayfasının kullandığı action'lar
çağrılır. Kod sunucu oturumunda tutulduğu için istekler aynı `ASP.NET_SessionId` çereziyle gitmelidir
(`ApiClient` bunu zaten yapıyor). Kayıt formunun alanları yazılırken `RegisterViewModel` okunup birebir
uyulacak.

## 4. İş kuralları
- **Sunucuda (mobil kopyalamaz):** deneme sınırı, şifre kuralları, kod süresi ve deneme hakkı, e-postanın
  kayıtlı olup olmadığını belli etmeme, kayıtta 14 günlük deneme.
- **Mobilde:** desteklenmeyen rolün oturumu saklanmaz; geçici şifreli oturum yalnız bellekte tutulur;
  401'de giriş ekranına dönülür; şifre alanları gizlidir (giriş, ilk şifre, kayıt ve
  şifremi unuttum ekranlarında "göster" düğmesi var); profil yüklenemese de çıkış yapılabilir.
- **Avatar (PROF-03):** 30 yemek karakteri (hamburger, pizza, simit, çay, baklava, mantı, ayran, pide…)
  uygulamanın içindedir (`assets/avatars/a01.png` … `a30.png`). Bu proje için çizildi
  (`tools/avatars/yemek-avatarlari.mjs`); lisans ya da atıf gerekmez. Sunucuda yalnız seçilen
  anahtar tutulur (`AppUsers.AvatarKey`, `Database/034_UserAvatar.sql`), böylece başka telefonda ve Admin'in
  personel listesinde de aynı avatar görünür. Sunucu bu 30 anahtardan başkasını kabul etmez. Seçilmemişse ad
  soyadın baş harfleri gösterilir. Seçim telefonda da saklanır, profil düğmesi uygulama açılırken beklemez.
- Kayıt olan kişi Admin'dir; kod doğrulanınca aynı bilgilerle giriş yapılır ve Admin ana ekranı açılır. Bu giriş
  başarısız olursa kayıt geçerli kalır, giriş ekranı bilgi mesajıyla açılır.

## 5. Dosyalar
`core/session.dart` (`AppSession`: login, setInitialPassword, logout, fetchProfile, updateProfile,
sendPasswordCode, changePassword, setAvatar, register, resendRegistrationCode, verifyRegistration, sendResetCode,
resetPassword),
`core/api_client.dart`, `screens/login_screen.dart`, `screens/set_password_screen.dart`,
`screens/register_screen.dart`, `screens/forgot_password_screen.dart`, `screens/profile_screen.dart`,
`screens/home_for_role.dart`, `widgets/auth_form.dart`, `widgets/user_avatar.dart` (`UserAvatar`, `MyAvatar`,
`showAvatarPicker`).

## 6. Test senaryoları

| No | Senaryo | Beklenen | Durum |
|---|---|---|---|
| KP-01 | Doğru e-posta ve şifreyle garson girişi | Masalar ekranı açılır; uygulama kapatılıp açılınca yine masalar | ✅ |
| KP-02 | Yanlış şifre | "E-posta veya şifre hatalı!" | ✅ |
| KP-03 | Kasiyer hesabıyla giriş | Web panelini kullanır mesajı; oturum saklanmaz | ✅ |
| KP-04 | Geçici şifreyle ilk giriş | Şifre belirleme ekranı; uygulama kapatılırsa tekrar giriş istenir | ✅ |
| KP-05 | Profilde ad değiştirme | Yeni ad ana ekranda ve profil düğmesinde görünür | ✅ |
| KP-06 | Şifre değiştirme, yanlış kod | Hata mesajı; kod tekrar girilebilir | ✅ |
| KP-07 | Çıkış | Giriş ekranı; geri tuşu korumalı ekrana döndürmez; bildirim gelmez | ✅ |
| KP-08 | Kayıt, doğru kod | Restoran ve Admin oluşur, Admin ana ekranı açılır | ✅ |
| KP-09 | Kayıt, 5 yanlış kod | Kayıt iptal; baştan başlanır (formda yazılanlar durur) | ✅ |
| KP-10 | Şifremi unuttum, kayıtsız e-posta | Kayıtlı e-postayla aynı mesaj | ✅ |
| KP-11 | Şifremi unuttum, yeni şifreyle giriş | Eski şifre çalışmaz, yeni şifre çalışır | ✅ |
| KP-12 | Deneme süresi dolmuş hesapta profil | Sunucunun mesajı görünür, çıkış yapılabilir | ✅ |
| KP-13 | Personeli web'den işten çıkarılırken telefonda oturumu açık | Sonraki istekte giriş ekranı, "Hesabınız artık etkin değil."; tekrar girişte "E-posta veya şifre hatalı!" | ✅ |
| KP-14 | Profilde avatara dokunup bir avatar seçme | "Avatarınız değişti."; profil düğmesinde hemen görünür; uygulama kapatılıp açılınca durur; Admin'in personel listesinde görünür | ✅ |
| KP-15 | Sunucuya listede olmayan avatar gönderme (`a31`, `../x`) | "Geçersiz avatar."; kayıt değişmez | ✅ |
| KP-16 | Avatar penceresinde "Baş harflerim" | Baş harfler geri gelir | ✅ |

Gerçek telefonda 23 Aralık tam testinde denenenler: KP-01, KP-02, KP-04, KP-07, KP-08 (yanlış kodda kalan hak
yazıyor), KP-11, KP-13; profilde kodla şifre değiştirme baştan sona (kod deneme sunucusunda dosyaya yazıldı).
