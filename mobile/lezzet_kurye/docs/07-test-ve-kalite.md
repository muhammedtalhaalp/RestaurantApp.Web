# 07 – Test ve Kalite

Bu doküman, mobil uygulamanın nasıl doğrulandığını anlatır: otomatik testler, telefonda yapılan denemeler,
kalite kapısı ve gereksinim → prompt → kod → test izlenebilirliği.

## 1. İki tür test

| Tür | Nerede | Ne zaman | Neyi doğrular |
|---|---|---|---|
| **Otomatik testler (OT-xx)** | `test/` klasörü, `flutter test` | Her değişiklikten sonra ve GitHub'a her gönderimde (CI) | Biçimlendirme, sunucu iletişimi, giriş/oturum, sepet, sunucu cevaplarının okunması, ekranların açılışı |
| **Telefon senaryoları** (KP, GA, KU, AR, PE, BA) | `modules/*.md`, bölüm 6 | Her mobil gün sonunda, gerçek telefonda | Sunucuyla birlikte uçtan uca akış: mutfağa düşen sipariş, telefona gelen bildirim, web'le aynı rakamlar |

Otomatik testler gerçek sunucuya bağlanmaz. `test/fake_server.dart` sahte bir sunucudur: istenen uç noktaya
hazır JSON cevabı verir, gelen istekleri saklar ve istenirse "internet yok" hatası üretir. Uygulamanın
`ApiClient`'ı testte bu sahte sunucuya bağlanır (`httpClient`, yalnız testler için). Telefonun şifreli
deposu testte bellekte tutulur. Böylece testler telefon, veritabanı ya da internet olmadan birkaç saniyede biter.

Her test adı doğruladığı kabul kriteriyle (`prompts/` içindeki AC‑x.y) ve OT koduyla başlar. Bir telefon senaryosu da
doğrulanıyorsa onun kodu parantez içinde yazar, ör. `AC-1.5 OT-14 (KP-03) kasiyer ve mutfak hesapları mobilde reddedilir`.

## 2. Kalite kapısı

Bir mobil iş "bitti" sayılmadan önce:

1. `flutter analyze` → **0 sorun**
2. `flutter test` → **bütün testler geçer**
3. İlgili modülün telefon senaryoları gerçek telefonda denenir.
4. `prompts/README.md`'deki izlenebilirlik tablosu ve değişen kod dosyalarının ilk satırındaki P kodu güncellenir.

1 ve 2 numaralı adımlar GitHub Actions'ta da (`.github/workflows/ci.yml`, "Mobil" işi) her gönderimde çalışır.

Çalıştırma (proje klasöründe):

```bash
flutter analyze
flutter test
```

## 3. Otomatik testler

