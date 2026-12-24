# Otomatik Testler ve İzlenebilirlik

- **Tarih:** 2026-12-24
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** NFR-01…NFR-11; testlerle doğrulanan AUTH, PROF, TBL, ORD, DLV, NTF gereksinimleri
- **Referans verilen dokümanlar:** hocanın örnek projesi (`flutter_pdp`: prompts/README, 01 ve 11 numaralı prompt
  kümeleri, test/), README.md (PDD çalışma akışı), 03-teknik-mimari.md (bölüm 3, 4, 10), 05-arayuz-kurallari.md,
  modules/*.md (test senaryoları), prompts/README.md

## Komut

```
hoca flutter ile pdd için örnek bir proje attı (indirilenler'de flutter_pdp). onu incele, bizim mobil projeyle karşılaştır, eksik kalan yerleri bizimkine de uygula. sırayla şöyle:

1. hocanın projesinde prompts klasörüne, prompt şablonuna (amaç, bağlam, promptlar, kabul kriterleri, kapsam dışı, çıktılar), izlenebilirlik tablosuna, kod dosyalarının başındaki // P-x.y notlarına ve AC kodlu testlere bak. bizde hangisi var hangisi yok çıkar.
2. mobilde hiç test klasörü yok. test/ açıp otomatik testler yaz, telefon ve sunucu olmadan çalışsın:
   - para, tarih, arama gibi biçimler (format.dart)
   - sunucu iletişimi: başlıklar, token, form/json gövde, 401/403/500 ve bağlantı yok mesajları, oturum çerezi
   - giriş: garson girişi kaydedilsin ve uygulama açılınca kalsın, yanlış şifre, kasiyer/mutfak reddi, geçici şifrede oturumun saklanmaması
   - sepet ve mutfağa gönder: adet, toplam, 0'da silinme, giden json'da fiyat olmasın, satışa kapalı üründe sunucunun mesajı
   - kurye ve bildirim cevaplarının okunması
   - ekranların açılışı: giriş ekranı, garson girişinden sonra masalar, bölüm çipi, kurye boş durum, bağlantı yokken tekrar dene, oturum düşünce giriş ekranı
3. sunucu yerine sahte bir sunucu kullan (http'nin MockClient'ı). uygulama koduna sadece bunun için gereken en küçük değişikliği yap. sepetin hesabı ekranın içindeyse test edilebilsin diye ayrı bir sınıfa al, davranış değişmesin.
4. test adları hocadaki gibi kodla başlasın: OT-01, OT-02… telefonda denediğimiz bir senaryoyu da doğruluyorsa kodunu parantezde yaz (ör. OT-14 (KP-03)).
5. docs'a 07-test-ve-kalite.md ekle: otomatik testler ile telefon senaryolarının farkı, kalite kapısı (flutter analyze 0 sorun, flutter test hepsi geçer, telefonda deneme, tablo güncel), OT kodları tablosu, otomatik test edilmeyenler.
6. her dart dosyasının ilk satırına hangi komut kaydından geldiğini yaz, sonradan değiştiren kayıtlar ikinci satırda olsun. bunu git geçmişinden çıkar: dosyayı ilk ekleyen commit ve değiştiren commit'ler hangi günün kaydına denk geliyorsa. pdd'den önce yazılan dosyalara uydurma kayıt yazma, öyle olduğunu yaz.
7. prompts/README.md'ye komut → oluşturulan dosyalar → değişen dosyalar → test tablosunu ekle, şablonu bizim gerçekten kullandığımız başlıklara göre düzelt.
8. ci'a flutter test adımını ekle. docs/README, 03 ve modules/README'yi de buna göre güncelle.
9. en sonda flutter analyze ve flutter test temiz olsun, komutun kaydını prompts'a ekle.
```

## Sonuç

- **Hocanın örneğiyle karşılaştırma:**
  - Bizde zaten olanlar: numaralı gereksinimler, modül dokümanları, günlük komut kayıtları, telefon senaryoları
    (KP, GA, KU, AR, PE, BA). Telefon senaryoları hocadaki kabul kriterlerinin (AC) karşılığı.
  - Eksik olanlar: otomatik testler, kod dosyalarında komut izi, komut → kod → test tablosu, `flutter test`
    kalite adımı. Bu kayıtta dördü de eklendi.
- **Otomatik testler** (`test/`, 34 test, 6 dosya):
  - `format_test.dart`: OT-01…05.
  - `api_client_test.dart`: OT-06…11.
  - `session_test.dart`: OT-12…17.
  - `waiter_test.dart`: OT-18…24.
  - `courier_notification_test.dart`: OT-25…27.
  - `screens_test.dart`: OT-28…34.
  - `fake_server.dart`: sahte sunucu. Cevapları ve istekleri tutar, "internet yok" durumu üretir, telefon deposunu
    bellekte tutar. `signInAs` ile rol verilir.
  - Ekran testleri 360×780 telefon ekranında çalışır (`usePhoneScreen`). Varsayılan test ekranında giriş düğmesi
    görünmüyordu.
- **Uygulama kodundaki değişiklikler** (davranış aynı):
  - `ApiClient` testte sahte istemci alabiliyor (`httpClient`, `@visibleForTesting`).
  - Sepet hesabı ekrandan `Cart` sınıfına taşındı (`waiter_models.dart`). `menu_screen.dart` ve sepet sayfası bu
    sınıfı kullanıyor.
- **İzlenebilirlik:**
  - 53 Dart dosyasının ilk satırına onu oluşturan kayıt eklendi, sonradan değiştiren kayıtlar ikinci satırda. Bilgi
    git geçmişinden çıkarıldı: her commit o günün komut kaydıyla eşleştirildi.
  - PDD sürecinden önce yazılan 25 dosyada "yok, PDD sürecinden önce yazıldı (tarih)" yazıyor; uydurma kayıt yok.
  - `prompts/README.md`'ye kayıt → gereksinimler → oluşturulan dosyalar → değişen dosyalar → doğrulama tablosu
    eklendi.
  - Şablon gerçekte kullanılan başlıklara getirildi: "Aynı gün verilen ek komutlar", "İnceleme" (`flutter test`
    dahil).
- **Dokümanlar:**
  - Yeni `07-test-ve-kalite.md`: iki tür test, kalite kapısı, OT tablosu, otomatik test edilmeyenler, yeni test
    ekleme adımları.
  - `README.md`: doküman haritası ve akışın 4. ve 5. adımları.
  - `03-teknik-mimari.md`: `test/` klasörü, kural 7 ve yeni kural 9.
  - `modules/README.md`: senaryo ↔ OT eşleşmesi.
- **CI:** `.github/workflows/ci.yml`'nin Mobil işine `flutter test` eklendi.

## İnceleme

- İlk çalıştırmada 6 ekran testi düştü:
  - Sahte sunucu okunmamış bildirim sayısını yanlış biçimde veriyordu. Doğrusu `data.unreadCount`, testteki cevap
    düzeltildi.
  - Varsayılan 800×600 test ekranında "Giriş Yap" düğmesi ekranın dışında kalıyordu. Testler telefon boyutunda
    çalıştırıldı.
- Uygulama kodunda hata bulunmadı.
- Son durum: `flutter test` **34/34 geçti**, `flutter analyze` **0 sorun**.
- Sepet değişikliği testle doğrulandı (OT-18, OT-19). Uygulama telefona yeniden kurulmadı; bir sonraki telefon
  denemesinde menü ve sepet ekranına bakılacak (GA-02).

## Commit

Bu kaydın eklendiği commit: "Mobil: Otomatik testler ve PDD izlenebilirliği"
