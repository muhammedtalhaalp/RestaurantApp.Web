# Arayüz kuralları dokümanı

- **Tarih:** 2026-12-09
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** NFR (kullanılabilirlik, Türkçe arayüz), FIN-06, FIN-07, AUTH-10
- **Referans verilen dokümanlar:** 02-fonksiyonel-gereksinimler.md, 03-teknik-mimari.md; `lib/core/theme.dart`,
  `lib/core/format.dart`, `lib/widgets/`, `lib/screens/`

## Komut
Öğrencinin verdiği komut:

```
Mobil PDD projesinde 05-arayuz-kurallari.md dokümanını hazırlayalım. Dokümanı uydurma değil, mevcut Flutter kodundan (tema, ortak widget'lar, ekranlar) okuyarak yaz.

- Tasarım dili: renkler, yazı tipleri, boşluklar, köşe yuvarlaklıkları; web paneliyle (LezzetPOS mor teması) uyum.
- Ortak bileşenler: kart, buton, rozet, alt sayfa (bottom sheet), diyalog; hangi ekranda nasıl kullanıldığı.
- Yükleniyor, hata, boş liste ve oturum düştü durumlarında ne gösterileceği; yenileme (aşağı çekme) kuralı.
- Metin ve dil kuralları (Türkçe, para ve tarih biçimi, durum adları), erişilebilirlik (dokunma alanı, kontrast, yazı büyütme).
- Planlı Admin ekranları (Ciro, Gün sonu, Satış tahmini, Personel, Mutfak raporları) için grafik ve rapor ekranı kuralları.
- Kodla doküman arasında tutarsızlık bulursan düzeltme önerisi olarak not düş, kodu bu adımda değiştirme.
- Bu komutun kaydını prompts klasörüne ekle.
```

## Sonuç
- `05-arayuz-kurallari.md` oluşturuldu:
  - tasarım dili ve renk tablosu (`AppColors`),
  - yazı, boşluk ve köşe ölçüleri,
  - ortak bileşenler ve hangi ekranda kullanıldıkları,
  - ekran durumları (yükleniyor, hata, boş, 401, 403, ilk şifre) ve yenileme kuralları,
  - metin, para, tarih ve durum adı kuralları,
  - erişilebilirlik kuralları,
  - planlı Admin rapor ekranlarının kuralları,
  - yeni ekran kontrol listesi.
- `README.md`: doküman haritasında 05 "Hazır" olarak işaretlendi.

Verilen kararlar:
- Mobil tema koyu kalıyor; web açık tema. Ortak olan marka rengi, logo, durum renklerinin anlamı ve Türkçe metinler.
- Yemekler porsiyon, içecekler adet olarak yazılacak; web'deki "Adetle satılır" kategori kuralına uyuldu.
- Rapor ekranları kendiliğinden yenilenmeyecek; canlı ekranlar (garson 30 sn, kurye 45 sn) yenilenmeye devam edecek.

## İnceleme ve test
- Dokümandaki her ölçü ve renk `theme.dart`'tan, yenileme süreleri ve hata metinleri ekran ve `api_client.dart`
  kodundan kontrol edildi.
- İlk taslakta iki yanlış bulunup düzeltildi:
  - 403 `password_change_required` cevabının uygulamada şifre ekranını açtığı yazılmıştı. Kodda bu ekran yalnız
    girişten sonra (`mustChangePassword`) açılıyor; doküman buna göre düzeltildi.
  - Profil düğmesi "simge" diye anlatılmıştı. Kodda bu düğme baş harfli bir yuvarlak.
- Kodla doküman arasında 9 fark bulundu (UI-01…09). Örnekler:
  - ortak fonksiyonların kopyaları,
  - garson ekranlarında eski veri varken hata gösterilmemesi,
  - masa detayında aşağı çekerek yenilemenin olmaması,
  - ekranda elle yazılmış renkler,
  - açıklaması olmayan profil düğmesi.
  
  Hepsi düzeltme önerisi olarak dokümana yazıldı; komut gereği bu adımda kod değiştirilmedi.
- Bu adımda uygulama kodu değişmediği için `flutter analyze` çalıştırılmadı.

## Commit
Bu kaydın eklendiği commit: "Mobil PDD: arayüz kuralları dokümanı"