| Kod | Kabul kriteri | Test | Dosya | Doğruladığı gereksinim / senaryo |
|---|---|---|---|---|
| OT-01 | AC-1.6 | Para Türkçe biçimde (1.234,50 ₺) | `format_test.dart` | NFR (05 bölüm 6) |
| OT-02 | AC-1.6 | Tarih: bugünse saat, değilse gün.ay.yıl | `format_test.dart` | 05 bölüm 6 |
| OT-03 | AC-1.6 | Arama Türkçe harf ve büyük/küçük harf ayırmaz | `format_test.dart` | 05 bölüm 6, GA (menü araması) |
| OT-04 | AC-8.5 | Süre, yüzde, malzeme miktarı biçimleri | `format_test.dart` | FIN, FCST, KIT |
| OT-05 | AC-1.6 | Baş harfler | `format_test.dart` | PROF |
| OT-06 | AC-1.1 | Her istekte `X-Client-App` ve `Bearer` token | `api_client_test.dart` | 03 bölüm 4.1, 06 |
| OT-07 | AC-1.2 | Form gövdesi; `CreateOrder` JSON | `api_client_test.dart` | 03 bölüm 4.1 |
| OT-08 | AC-1.3 | 401 → oturum düşer, sunucunun mesajı | `api_client_test.dart` | 03 bölüm 4.3, AUTH |
| OT-09 | AC-1.3 | 403, `success:false`, 500 → gösterilecek mesaj | `api_client_test.dart` | 03 bölüm 4.3 |
| OT-10 | AC-1.3 | Sunucuya ulaşılamıyor mesajı | `api_client_test.dart` | NFR, 05 bölüm 5 |
| OT-11 | AC-1.7 | Sunucu oturum çerezi saklanır, çıkışta silinir | `api_client_test.dart` | PROF (şifre değiştirme kodu) |
| OT-12 | AC-1.4 | Garson girişi kaydedilir, yeniden açılınca oturum durur | `session_test.dart` | KP-01 |
| OT-13 | AC-4.1 | Yanlış şifre mesajı, oturum açılmaz | `session_test.dart` | KP-02 |
| OT-14 | AC-1.5 | Kasiyer ve mutfak hesapları reddedilir | `session_test.dart` | KP-03 |
| OT-15 | AC-4.2 | Geçici şifrede oturum şifre belirlenene kadar saklanmaz | `session_test.dart` | KP-04 |
| OT-16 | AC-1.8 | Eski rolsüz oturum kurye sayılır | `session_test.dart` | AUTH (eski sürümden geçiş) |
| OT-17 | AC-7.7 | Sunucu adresi saklanır | `session_test.dart` | BA-07 |
| OT-18 | AC-2.1 | Sepet: satır, adet, tutar, 0'da silme | `waiter_test.dart` | ORD |
| OT-19 | AC-5.2 | Mutfağa gönder: masa, ürünler, adetler; fiyat gönderilmez | `waiter_test.dart` | GA-02 |
| OT-20 | AC-5.6 | Satışa kapalı üründe sunucunun mesajı | `waiter_test.dart` | GA-06 |
| OT-21 | AC-2.2 | Boş masa hata değil, boş siparişdir | `waiter_test.dart` | TBL |
| OT-22 | AC-5.8 | Pasif kategoriler menüde yok, tükenen ürün işaretli | `waiter_test.dart` | ORD |
| OT-23 | AC-2.3, AC-5.5 | Mutfak durumu; "servis ettim" hedefi | `waiter_test.dart` | GA-04, GA-05 |
| OT-24 | AC-2.7 | Masa durumu ve bölüm | `waiter_test.dart` | TBL, GA-01 |
| OT-25 | AC-2.4, AC-6.4 | Online ödemede tahsilat yok | `courier_notification_test.dart` | KU-04 |
| OT-26 | AC-2.5, AC-6.6 | Geçmiş toplamları ve kasaya teslim | `courier_notification_test.dart` | KU-06, KU-07 |
| OT-27 | AC-2.6, AC-7.2 | Bildirim: okunma, açık sipariş, masa | `courier_notification_test.dart` | BA-04, BA-08 |
| OT-28 | AC-4.8 | Oturum yoksa giriş ekranı; boş alan uyarısı | `screens_test.dart` | AUTH |
| OT-29 | AC-4.1 | Yanlış şifre mesajı ekranda | `screens_test.dart` | KP-02 |
| OT-30 | AC-1.4 | Garson girişinden sonra Masalar | `screens_test.dart` | KP-01 |
| OT-31 | AC-5.1 | Bölüm çipi masaları süzer | `screens_test.dart` | GA-01 |
| OT-32 | AC-3.3 | Kurye ana ekranı boş durumu | `screens_test.dart` | 05 bölüm 5 |
| OT-33 | AC-3.1 | Bağlantı yokken hata ve "Tekrar Dene", sonra ekran dolar | `screens_test.dart` | GA-07 |
| OT-34 | AC-3.2 | Oturum sunucuda düşünce giriş ekranı ve sebep | `screens_test.dart` | KP-13 |

Son çalıştırma (2026-12-24): **34/34 geçti**, `flutter analyze` 0 sorun.

## 4. Otomatik test edilmeyenler

Bunlar sunucu, Firebase ya da gerçek telefon gerektirdiği için yalnız telefon senaryolarıyla denenir:

- Telefon bildirimlerinin gelmesi ve bildirim çubuğundan açılış (BA-01, BA-02, BA-12).
- Sunucudaki iş kuralları ve yetkiler (403'ler, fiyatın veritabanından alınması, kurye adımları). Bunlar sunucu
  tarafında `tests/RestaurantApp.Tests` (birim testleri) ve `tests/api/yetki_testi.py` (rol × uç nokta) ile
  denetlenir.
- Rakamların web'le aynı olması (AR-01…AR-11): iki istemci de aynı uç noktayı okur; telefonda karşılaştırılır.
- Yazı boyutu büyütülünce taşma (05 bölüm 7).

## 5. Yeni test eklerken

1. Adı doğruladığı AC koduyla ve bir sonraki boş OT numarasıyla başlat (`AC-x.y OT-35 …`); telefon senaryosunu da doğruluyorsa kodunu parantezde yaz.
2. Sunucu gerekiyorsa `useFakeServer()` ve `server.on(<yol>, <cevap>)` kullan; oturum için `signInAs(<rol>)`.
3. Ekran testinde `usePhoneScreen(tester)` ile telefon boyutunda çalıştır.
4. Bu tablodaki satırı ve `prompts/13_test_ve_kalite.md`'yi güncelle.
