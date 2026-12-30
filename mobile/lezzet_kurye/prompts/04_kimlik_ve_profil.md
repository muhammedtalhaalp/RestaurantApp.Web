# 04 – Kimlik ve Profil

**Amaç:** Giriş, ilk şifre belirleme, kayıt, şifremi unuttum ve profil ekranlarını yapmak.

**Bağlam:** P‑1.3 AppSession, P‑3.1 geri bildirim parçaları. Sunucu uç noktaları web giriş sayfasınınkiyle aynı:
`/Auth/ApiLogin`, `SetInitialPassword`, `ApiRegister`, `RegisterVerify`, `RegisterResendCode`,
`ForgotPasswordSendCode`, `ForgotPasswordReset`, `GetUserProfile`, `UpdateUserProfile`,
`SendPasswordResetCode`, `VerifyOtpCode`, `ConfirmNewPassword`, `SetAvatar`. Deneme sınırı, şifre kuralı ve kod süresi sunucudadır.

## Promptlar

### P‑4.1 – Giriş ekranı
```text
lib/screens/login_screen.dart: LoginScreen({message, info}).
Cam efektli kart: "Hoş geldiniz", e-posta, şifre ("göster" düğmeli), "Giriş Yap" (GradientButton),
"Şifremi unuttum", "Restoranınız kayıtlı değil mi? Kayıt olun". Altta "Sunucu: <adres>"
(dokununca showServerAddressDialog). Boş alan uyarısı. Başarılı girişte mustChangePassword ise
SetPasswordScreen, değilse homeForRole(). message (oturum düştü) ve info (şifre değişti)
üstte gösterilir.
```

### P‑4.2 – İlk şifre belirleme
```text
lib/screens/set_password_screen.dart: geçici şifreyle girene "Şifrenizi belirleyin":
yeni şifre ve tekrarı (en az 6 karakter). POST /Auth/SetInitialPassword. Başarıda oturum
kaydedilir ve ana ekran açılır; vazgeçerse oturum kapanır.
```

### P‑4.3 – Kayıt ve e-posta kodu
```text
lib/screens/register_screen.dart: form (restoran adı, ad soyad, e-posta, şifre, tekrar) →
POST /Auth/ApiRegister → 6 haneli kod adımı (EmailCodeField). Kod POST /Auth/RegisterVerify;
doğruysa aynı bilgilerle login() yapılır ve Admin ana ekranı açılır (giriş başarısızsa giriş
ekranı bilgi mesajıyla). "Kodu tekrar gönder" 60 sn geri sayımlı (ResendCodeButton →
/Auth/RegisterResendCode). Deneme hakkı bitince "Forma dön", yazılanlar silinmez.
```

### P‑4.4 – Şifremi unuttum
```text
lib/screens/forgot_password_screen.dart: önce e-posta (giriş ekranındaki adres hazır gelir) →
kod gönder; sonra kod + yeni şifre + tekrar → sıfırla → giriş ekranı "şifre değişti" bilgisiyle.
Sunucu adres kayıtlı olmasa da aynı cevabı verir; ekran da belli etmez.
lib/widgets/auth_form.dart: AuthFormPage, FormMessage, NewPasswordFields (en az 6 karakter,
tekrar eşleşmesi), EmailCodeField, ResendCodeButton — kayıt ve şifre ekranlarında ortak.
```

### P‑4.5 – Profil ve avatar
```text
lib/screens/profile_screen.dart: GET /Auth/GetUserProfile. Avatar (üstünde kalem rozeti),
ad, e-posta, rol, restoran. Ad/e-posta güncelle (UpdateUserProfile). Şifre değiştir: 4 haneli
kod e-postayla (SendPasswordResetCode) → kod doğrulama (VerifyOtpCode) → yeni şifre
(ConfirmNewPassword). "Uygulama Ayarları" (P‑7.5) ve "Güvenli Çıkış" (onaylı, goToLogin). Profil yüklenemese de çıkış ve ayarlar açılır.
lib/widgets/user_avatar.dart: Avatars (a01…a30, assets/avatars/*.png), UserAvatar (avatar ya da
baş harfler), MyAvatar (AppSession.avatar değişince yenilenir), showAvatarPicker (5 sütun,
ilk seçenek "Baş harflerim", seçili çerçeveli) → POST /Auth/SetAvatar {avatar}.
```

## Kabul Kriterleri
- **AC‑4.1** Yanlış şifrede sunucunun mesajı görünür, oturum açılmaz (OT‑13, OT‑29, KP‑02).
- **AC‑4.2** Geçici şifreyle girişte oturum şifre belirlenene kadar saklanmaz (OT‑15, KP‑04).
- **AC‑4.3** Kayıtta doğru kodla restoran ve Admin açılır, Admin ana ekranı gelir (KP‑08).
- **AC‑4.4** 5 yanlış kodda kayıt iptal olur, formda yazılanlar durur (KP‑09).
- **AC‑4.5** Şifremi unuttum kayıtsız e-postada da aynı mesajı verir (KP‑10); yeni şifre çalışır, eski çalışmaz (KP‑11).
- **AC‑4.6** Deneme süresi dolmuş hesapta profil sunucunun mesajını gösterir, çıkış yapılabilir (KP‑12).
- **AC‑4.7** Avatar seçimi profilde ve sağ üstte hemen görünür; geçersiz anahtar reddedilir; "Baş harflerim" geri getirir (KP‑14…KP‑16).
- **AC‑4.8** Oturum yoksa giriş ekranı açılır; boş alanla girişte uyarı verilir (OT‑28).

## Kapsam Dışı
- Sosyal hesapla giriş yok.
- Şifre kuralları ve deneme sınırı mobilde tekrar yazılmaz.

## Çıktılar
`lib/screens/login_screen.dart`, `lib/screens/set_password_screen.dart`, `lib/screens/register_screen.dart`,
`lib/screens/forgot_password_screen.dart`, `lib/screens/profile_screen.dart`, `lib/widgets/auth_form.dart`,
`lib/widgets/user_avatar.dart`, `assets/avatars/a01.png` … `a30.png`
