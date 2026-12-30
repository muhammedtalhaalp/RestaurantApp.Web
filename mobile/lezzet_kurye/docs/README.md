# LezzetPOS Mobil – PDD Dokümantasyonu

Bu klasör, LezzetPOS mobil uygulamasının **Prompt Driven Development (PDD)** dokümanlarını içerir.
Uygulamaya eklenen her özellik önce burada tanımlanır, yapay zekâya verilecek komut bu dokümanlara
dayanılarak yazılır, üretilen kod incelenip test edildikten sonra dokümanlar gerçek durumla eşitlenir.

## Doküman haritası

| Dosya | İçerik | Durum |
|---|---|---|
| [01-proje-tanimi.md](01-proje-tanimi.md) | Amaç, kullanıcılar, kapsam, kapsam dışı, başarı ölçütleri | Hazır |
| [02-fonksiyonel-gereksinimler.md](02-fonksiyonel-gereksinimler.md) | Numaralı gereksinimler, roller, kabul ölçütleri, fonksiyonel olmayan gereksinimler | Hazır |
| [03-teknik-mimari.md](03-teknik-mimari.md) | Flutter katmanları, sunucu, iletişim sözleşmesi, bildirimler, ortamlar, mimari kararlar | Hazır |
| [04-veritabani-tasarimi.md](04-veritabani-tasarimi.md) | 34 tablo, alanlar, ER diyagramı, durumlar, bütünlük kuralları, ekran × tablo CRUD | Hazır |
| [05-arayuz-kurallari.md](05-arayuz-kurallari.md) | Tasarım dili, renkler, bileşenler, yükleniyor/hata/boş durumları, metin ve erişilebilirlik, rapor ekranları | Hazır |
| [06-kimlik-yetki.md](06-kimlik-yetki.md) | Roller, giriş ve token, sunucu denetimleri, şifre akışları, rol × işlem yetki matrisi, web–mobil yetki farkları, yetki test senaryoları | Hazır |
| [07-test-ve-kalite.md](07-test-ve-kalite.md) | Otomatik testler (OT-01…34), telefon senaryoları, kalite kapısı, test edilmeyenler | Hazır |
| [modules/](modules/README.md) | Her modül için ayrıntılı tanım: kimlik-profil, garson, kurye, admin raporları, personel, bildirimler-ayarlar | Hazır |
| [../prompts/](../prompts/README.md) | Özellik başına teknik prompt kümeleri (P‑x.y), kabul kriterleri ve prompt → kod → test tablosu | Hazır |

## PDD çalışma akışı

1. **Tanımla** – Özellik ilgili modül dokümanında (`modules/`) gereksinim numaralarıyla yazılır.
2. **Prompt yaz** – `prompts/` altındaki ilgili kümeye P‑x.y promptu ve AC‑x.y kabul kriteri eklenir (yoksa yeni küme açılır).
3. **Üret** – Promptlar yapay zekâya (Claude Code) sırayla verilir, kod üretilir.
4. **İncele ve test et** – Kod okunur; `flutter analyze` 0 sorun, `flutter test` hepsi geçer (`07-test-ve-kalite.md`);
   kabul ölçütleri telefonda denenir.
5. **Eşitle** – Uygulama dokümandan ya da prompttan farklılaştıysa önce onlar güncellenir.
   Değişen kod dosyalarının ilk satırındaki P kodu ve `prompts/README.md`'deki izlenebilirlik tablosu güncellenir.

Kural: **önce gereksinim, sonra kod.** Dokümanda olmayan bir davranış koda eklenmez; eklenmesi gerekirse önce doküman güncellenir.
