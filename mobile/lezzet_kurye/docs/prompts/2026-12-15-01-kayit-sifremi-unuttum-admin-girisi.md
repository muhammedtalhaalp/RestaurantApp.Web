# Kayıt, şifremi unuttum ve Admin girişi

- **Tarih:** 2026-12-15
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** AUTH-02 (A), AUTH-07, AUTH-08, AUTH-10 (A)
- **Referans verilen dokümanlar:** modules/kimlik-profil.md, 05-arayuz-kurallari.md, 06-kimlik-yetki.md; sunucuda
  `AuthController` (`ApiRegister`, `RegisterVerify`, `RegisterResendCode`, `ForgotPassword*`)

## Komut

```
bugün mobilde kayıt ol, şifremi unuttum ve admin girişini yapalım. modules/kimlik-profil.md'deki planlı ekranlara göre git, arayüzde 05-arayuz-kurallari.md'ye uy. sırayla şöyle:

1. önce sunucudaki kayıt ve şifre sıfırlama endpointlerine bak (ApiRegister, RegisterVerify, RegisterResendCode, ForgotPassword). webin kullandıklarını kullan, sunucuya yeni kod yazma, kuralları mobilde tekrar yazma.
2. AppSession'a kayıt, kod doğrulama, kodu tekrar gönderme ve şifre sıfırlama metodlarını ekle.
3. kayıt ekranını yap: restoran adı, ad soyad, e-posta, şifre ve tekrarı. maile gelen 6 haneli kod girilince hesap açılsın, tekrar giriş yaptırmadan içeri alsın. 5 kere yanlış girilirse forma dönebilsin, yazdıkları silinmesin.
4. kod gelmezse tekrar gönder olsun. sunucu dakikada bir izin veriyor, o yüzden 60 saniye geri sayım göster.
5. şifremi unuttum ekranını yap: önce e-posta, sonra kod ve yeni şifre. kayıtlı olmayan mail yazılınca belli etme, sunucunun mesajını göster.
6. admin de telefondan girebilsin, çünkü kayıt olan kişi admin oluyor. ana ekranı şimdilik sade olsun (karşılama, restoran adı, profil), raporları sonraki günlerde yapıcaz.
7. giriş ekranına kayıt ol ve şifremi unuttum bağlantılarını koy. kayıt ve şifre ekranlarında tekrar eden form parçalarını ortak dosyaya al.
8. KP-08'den KP-11'e kadar olan senaryoları çalıştırıp dene, test kaydını sonra sil. flutter analyze temiz olsun.
9. 01, 02, 03, 05, 06 ve modül dokümanlarını güncelle, komutun kaydını prompts'a ekle.
```

## Sonuç
**Yeni dosyalar**
- `screens/register_screen.dart`: form → 6 haneli kod → otomatik giriş.
- `screens/forgot_password_screen.dart`: e-posta → kod ve yeni şifre.
- `screens/admin/admin_home_screen.dart`: karşılama, restoran adı, profil düğmesi. Raporlar sonraki günlerde.
- `widgets/auth_form.dart`: form sayfası, mesaj kutusu, kod alanı, yeni şifre alanları, geri sayımlı "tekrar gönder".

**Değişen dosyalar**
- `core/session.dart`: Admin rolü; `register`, `resendRegistrationCode`, `verifyRegistration`, `sendResetCode`,
  `resetPassword`.
- `screens/home_for_role.dart`: Admin → Admin ana ekranı.
- `screens/login_screen.dart`: "Şifremi unuttum" ve "Kayıt olun" bağlantıları, yeşil bilgi mesajı, "Yönetici" rozeti.
- `screens/profile_screen.dart`: Admin simgesi; profil yüklenemediğinde de çıkış düğmesi.

**Kararlar**
- Sunucuya kod eklenmedi; web'in kullandığı uç noktalar yeterli.
- Kullanıcı adı ayrıca sorulmuyor. Web formunda olduğu gibi e-posta gönderiliyor (modül dokümanı düzeltildi).
- `RegisterVerify` token döndürmediği için kod doğrulanınca aynı bilgilerle `ApiLogin` çağrılıyor. Bu giriş
  başarısız olursa kayıt geçerli kalır, giriş ekranı bilgi mesajıyla açılır.
- Admin'e giden bildirim olmadığı için Admin'in telefonu bildirime kaydedilmiyor.

## İnceleme ve test
- Bulunan sorun: deneme süresi dolmuş hesapta profil yüklenemiyor, çıkış düğmesi de yalnız yüklenen profilde
  göründüğü için hesaptan çıkılamıyordu. Hata durumuna çıkış düğmesi eklendi.
- KP-08…11, gerçek ekranları test sunucusuna bağlayan geçici bir Flutter testiyle çalıştırıldı ve geçti.
  Kodlar, gönderilmek yerine dosyaya yazılan e-postalardan okundu. Aynı testte formdaki hata mesajları, 60 saniye
  sonra kodu tekrar gönderme, geri tuşuyla önceki adıma dönme ve KP-12 de denendi. Test kaydı silindi.
- Gerçek telefonda ve gerçek e-postayla denenmedi.
- `flutter analyze`: sorun yok.

## Commit
Bu kaydın eklendiği commit: "Mobil: kayıt, şifremi unuttum ve Admin girişi"
