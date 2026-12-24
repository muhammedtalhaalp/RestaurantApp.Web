# 08 – Teslim Kontrolü

Ders proje duyurusundaki şartlar tek tek ve projede karşılandıkları yer. Kontrol tarihi: **2026-12-24**.
Rakamlar o gün koddan, veritabanından ve git geçmişinden sayıldı.

## 1. Özet

| Şart | Beklenen | Projede | Durum |
|---|---|---|---|
| Flutter + Dart | ✓ | Flutter 3.47.8, Dart 3 | ✅ |
| Platform | Android veya iOS | Android; gerçek telefonda denendi (2026-12-23) | ✅ |
| Online backend | Uzak sunucu ya da bulut | ASP.NET MVC 5 sunucusu + SQL Server; anlık bildirim için Firebase Cloud Messaging | ✅ |
| Tablo | En az 15 | **34** tablo, 43 yabancı anahtar | ✅ |
| Ekran | En az 15 | **22** ekran | ✅ |
| Kimlik doğrulama | Kayıt, giriş, çıkış, oturum | JWT, e-posta kodlu kayıt, şifremi unuttum, ilk girişte şifre belirleme | ✅ |
| Yetkilendirme | Rol, ekran ve işlem bazında; sunucuda da | Her uç noktada sunucu denetimi; rol × uç nokta yetki testi | ✅ |
| Çoklu rol | Birden fazla rol | Mobilde Admin, Garson, Kurye; sistemde ayrıca Kasiyer, Mutfak Şefi, Mutfak | ✅ |
| PDD dokümanları | Markdown, prompt kayıtları | `docs/` 01–08, `modules/` (6 modül), `prompts/` (18 günlük + 5 geriye dönük kayıt) | ✅ |
| Test | Ekran, iş kuralı ve senaryo testleri | 34 otomatik test + modüllerde telefon senaryoları | ✅ |

## 2. Ayrıntı

### 2.1 Veri modeli (duyuru madde 1)

- **34 tablo:** [`04-veritabani-tasarimi.md`](04-veritabani-tasarimi.md) bölüm 2. Liste canlı veritabanından sayıldı;
  geliştirme aracı olan `DemoOrderMarks` sayılmadı.
- **Alanlar:** mobilin kullandığı tablolar için bölüm 4.
- **İlişkiler:** ER diyagramı bölüm 3; yabancı anahtarlar ve benzersiz indeksler bölüm 6.
- **Bütünlük kuralları:** bölüm 6.3. Örnekler: fiyat sunucudan alınır, ödenmiş kalem iade edilemez, siparişi olan
  personel silinmez, pasif yapılır.
- **CRUD:** ekran × tablo × işlem tablosu bölüm 7. Mobilde dört işlemin hepsi var:
  - Oluşturma: sipariş, personel, restoran kaydı.
  - Okuma: bütün ekranlar.
  - Güncelleme: sipariş durumu, profil, avatar, personel.
  - Silme: bildirim silme, personeli pasif yapma, cihaz kaydını silme.
- Veritabanını kuran betikler depoda: `Database/000_Baseline_Schema.sql` ve numaralı betikler. Bu proje için
  eklenenler: `033_Notifications.sql`, `034_UserAvatar.sql`.

### 2.2 Ekranlar (duyuru madde 2)

- **22 ekran:** [`02-fonksiyonel-gereksinimler.md`](02-fonksiyonel-gereksinimler.md) bölüm 12. Duyurudaki örnek
  türlerin hepsi var:

  | Örnek tür | Bizdeki ekran |
  |---|---|
  | Login / Register | Giriş, Kayıt + e-posta kodu, Şifremi unuttum, İlk şifre belirleme |
  | Dashboard | Admin ana ekranı, Garson ana ekranı, Teslimatlarım |
  | Profil | Profil (avatar, şifre değiştirme) |
  | Kullanıcı ve rol yönetimi | Personel listesi, Personel ekle/düzenle (rol seçimi) |
  | Listeleme ve detay | Masalar → Masa detayı, Hazır siparişler, Mutfak raporu → sipariş ayrıntısı |
  | Oluşturma ve güncelleme | Menü ve sepet (sipariş), Personel formu, Profil |
  | Arama ve filtreleme | Menüde arama, bölüm ve dolu/boş süzgeci, personelde rol çipleri ve arama |
  | Bildirim | Bildirimler |
  | Ayarlar | Uygulama ayarları |
  | Rapor / istatistik | Ciro, Gün Sonu, Satış Tahmini, Mutfak Performansı |

