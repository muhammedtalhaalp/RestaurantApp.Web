# LezzetPOS Personel Uygulaması (Flutter)

LezzetPOS restoran yönetim sisteminin Android uygulaması. Aynı uygulamayı üç rol kullanır:

- **Garson:** masalardan sipariş alır; mutfak hazır deyince telefonuna bildirim gelir.
- **Kurye:** kendisine atanan paket siparişleri teslim eder, kapıda ödemeyi alır.
- **Restoran yöneticisi (Admin):** cironun, gün sonunun, satış tahmininin ve mutfak raporlarının özetini görür,
  personeli yönetir.

Uygulama, **Prompt Driven Development (PDD)** yaklaşımıyla geliştirildi. Her özellik [`prompts/`](prompts/README.md)
klasöründeki numaralı bir prompt kümesinden türetilmiştir; kod dosyalarının başındaki `// P-x.y` yorumları hangi
prompttan üretildiklerini gösterir. Gereksinimler, mimari, veritabanı ve arayüz kuralları [`docs/`](docs/README.md)
klasöründedir.

## Ekran görüntüleri

| Giriş | Garson: Masalar | Garson: Masa detayı | Garson: Menü ve sepet |
|---|---|---|---|
| ![Giriş](docs/ekran-goruntuleri/01-giris.png) | ![Masalar](docs/ekran-goruntuleri/02-garson-masalar.png) | ![Masa detayı](docs/ekran-goruntuleri/03-garson-masa-detayi.png) | ![Menü](docs/ekran-goruntuleri/04-garson-menu.png) |

| Kurye: Teslimatlarım | Admin: Ana ekran | Bildirimler | Profil |
|---|---|---|---|
| ![Teslimatlarım](docs/ekran-goruntuleri/05-kurye-teslimatlar.png) | ![Admin](docs/ekran-goruntuleri/06-admin-ana-ekran.png) | ![Bildirimler](docs/ekran-goruntuleri/07-bildirimler.png) | ![Profil](docs/ekran-goruntuleri/08-profil.png) |

Görüntüler uygulamanın kendi ekranlarıdır. Restoran, kişi ve sipariş bilgileri kurgusaldır; gerçek müşteri ya da
personel bilgisi yoktur.

## Özellikler

| Rol | Ekranlar |
|---|---|
| Herkes | Giriş, restoran kaydı (e-posta kodu), şifremi unuttum, ilk girişte şifre belirleme, profil (avatar, şifre değiştirme), uygulama ayarları |
| Garson | Masalar (bölüm ve dolu/boş süzgeci), masa detayı, menü ve sepet, "Mutfağa Gönder", hazır siparişler, bildirimler |
| Kurye | Teslimatlarım (yola çıktım, teslim ettim, kapıda tahsilat), teslimat geçmişi, bildirimler |
| Admin | Ana ekran (bugünün özeti), Ciro, Gün Sonu, Satış Tahmini, Mutfak Performansı, Mutfak Raporu, Personel listesi ve formu |

Toplam 22 ekran vardır; listesi [`docs/02-fonksiyonel-gereksinimler.md`](docs/02-fonksiyonel-gereksinimler.md)
bölüm 12'dedir.

| Özellik | Prompt |
|---|---|
| Proje iskeleti, sunucu istemcisi (JWT, `X-Client-App`), oturum, tema ve biçimler, role göre ana ekran | [01](prompts/01_mimari_ve_kurulum.md) |
| Sunucu cevaplarının Dart modelleri, garson sepeti (`Cart`) | [02](prompts/02_veri_modelleri.md) |
| Ortak geri bildirim parçaları, ana düğme, yükleniyor/hata/boş durumları | [03](prompts/03_ortak_arayuz.md) |
| Giriş, ilk şifre, kayıt + e-posta kodu, şifremi unuttum, profil ve avatar | [04](prompts/04_kimlik_ve_profil.md) |
| Garson: masalar, masa detayı, menü ve sepet, mutfağa gönder, hazır siparişler | [05](prompts/05_garson.md) |
| Kurye: teslimatlarım, teslimat kartı, teslim ve tahsilat, teslimat geçmişi | [06](prompts/06_kurye.md) |
| Anlık bildirim (FCM), bildirim geçmişi, zil, ayarlar ve sunucu adresi | [07](prompts/07_bildirimler_ve_ayarlar.md) |
| Admin ana ekranı, Ciro, rapor parçaları | [08](prompts/08_admin_ana_ekran_ve_ciro.md) |
| Gün Sonu ve ayın günleri | [09](prompts/09_gun_sonu.md) |
| Mutfak Performansı ve Mutfak Raporu | [10](prompts/10_mutfak_raporlari.md) |
| Satış Tahmini | [11](prompts/11_satis_tahmini.md) |
| Personel: liste, ekleme, düzenleme, işten çıkarma | [12](prompts/12_personel.md) |
| Sahte sunucu, birim ve ekran testleri (AC kodlarına bağlı), kalite kapısı | [13](prompts/13_test_ve_kalite.md) |

## Nasıl çalışır

```
Telefon (Flutter)  ──HTTP + JWT──>  LezzetPOS sunucusu (ASP.NET MVC 5)  ──>  SQL Server (34 tablo)
                   <──Firebase Cloud Messaging (anlık bildirim)──
```

- Uygulama veriyi telefonda tutmaz; her şeyi sunucudan okur ve sunucuya yazar. Web paneli ve mobil uygulama
  aynı sunucuyu ve aynı veritabanını kullanır.
