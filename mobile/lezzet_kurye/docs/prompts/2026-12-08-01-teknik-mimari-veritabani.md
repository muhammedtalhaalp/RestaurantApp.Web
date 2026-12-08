# Teknik mimari ve veritabanı tasarımı

- **Tarih:** 2026-12-08
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** NFR-01…NFR-11 (mimari), NTF-03 (planlı `Notifications` tablosu), tüm ekranlar (CRUD tablosu)
- **Referans verilen kaynaklar:** `01-proje-tanimi.md`, `02-fonksiyonel-gereksinimler.md`, mevcut `lib/` kodu
  (`core/api_client.dart`, `core/session.dart`, `main.dart`, `services/`), sunucudaki `JwtHelper` ve
  `JwtAuthorizeAttribute`, canlı veritabanı şeması (SQL Server sistem tabloları)

## Komut
Öğrencinin verdiği komut:

```
Mobil PDD projesinde bugün 03-teknik-mimari.md ve 04-veritabani-tasarimi.md dokümanlarını hazırlayalım.
01 ve 02 numaralı dokümanları, lib/ altındaki mevcut kodu ve sunucudaki veritabanını referans al.

- Mimari dokümanında uygulamanın katmanlarını, sunucuyla iletişim kurallarını, rol bazlı gezinmeyi,
  bildirim akışını ve güvenlik önlemlerini anlat; önemli yerleri mermaid diyagramlarıyla göster.
- Veritabanı dokümanını tahminle değil, gerçek veritabanından okuyarak yaz: tablolar, alanlar,
  ilişkiler (ER diyagramı), durum değerleri ve hangi ekranın hangi tabloyu kullandığı.
  Bildirimler ekranı için gereken yeni tabloyu da planla.
- İncelemede eksik bulursan not et ama uygulama kodunu değiştirme.
- Doküman haritasını güncelle ve bu komutun kaydını prompts klasörüne ekle.
```

Yapay zekâ bilgileri tahminle değil, şu kaynaklardan okudu:

1. Mobil kodun katmanları, `ApiClient`'ın başlıkları, zaman aşımı ve hata dönüşümü, oturumun saklanması ve
   rol → ana ekran eşlemesi koddan okundu.
2. Token süresi (8 saat, HS256) sunucudaki `JwtHelper`'dan alındı.
3. Tablolar, sütunlar, tipler, yabancı anahtarlar, benzersiz indeksler ve CHECK kısıtları SQL Server sistem
   tablolarından (`sys.tables`, `sys.columns`, `sys.foreign_keys`, `sys.indexes`, `sys.check_constraints`)
   sorgulandı.

## Sonuç
- `docs/03-teknik-mimari.md` – genel bakış diyagramı, teknoloji yığını, mobil katmanlar ve kuralları, durum
  yönetimi, gezinme akışı, iletişim sözleşmesi (istek / cevap / hata dönüşümü / uç noktalar), sunucu tarafı
  yetki zinciri, bildirim akışı, ortamlar, güvenlik özeti, 6 mimari karar (MK-01…06), yapay zekâ komut kuralları
- `docs/04-veritabani-tasarimi.md` – 21 tablonun listesi ve mobil kullanımı, ER diyagramı, mobil kapsamındaki
  tabloların alanları, durum değerleri ve sipariş durum diyagramı, bütünlük kuralları, ekran × tablo CRUD
  tablosu, planlı `Notifications` tablosu, şema değişikliği süreci
- `docs/README.md` doküman haritası, `01-proje-tanimi.md` proje geçmişi güncellendi

Verilen kararlar:
- Planlı modüller için service ve ekran klasörü adları şimdiden belirlendi (03, bölüm 3); kod yazılırken bunlara uyulacak.
- `Notifications` tablosunun alanları ve kuralları tanımlandı; tablo, bildirim modülü yazılırken oluşturulacak.
- Geliştirme aracı olan `DemoOrderMarks` tablo sayısına katılmadı.

## İnceleme ve test
Şema incelenirken veritabanında 5 eksik bulundu ve `04` dokümanına **VT-01…VT-05** olarak yazıldı
(`AppOrders.TableId` ve `DailyClosings.ClosedByUserId` için yabancı anahtar yok, `AppUsers.Email` benzersiz
değil, iki tabloda `CompanyId` boş olabiliyor, `AppUsers.CompanyName` kopya alan). Web'i de etkiledikleri
için bu adımda düzeltilmediler; ayrı bir komutla ele alınacaklar.

Dokümandaki iddialar kodla karşılaştırıldı: debug manifestinde düz HTTP izni (release'de yok), 401'de
`pushAndRemoveUntil` ile girişe dönüş, hata durumunda "Tekrar Dene" düğmesi, `formatMoney` biçimi.
İlk taslakta yabancı anahtar sayısı 29 yazılmıştı; biri demo aracının tablosuna ait olduğu için 28 olarak düzeltildi.

Komuta göre kontrol: mimari dokümanında 4, veritabanı dokümanında 2 mermaid diyagramı var; katmanlar, iletişim
kuralları, rol bazlı gezinme, bildirim akışı ve güvenlik bölümleri mevcut. Veritabanı yeniden sorgulandı:
21 uygulama tablosu ve 28 yabancı anahtar, dokümanla aynı. Bildirimler için `Notifications` tablosu planlandı,
bulunan eksikler (VT-01…05) yalnızca not edildi.

Bu adımda uygulama kodu değişmedi; `flutter analyze` gerekmedi.

## Commit
Bu kaydın eklendiği commit: "Mobil PDD: teknik mimari ve veritabanı tasarımı"