- **Navigasyon:** rol bazlı ana ekran (`screens/home_for_role.dart`); akışlar [`03-teknik-mimari.md`](03-teknik-mimari.md)
  bölüm 3.2.
- **Yükleniyor / hata / boş durumları:** [`05-arayuz-kurallari.md`](05-arayuz-kurallari.md) bölüm 5. Bunlar
  otomatik testlerle de doğrulanıyor (OT-32, OT-33).
- **Farklı ekran boyutları:** bölüm 7. Telefonda büyütülmüş yazı boyutuyla denendi (2026-12-23 kaydı).
- **Görsel tasarım:** ekran görüntüleri [README](../README.md#ekran-görüntüleri)'dedir.

### 2.3 Online çalışma (duyuru madde 3)

- Telefonda veri tutulmaz. Bütün okuma ve yazma işlemleri sunucunun uç noktalarıyla yapılır
  (`03-teknik-mimari.md` bölüm 4.4). Telefonda yalnız token, rol, ad ve sunucu adresi şifreli saklanır.
- Web paneli ve mobil uygulama aynı sunucuyu ve veritabanını kullanır. Garsonun telefondan verdiği sipariş web'deki
  mutfak ekranına düşer.
- **Güvenlik:**
  - Token `Authorization: Bearer` başlığıyla gider.
  - Release derlemesi yalnız HTTPS adreslere bağlanır.
  - Giriş denemeleri sınırlıdır.
  - Şifreler sunucuda PBKDF2 ile saklanır.
  - Ayrıntı: `03` bölüm 8 ve `06`.
- **Geliştirme ortamı:** sunucu geliştirme bilgisayarında çalışıyor. Telefon ona USB (`adb reverse`) ya da aynı
  ağ üzerinden bağlanıyor. Sunucu adresi uygulamadan değiştirilebilir (`03` bölüm 7).

### 2.4 Kimlik doğrulama ve yetkilendirme (duyuru madde 4–5)

- **Kayıt, giriş, çıkış, oturum:** [`06-kimlik-yetki.md`](06-kimlik-yetki.md) bölüm 2–4.
- **Rol × işlem yetki matrisi:** bölüm 5. Mobilde gizlenen her işlem sunucuda da reddedilir:
  - Garson token'ıyla rapor isteğine 403 döner (AR-07, AR-08, AR-13).
  - Garson personel ekleyemez (PE-07).
  - Başka restoranın kaydı "bulunamadı" döner (PE-05, PE-06).
- Sunucu tarafında `tests/api/yetki_testi.py` her rol için her uç noktayı dener. Son çalıştırma 2026-12-23:
  231/231.
- **Rollerin ekranları:** her rol kendi ana ekranını ve menüsünü görür. Kasiyer ve mutfak rolleri mobilde
  reddedilir (KP-03, OT-14).

### 2.5 Platform (duyuru madde 6)

- Android. Uygulama kimliği `com.lezzetpos.lezzet_kurye`.
- 2026-12-23'te 22 ekranın hepsi gerçek telefonda, üç rolle baştan sona denendi:
  [`prompts/2026-12-23-01-telefonda-tam-test.md`](prompts/2026-12-23-01-telefonda-tam-test.md).
- iOS klasörü yok. Duyuruda iOS zorunlu değil.

### 2.6 PDD (duyuru bölüm 3)

| Duyurudaki örnek | Bizde |
|---|---|
| 01-project-overview | [01-proje-tanimi.md](01-proje-tanimi.md) |
| 02-functional-requirements | [02-fonksiyonel-gereksinimler.md](02-fonksiyonel-gereksinimler.md) |
| 03-technical-architecture | [03-teknik-mimari.md](03-teknik-mimari.md) |
| 04-database-design | [04-veritabani-tasarimi.md](04-veritabani-tasarimi.md) |
| 05-ui-ux-guidelines | [05-arayuz-kurallari.md](05-arayuz-kurallari.md) |
| 06-authentication-authorization | [06-kimlik-yetki.md](06-kimlik-yetki.md) |
| modules/ | [modules/](modules/README.md): kimlik-profil, garson, kurye, admin-raporlar, personel, bildirimler-ayarlar |
| prompts/ | [prompts/](prompts/README.md): 18 günlük kayıt + 5 geriye dönük kayıt |
| testing | [07-test-ve-kalite.md](07-test-ve-kalite.md), `test/` |

- **Modül dosyalarındaki başlıklar:** duyurudaki listeyi karşılar. Her modülde amaç ve gereksinimler, ekranlar,
  uç noktalar, iş kuralları, dosyalar ve test senaryoları var.
- **İzlenebilirlik:** gereksinim → komut → kod → test zinciri iki yerde tutuluyor:
  - `prompts/README.md`'deki tablo;
  - her Dart dosyasının ilk satırındaki `// PDD kaydı:` notu.
- **Kayıtlarda neler var:** her komut kaydında komutun tam metni, referans verilen dokümanlar, sonuç, inceleme
  (bulunan ve düzeltilen hatalar, denenen senaryolar) ve commit adı.
- **Geriye dönük kayıtlar:** PDD sürecinden önce yazılan ekranlar (giriş, kurye, garson, tasarım, ilk şifre) için git geçmişinden
  çıkarıldı. Ekim'deki üç kayıtta komut metni yok; birebir komut olmadıkları kayıtlarda açıkça yazar. Konuşması
  duran iki kayıtta (17 Kasım, 3 Aralık) komut olduğu gibi alındı.

### 2.7 Günlük ilerleme (git geçmişi)

Mobil klasörüne commit atılan günler:

| Dönem | Günler | Konu |
|---|---|---|
| PDD öncesi | 28 Eki, 31 Eki, 17 Kas, 3 Ara | Kurye ve garson ekranları, tasarım, logo, ilk şifre ekranı |
| PDD dokümanları | 6, 8, 9, 14 Ara | 01–06, modüller, arayüz farklarının düzeltilmesi |
| Yeni ekranlar | 15, 16, 17, 19, 20, 21 Ara | Kayıt, Admin, Ciro, Gün Sonu, Personel, Mutfak raporları, Satış tahmini, Bildirimler, Teslimat geçmişi, Ayarlar |
| Test ve teslim | 23, 24 Ara | Telefonda tam test, avatarlar, otomatik testler, izlenebilirlik, README, teslim kontrolü |

Her günün işi kendi commit'iyle ve o günün komut kaydıyla eşleşir (`prompts/README.md` tablosu).

## 3. Bu kontrolde bulunan ve düzeltilenler

- `04-veritabani-tasarimi.md` 22 tablo diyordu; veritabanında 34 tablo var. Fark, doküman yazıldıktan sonra web
  için eklenen 12 tablo: fiş yazıcı, sistem kayıtları, yönetim paneli, destek. Tablolar listeye eklendi, mobilin
  kullandıkları (fiş ayarları, fiş kuyruğu, sistem kayıtları) işaretlendi. Ekran × tablo tablosuna sepetin yazdığı
  fiş ve kayıt tabloları eklendi.
- Mobil `README.md` Flutter'ın boş şablonuydu. Kurulum, telefona bağlanma, roller, ekran görüntüleri, testler ve
  doküman haritası yazıldı.
- PDD öncesi ekranların komut kaydı yoktu. Beş geriye dönük kayıt yazıldı ve dosya başı notları bu kayıtlara
  bağlandı.
