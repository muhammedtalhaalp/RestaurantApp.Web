# 13 – Test ve Kalite

**Amaç:** Prompt kümelerinin kabul kriterlerini telefon, sunucu ve internet olmadan çalışan otomatik testlerle
doğrulamak.

**Bağlam:** P‑1 … P‑12'nin tamamı. Testler gerçek sunucuya bağlanmaz; `ApiClient.httpClient` (yalnız testler için)
sahte sunucuya yönlendirilir. Test listesi ve senaryo eşleşmesi `docs/07-test-ve-kalite.md`'dedir.

## Promptlar

### P‑13.1 – Sahte sunucu
```text
test/fake_server.dart:
- FakeServer: server.on(path, body, {status, headers}) ile uç noktaya hazır JSON (tanımsız yol
  404); gelen istekleri sırayla saklar (yol, yöntem, başlıklar, gövde); offline=true iken her
  istek bağlantı hatası verir.
- useFakeServer({storage}): oturumu sıfırlar, ApiClient.httpClient'ı sahte sunucuya bağlar;
  flutter_secure_storage bellekte tutulur.
- signInAs(role): o rolle oturum açılmış başlatır.
test/screens_test.dart içinde usePhoneScreen(tester): ekranı telefon boyutuna ayarlar.
```

### P‑13.2 – Birim testleri
```text
Her test adı doğruladığı kabul kriteri kodu ve OT kodu ile başlar; telefon senaryosunu da
doğruluyorsa kodu parantezde: "AC-1.5 OT-14 (KP-03) kasiyer ve mutfak hesapları mobilde reddedilir".
Test dosyasının ilk satırında prompt kodu ve kapsadığı AC'ler yazar ("// P-13.2 – AC-1.6, AC-8.5").
- format_test.dart: OT‑01…OT‑05 (para, tarih, arama, süre/yüzde/miktar, baş harfler).
- api_client_test.dart: OT‑06…OT‑11 (başlıklar, form/JSON gövdesi, 401/403/500, bağlantı yok,
  oturum çerezi).
- session_test.dart: OT‑12…OT‑17 (giriş saklanır, yanlış şifre, reddedilen roller, geçici şifre,
  eski rolsüz oturum, sunucu adresi).
- waiter_test.dart: OT‑18…OT‑24 (sepet, mutfağa gönder gövdesi ve fiyatsız, satışa kapalı ürün,
  boş masa, pasif kategori ve tükenen ürün, mutfak durumu ve "servis ettim", masa bölümü).
- courier_notification_test.dart: OT‑25…OT‑27 (online ödemede tahsilat yok, geçmiş toplamları,
  bildirim alanları).
```

### P‑13.3 – Ekran testleri
```text
test/screens_test.dart (usePhoneScreen ile):
- OT‑28: oturum yoksa giriş ekranı; boş alanda uyarı.
- OT‑29 (KP‑02): yanlış şifre mesajı ekranda.
- OT‑30 (KP‑01): garson girişinden sonra Masalar.
- OT‑31 (GA‑01): bölüm çipi masaları süzer.
- OT‑32: kurye ana ekranı boş durumu.
- OT‑33 (GA‑07): bağlantı yokken hata ve "Tekrar Dene", sonra ekran dolar.
- OT‑34 (KP‑13): oturum sunucuda düşünce giriş ekranı ve sebep.
```

### P‑13.4 – Kalite kapısı
```text
Değişiklik tamamlandı sayılmadan önce:
1. flutter analyze → 0 sorun
2. flutter test → bütün testler geçer
3. İlgili modülün telefon senaryoları (docs/modules) gerçek telefonda denenir.
4. prompts/README.md izlenebilirlik tablosu ve dosya başlarındaki P kodları güncel.
1 ve 2 GitHub Actions'ta (.github/workflows/ci.yml, "Mobil" işi) her gönderimde çalışır.
```

## Kabul Kriterleri
- **AC‑13.1** `flutter analyze` 0 sorun.
- **AC‑13.2** `flutter test` 34/34 geçer; testler telefon, sunucu ve internet istemez.

## Kapsam Dışı
- Telefon bildiriminin gelmesi ve bildirim çubuğundan açılış (Firebase ve telefon gerekir; BA‑01, BA‑02, BA‑12).
- Sunucu iş kuralları ve yetkiler: `tests/RestaurantApp.Tests` ve `tests/api/yetki_testi.py` ile denetlenir.

## Çıktılar
`test/fake_server.dart`, `test/format_test.dart`, `test/api_client_test.dart`, `test/session_test.dart`,
`test/waiter_test.dart`, `test/courier_notification_test.dart`, `test/screens_test.dart`
