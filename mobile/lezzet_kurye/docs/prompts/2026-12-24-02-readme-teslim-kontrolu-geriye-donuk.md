# README, Teslim Kontrolü ve Geriye Dönük Kayıtlar

- **Tarih:** 2026-12-24
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** ders proje duyurusunun bütün şartları; AUTH-04 (geriye dönük); NFR (arayüz)
- **Bağlam:** proje duyurusu (`mobil proje açıklması.txt`), README.md, 02 (bölüm 12),
  03 (bölüm 7), 04, 05, 06, 07, modules/*.md, prompts/README.md, git geçmişi
- **Amaç:** README'yi, teslim kontrolünü ve PDD öncesi ekranların geriye dönük kayıtlarını yazmak.
- **Kabul kriterleri:** Duyurudaki her şart 08'de karşılanmış; 8 ekran görüntüsü kurgusal veriyle gerçek ekranlardan çizilir.

## Promptlar

```
1. mobil klasördeki README hâlâ flutter'ın boş şablonu. baştan yaz: uygulama ne, roller ve ekranlar, nasıl çalışıyor (sunucu, jwt, bildirim), kurulum (flutter sürümü, sunucuyu çalıştırma, apk kurma), telefonu sunucuya bağlama (usb ile adb reverse ve aynı wifi), giriş ve hesaplar, testler, doküman haritası, klasör yapısı.
2. readme'ye ekran görüntüleri koy. dünkü telefon görüntülerinde eski profil düğmesi ve hata mesajları var, gerçek isimler de görünebilir, onları kullanma. uygulamanın gerçek ekranlarını kurgusal verilerle telefon boyutunda çizen bir araç yaz (sahte sunucuyla), uygulamanın yazı tiplerini yükle, görüntüleri docs/ekran-goruntuleri'ne kaydetsin. normal testlerin içine girmesin, ayrı komutla çalışsın. görüntülere tek tek bak, bozuk bir şey varsa düzelt.
3. hocanın proje duyurusunu baştan sona oku, her şartı tek tek bizim projeyle karşılaştır: tablo sayısı, ekran sayısı, online backend, kimlik doğrulama, yetki (sunucuda da), çoklu rol, platform, pdd dokümanları, prompt kayıtları, testler, günlük commitler. sayıları tahmin etme, veritabanından, koddan ve git geçmişinden say. dokümanla gerçek arasında fark bulursan dokümanı düzelt.
4. pdd'den önce yazılan ekranlar için (kurye, garson, tasarım, logo, ilk şifre) git geçmişinden geriye dönük kayıtlar yaz. konuşma kaydı duruyorsa o günkü komutu olduğu gibi koy, durmuyorsa commit'ten özet yaz ve komutun birebir kopyası olmadığını açıkça belirt. uydurma komut yazma. dart dosyalarının başındaki "pdd öncesi" notlarını bu kayıtlara bağla, izlenebilirlik tablosunu güncelle.
5. en sonda flutter analyze ve flutter test temiz olsun, docs/README ve CLAUDE.md'yi güncelle.
```

## Çıktılar

- **README (`mobile/lezzet_kurye/README.md`):** Flutter şablonunun yerine yazıldı. İçinde:
  - uygulamanın ne olduğu, roller ve ekranlar;
  - çalışma şekli (sunucu, JWT, FCM);
  - kurulum: sunucu, APK, telefonu USB ya da Wi-Fi ile bağlama, giriş ve hesaplar;
  - testler, doküman haritası ve klasör yapısı.
- **Ekran görüntüleri (`docs/ekran-goruntuleri/`, 8 adet):**
  - Ekranlar: giriş, garson masalar, masa detayı, menü ve sepet, kurye teslimatlarım, Admin ana ekranı,
    bildirimler, profil.
  - (Araç 2026-12-30'da kaldırıldı: uygulamanın parçası değildi; ürettiği görüntüler README'de duruyor.)
  - `tool/ekran_goruntuleri/ekran_goruntuleri_test.dart` uygulamanın gerçek ekranlarını sahte sunucudan gelen
    kurgusal verilerle 360×780 boyutunda çizer. Plus Jakarta Sans ve Material simgelerini yükler, avatar ve logo
    resimlerini önceden çözer, sonra PNG olarak yazar.
  - Bu araç `test/` dışında durur; `flutter test tool/ekran_goruntuleri` ile çalışır. Restoran "Lezzet Durağı" ve
    bütün kişiler kurgusaldır.
  - Dünkü telefon görüntüleri kullanılmadı: eski profil düğmesi, hata mesajları ve gerçek hesap adları vardı.
- **Görüntülere bakarken bulunan hata:** kurye kartının üst şeridindeki yazı ("Hazır · Restorandan alın", süre)
  uygulamanın yazı tipini kullanmıyordu. `DefaultTextStyle` tek başına verildiği için yazı telefonun varsayılan
  yazı tipine düşüyordu. `DefaultTextStyle.merge` ile düzeltildi (`widgets/order_card.dart`).
- **Teslim kontrolü** (`docs/08-teslim-kontrolu.md`; 2026-12-30'da kaldırıldı: proje belgesi değil, kendi kontrol listemizdi. Bulunan farkların düzeltmesi 04'te kaldı):
  - Duyurudaki her şart, projede karşılandığı yer ve kanıtıyla yazıldı. Sayılar veritabanından, koddan ve git
    geçmişinden sayıldı: 34 tablo, 43 yabancı anahtar, 22 ekran, 34 otomatik test, mobil klasörüne commit atılan
    16 gün.
  - Bulunan fark: `04-veritabani-tasarimi.md` 22 tablo diyordu. Doküman yazıldıktan sonra web için eklenen 12
    tablo listeye işlendi; mobilin sunucu üzerinden kullandıkları (fiş ayarları, fiş kuyruğu, sistem kayıtları)
    işaretlendi. Ekran × tablo tablosundaki sepet satırına fiş ve kayıt tabloları eklendi. `docs/README.md`
    sayısı düzeltildi.
- **Geriye dönük kayıtlar (5):**
  - `geriye-donuk-2026-10-28-01` (kurye), `geriye-donuk-2026-10-31-01` (garson), `geriye-donuk-2026-10-31-02`
    (koyu tasarım ve simge): bu günlerin konuşması saklanmamış. Kayıtlarda commit'ten özet var ve
    "birebir kopyası değildir" diye yazıyor.
  - `geriye-donuk-2026-11-17-01` (ortak logo) ve `geriye-donuk-2026-12-03-01` (ilk girişte şifre): konuşma kaydı
    duruyor, komut olduğu gibi alındı.
  - 25 Dart dosyasının ilk satırındaki "PDD sürecinden önce yazıldı" notu ilgili geriye dönük kayda bağlandı. PDD
    öncesi değişiklikler de "Değiştiren kayıtlar" satırına eklendi.
  - `prompts/README.md`'nin geriye dönük bölümü ve izlenebilirlik tablosu güncellendi.
- **Diğer:** `docs/README.md` haritasına 08 eklendi. `CLAUDE.md`'ye ekran görüntüsü aracı ve geriye dönük
  kayıtlar yazıldı.

## İnceleme
- Ekran görüntülerindeki boş avatar ve yanlış sunucu adresi düzeltildi; sekiz görüntüye tek tek bakıldı.
- `flutter analyze` 0 sorun, `flutter test` 34/34, ekran görüntüsü aracı 8/8.
- Telefonda bakılacaklar: menü ve sepet (GA-02), bildirim çubuğundan masa açılması (BA-12), kurye kartının üst şeridi.

## Commit

Bu kaydın eklendiği commit: "Mobil: README, teslim kontrolü ve geriye dönük kayıtlar"
