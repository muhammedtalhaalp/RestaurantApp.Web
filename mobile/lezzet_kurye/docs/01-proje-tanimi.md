# 01 – Proje Tanımı

## 1. Proje adı
**LezzetPOS Mobil** – restoran personeli ve işletme sahibi için Flutter ile geliştirilen mobil uygulama.

## 2. Problem
Küçük ve orta ölçekli restoranlarda sipariş, masa, paket servis ve kasa işleri çoğunlukla kâğıt adisyon,
sözlü iletişim ve masaüstü kasa programıyla yürür. Bunun sonuçları:

- Garson siparişi mutfağa yürüyerek ya da bağırarak iletir; sipariş unutulur veya yanlış hazırlanır.
- Mutfakta hazır olan yemek garsona geç haber verilir, yemek soğur.
- Kurye hangi siparişin kendisine atandığını ve tahsil edeceği tutarı telefonundan göremez.
- İşletme sahibi günün cirosunu, kasadaki parayı ve personeli görmek için dükkânda olmak zorundadır.

## 3. Çözüm
LezzetPOS, restoranın web tabanlı yönetim sistemidir (POS, mutfak ekranı, masa krokisi, QR menü, raporlar).
**LezzetPOS Mobil**, bu sistemin aynı sunucusuna bağlanan ve her personelin kendi rolüne göre işini
telefondan yapmasını sağlayan istemcidir. Veriler cihazda değil, merkezi sunucuda (ASP.NET MVC + SQL Server)
tutulur; mobil uygulama ve web paneli aynı veriyi aynı iş kurallarıyla kullanır.

## 4. Hedef kullanıcılar ve roller

| Rol | Kim | Mobilde ne yapar |
|---|---|---|
| **Admin** (Yönetici) | İşletme sahibi / müdür | Günün özetini, raporları, siparişleri görür; personel ve menüyü yönetir |
| **Kasiyer** | Kasa sorumlusu | Siparişleri ve gün sonu raporunu görür, menüyü yalnızca görüntüler |
| **Garson** | Salon personeli | Masaları görür, sipariş alır, hazır yemekleri servis eder |
| **Kurye** | Paket servis personeli | Kendisine atanan teslimatları görür, yola çıkar, ödemeyi tahsil eder |

Mutfak rolleri (Mutfak Şefi, Mutfak) web'deki mutfak ekranını kullanır; mobil kapsamda değildir.

## 5. Kapsam

### 5.1 Mevcut olanlar (bu ders projesinden önce geliştirildi)
- Giriş, ilk girişte şifre belirleme, oturumun güvenli saklanması
- Profil: ad/e-posta güncelleme, e-posta koduyla şifre değiştirme, çıkış
- Kurye: teslimat listesi, yola çıkma, kapıda nakit/kart tahsilat
- Garson: masalar (bölüm filtreli), masa detayı, menüden sipariş verme, hazır siparişler ve servis onayı
- Anlık bildirim (Firebase Cloud Messaging): kuryeye atama/hazır/iptal, garsona "sipariş hazır"

### 5.2 Bu proje kapsamında eklenecekler
- Kayıt (yeni restoran hesabı, e-posta doğrulama kodu) ve şifremi unuttum
- Admin ve Kasiyer rollerinin mobile açılması
- Yönetici paneli (bugünkü ciro, sipariş sayısı, açık masalar)
- Gün Sonu raporu (tarih seçme, ödeme türleri, kasa)
- Sipariş listesi (arama ve filtre) ve sipariş detayı
- Personel yönetimi (listeleme, ekleme, düzenleme, pasif yapma)
- Ürün yönetimi (listeleme, arama, ekleme, düzenleme, satışa aç/kapat)
- Bildirimler ekranı (gelen bildirimlerin geçmişi) ve ayarlar ekranı
- PDD dokümantasyonu ve test senaryoları

### 5.3 Kapsam dışı
- Ödeme altyapısı (sanal POS, abonelik ödemesi)
- Yemeksepeti/Getir/Trendyol gibi platformlarla otomatik entegrasyon
- Mutfak ekranı, masa krokisi düzenleme, maliyet hesaplama, satış tahmini ve kamera modülleri (web'de kalır)
- iOS sürümü (Flutter ile mümkün, ancak hedef platform Android'dir)
- Çevrimdışı çalışma: uygulama sunucuya bağlı çalışır; bağlantı yoksa kullanıcıya açık bir hata gösterilir

## 6. Teknik özet
- **Mobil:** Flutter (Dart), Android
- **Sunucu:** ASP.NET MVC 5 (.NET Framework 4.7.2), Entity Framework 6
- **Veritabanı:** SQL Server – çok kiracılı (her restoran `CompanyId` ile ayrılır), 15'ten fazla ilişkili tablo
- **Kimlik doğrulama:** JWT (`Authorization: Bearer`), PBKDF2 ile saklanan şifreler
- **Yetkilendirme:** Sunucuda rol bazlı (`JwtAuthorize`); mobilde gizlenen buton güvenlik sayılmaz
- **Bildirim:** Firebase Cloud Messaging

Ayrıntılar: `03-teknik-mimari.md`, `04-veritabani-tasarimi.md`, `06-kimlik-yetki.md`.

## 7. Başarı ölçütleri
- En az 15 ekran, anlamlı bir gezinme akışıyla
- En az 4 rol; her rol yalnızca kendi ekranlarını görür, yetkisiz işlemler sunucuda 403 ile reddedilir
- Tüm veriler sunucudan gelir; mock/statik veri kullanılmaz
- Her ekranda yükleniyor, hata ve boş durumları ele alınır
- Gerçek bir Android cihazda çalışır; `flutter analyze` temizdir
- Her özelliğin gereksinim → komut → kod → test izi bu klasörde takip edilebilir

## 8. Proje geçmişi (özet)
| Tarih | Gelişme |
|---|---|
| 2026-10-28 | Kurye uygulaması ve Firebase bildirimleri |
| 2026-10-31 | Garson ekranları; koyu tasarım ve yeni giriş ekranı; uygulama simgesi |
| 2026-11-17 | Web ve mobil için ortak logo |
| 2026-12-03 | İlk girişte şifre belirleme |
| 2026-12-06 | PDD dokümantasyonuna başlandı (bu doküman) |
| 2026-12-08 | Teknik mimari ve veritabanı tasarımı dokümanları |
