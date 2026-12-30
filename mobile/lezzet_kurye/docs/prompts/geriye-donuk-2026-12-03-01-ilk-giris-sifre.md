# Geriye Dönük: İlk Girişte Şifre Belirleme

- **Tarih:** 2026-12-03 (PDD dokümanlarından önce)
- **Kaynak:** commit `b868c28` "Kayıtta e-posta doğrulama, ilk girişte şifre belirleme, sade hata mesajları"
- **Komut metni:** O günkü mesaj yalnız "açık kalan 4 işlemden devam" idi; aynı gün yapılan güvenlik taramasında
  açık kalan maddelere atıf yapıyordu ve işin kendisini anlatmıyordu. Aşağıdaki özet, o maddelerden ve commit'ten
  2026-12-24'te derlendi. **Verilen komutun birebir kopyası değildir.**
- **Bugünkü gereksinim karşılığı:** AUTH-04
- **Amaç:** Geçici şifreyle ilk girişte kullanıcının kendi şifresini belirlemesini sağlamak.
- **Kabul kriterleri:** KP-04; OT-15.

## İstenen işin özeti

- Yeni işletme kaydı, e-postaya giden 6 haneli kodla doğrulansın.
- Yöneticinin verdiği geçici şifreyle ilk girişte kullanıcı kendi şifresini belirlesin; belirleyene kadar başka
  sayfa açılmasın, mobil uygulama da şifre ekranını göstersin.
- Hata mesajlarında teknik ayrıntı görünmesin; ayrıntı sunucu günlüğüne yazılsın.

## Çıktılar

- **Sunucu:**
  - `Database/017`: `AppUsers.MustChangePassword`.
  - Yeni personel geçici şifreyle girince web `Auth/SetPassword`'e yönlendirilir. Mobil istemci 403
    `password_change_required` alır.
  - Yeni işletme kaydı e-postaya giden 6 haneli kodla tamamlanır.
- **Mobil:**
  - Yeni ekran `screens/set_password_screen.dart`.
  - `core/session.dart`: `mustChangePassword`. Kullanıcı kendi şifresini belirleyene kadar oturum telefona
    kaydedilmez.
  - `screens/login_screen.dart` girişten sonra bu ekranı açar.

## Doğrulama (bugünkü durum)

- **Telefon senaryosu:** KP-04 (`modules/kimlik-profil.md`). 2026-12-23'te yeni eklenen bir garsonla gerçek
  telefonda denendi.
- **Otomatik test:** OT-15.
