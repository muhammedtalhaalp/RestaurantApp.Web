# Mobil kapsamın yeniden belirlenmesi

- **Tarih:** 2026-12-08
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** AUTH-02, AUTH-10, FIN, EOD, FCST, KIT, STF, DLV-05, NTF, ekran listesi
- **Referans verilen dokümanlar:** 01, 02, 03, 04; web panelindeki Ciro ve Grafikler, Gün Sonu, Satış Tahmini,
  Personel Yönetimi, Mutfak Performansı ve Mutfak Raporu sayfaları
- **Amaç:** Mobil kapsamı Garson, Kurye ve Admin'e göre yeniden belirlemek.
- **Kabul kriterleri:** Dört dokümanda eski kapsamdan ifade kalmaz; ekran listesi 22 ekran (9 hazır, 13 planlı).

## Ön karar
Yapay zekâ öğrenciye mobil rolleri, Admin'in mobilde yapacağı işleri, garson/kurye eklentilerini ve teslim
tarihini sordu. Öğrencinin kararları:

- Roller: Garson, Kurye ve Admin. Adminin web'deki bütün işlerini mobile taşımak mantıksız; Admin mobilde
  çoğunlukla bilgi alacak.
- Admin sayfaları: Ciro, Gün sonu, Satış tahmini, Personel yönetimi, Mutfak performansı, Mutfak raporu.
- Garson ve kurye için: Bildirim geçmişi, Ayarlar, Kurye teslimat geçmişi.
- Teslim tarihi henüz belli değil; önemli işler öne alınacak.

## Komut
Öğrencinin verdiği komut:

```
Mobil PDD projesinde kapsamı yeniden belirledik; 01-proje-tanimi.md ve 02-fonksiyonel-gereksinimler.md dokümanlarını yeni kapsama göre güncelleyelim.

- Mobilde Garson, Kurye ve Admin rolleri olacak; Kasiyer ve mutfak rolleri web'de kalacak.
- Admin mobilde ağırlıklı olarak bilgi alacak: Ciro, Gün sonu, Satış tahmini, Mutfak performansı ve Mutfak raporu salt okunur olacak. Personel yönetimi (listeleme, ekleme, düzenleme, pasif yapma) Admin'in mobilde işlem yapabildiği tek sayfa olacak.
- Ürün yönetimi ve sipariş listesi kapsamdan çıksın.
- Tüm roller için Kayıt + e-posta kodu, Şifremi unuttum, Bildirimler ve Ayarlar; kurye için Teslimat geçmişi eklensin.
- Gereksinim numaralarını, ekran listesini (hedef 22 ekran) ve 03/04 dokümanlarındaki ilgili yerleri buna göre düzenle. Mevcut ekranları ✅, planlıları 🔜 olarak işaretle.
- Bu komutun kaydını prompts klasörüne ekle.
```

## Sonuç
- `01-proje-tanimi.md`: roller tablosu (3 mobil rol, sistemde 6), eklenecekler ve kapsam dışı listeleri,
  başarı ölçütleri (hedef 22 ekran), proje geçmişi
- `02-fonksiyonel-gereksinimler.md`: yeniden düzenlendi. Yeni bölümler FIN (ciro), FCST (satış tahmini),
  KIT (mutfak raporları), DLV-05 (teslimat geçmişi), STF-05 (Admin kendini pasif yapamaz), AUTH-10 (role göre
  ana ekran); PRD (ürün yönetimi) ve sipariş listesi kaldırıldı. 22 ekranlık liste (9 hazır, 13 planlı) ve
  "Kapsam değişiklikleri" tablosu eklendi.
- `03-teknik-mimari.md`: planlanan service/ekran klasörleri ve rol bazlı gezinme diyagramı (Kasiyer çıktı)
- `04-veritabani-tasarimi.md`: tabloların mobil kullanımı (satış tahmini ve maliyet tabloları artık raporlarda
  kullanılıyor; 21 tablonun 17'si), ekran × tablo CRUD tablosu

Verilen kararlar:
- Gereksinim numaraları yeniden düzenlendi (eski DASH → FIN, ORD-04…06 → ORD-01…03). Henüz koda ve teste atıf
  yapılmadığı için numaraları sabit tutmak yerine sade bir sıra tercih edildi; değişiklik 02'nin 13. bölümünde kayıtlı.
- Gün kapatma mobilde yapılmayacak; Admin raporu görür, kapatma web'de kalır.

## İnceleme
- Web'deki ilgili action'ların rolleri kontrol edildi; Admin mobilden aynı action'ları kullanabiliyor.
- STF-05'in sunucuda denetlenmediği görüldü; personel modülüne not düşüldü.
- Hazır ekran sayısı 10'dan 9'a düzeltildi; eski kapsam ifadeleri temizlendi. Kod değişmedi.

## Commit
Bu kaydın eklendiği commit: "Mobil PDD: kapsam güncellendi (Admin, Garson, Kurye; 22 ekran)"