- Giriş JWT ile yapılır. Her istekte token gider; yetki her istekte **sunucuda** denetlenir. Mobilde bir düğmenin
  gizlenmesi yalnızca kolaylık içindir (bkz. [`docs/06-kimlik-yetki.md`](docs/06-kimlik-yetki.md)).
- Kod katmanları: `core/` (sunucu bağlantısı, oturum, tema, biçimler) → `models/` → `services/` → `screens/`,
  `widgets/`. Ayrıntı: [`docs/03-teknik-mimari.md`](docs/03-teknik-mimari.md).

## Kurulum

### Gerekenler

- Flutter **3.47.8** (stable), Android SDK, bir Android telefon ya da emülatör.
- LezzetPOS sunucusu: bu deponun kökündeki ASP.NET projesi (`RestaurantApp.Web.sln`) ve SQL Server Express. Sunucu
  kurulumu ana deponun [`CLAUDE.md`](../../CLAUDE.md) dosyasındaki "Build & Run" bölümündedir.

### Sunucuyu çalıştırma

1. Veritabanını oluşturun: `Database/000_Baseline_Schema.sql`, ardından numaralı betikler
   (`sqlcmd -S .\SQLEXPRESS -E -I -i <dosya>`).
2. `RestaurantApp.Web/Secrets.config.example` dosyasını `Secrets.config` olarak kopyalayıp doldurun.
3. `RestaurantApp.Web.sln`'i Visual Studio'da açıp IIS Express ile çalıştırın. Sunucu `http://localhost:50693`
   adresinde açılır.
4. Telefon bildirimleri isteniyorsa Firebase hizmet hesabı anahtarını
   `RestaurantApp.Web/App_Data/firebase/service-account.json` yoluna koyun (gizlidir, depoda yoktur). Anahtar
   yoksa uygulama çalışır, yalnız anlık bildirim gitmez.

### Uygulamayı telefona kurma

```bash
cd mobile/lezzet_kurye
flutter pub get
flutter build apk --debug
flutter install -d <cihaz>          # cihaz adı: flutter devices
```

### Telefonu sunucuya bağlama

İki yol vardır:

- **USB ile (önerilen):** telefonu USB hata ayıklama açık olarak bağlayın ve şunu çalıştırın:
  ```bash
  adb reverse tcp:50693 tcp:50693
  ```
  Telefondaki `localhost:50693` bilgisayardaki sunucuya gider. Uygulamanın varsayılan adresi zaten budur.
- **Aynı Wi-Fi ağı üzerinden:** giriş ekranının altındaki "Sunucu" yazısına dokunup bilgisayarın ağ adresini
  yazın (ör. `http://192.168.1.20:50693`). IIS Express'in dış bağlantıya açık olması gerekir.

Düz `http://` yalnız debug derlemesinde çalışır; release derlemesi yalnız `https://` adreslere bağlanır.

### Giriş

- Yeni bir restoran için giriş ekranında **"Kayıt olun"**'a dokunun. E-postaya gelen kodla restoran ve Admin
  hesabı açılır.
- Garson ve kurye hesaplarını Admin açar (mobilde Personel ekranından ya da web panelinden). Yeni personel ilk
  girişte kendi şifresini belirler.
- Kasiyer ve mutfak hesapları mobilde reddedilir; bu roller web panelini kullanır.

## Testler ve kalite (P-13.4)

```bash
flutter analyze      # 0 sorun olmalı
flutter test         # 34 otomatik test, telefon ve sunucu gerekmez
```

Testler sahte bir sunucuyla çalışır (`test/fake_server.dart`). Test adları doğruladıkları kabul kriteriyle başlar
(ör. `AC-1.5 OT-14 (KP-03) …`). Hangi testin hangi gereksinimi ve telefon
senaryosunu doğruladığı [`docs/07-test-ve-kalite.md`](docs/07-test-ve-kalite.md)'dedir. Her iki komut GitHub
Actions'ta her gönderimde de çalışır.

## Dokümantasyon (PDD)

| Doküman | İçerik |
|---|---|
| [01 Proje tanımı](docs/01-proje-tanimi.md) | Amaç, kullanıcılar, kapsam |
| [02 Fonksiyonel gereksinimler](docs/02-fonksiyonel-gereksinimler.md) | Numaralı gereksinimler, ekran listesi |
| [03 Teknik mimari](docs/03-teknik-mimari.md) | Katmanlar, sunucu iletişimi, bildirimler |
| [04 Veritabanı tasarımı](docs/04-veritabani-tasarimi.md) | 34 tablo, ilişkiler, ER diyagramı |
| [05 Arayüz kuralları](docs/05-arayuz-kurallari.md) | Renkler, bileşenler, yükleniyor/hata/boş durumları |
| [06 Kimlik ve yetki](docs/06-kimlik-yetki.md) | Roller, giriş, rol × işlem yetki matrisi |
| [07 Test ve kalite](docs/07-test-ve-kalite.md) | Otomatik testler, telefon senaryoları, kalite kapısı |
| [modules/](docs/modules/README.md) | Modül başına ekranlar, uç noktalar, iş kuralları, test senaryoları |
| [prompts/](prompts/README.md) | Özellik başına teknik prompt kümeleri ve prompt → kod → test tablosu |

## Klasör yapısı

```
lib/
├── core/        sunucu bağlantısı (ApiClient), oturum (AppSession), tema, biçimler
├── models/      sunucu cevaplarının Dart sınıfları
├── services/    modül başına sunucu uç noktaları
├── screens/     ekranlar (waiter/, admin/, notifications/)
└── widgets/     ortak parçalar
test/            otomatik testler
prompts/         PDD prompt kümeleri (P-x.y)
docs/            PDD dokümanları
```
