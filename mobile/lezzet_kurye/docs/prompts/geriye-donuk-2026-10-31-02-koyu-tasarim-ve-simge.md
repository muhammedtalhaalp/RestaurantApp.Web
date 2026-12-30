# Geriye Dönük: Koyu Tasarım ve Uygulama Simgesi

- **Tarih:** 2026-10-31 (PDD sürecinden önce)
- **Kaynak:**
  - commit `73a6223` "Mobil uygulama: koyu, premium tasarım ve yeni giriş sayfası"
  - commit `1bd6afc` "Mobil uygulama simgesi: LezzetPOS logosu"
- **Komut metni:** O gün verilen komut kaydedilmedi. Konuşma kaydı da yok. Aşağıdaki özet commit mesajlarından
  2026-12-24'te derlendi. **Verilen komutun birebir kopyası değildir.**
- **Bugünkü karşılığı:** `05-arayuz-kurallari.md` (bölüm 1–4), NFR (kullanılabilirlik)
- **Amaç:** Uygulamayı koyu temaya geçirmek ve LezzetPOS simgesini eklemek.
- **Kabul kriterleri:** 05'teki arayüz kontrol listesi; telefonda bakış.

## İstenen işin özeti (commit'lerden)

- Uygulamanın tamamı koyu temaya geçsin. Renkler tek yerden (`core/theme.dart`) yönetilsin, marka moru korunsun.
- Yeni giriş sayfası olsun: mor ışıklı arka plan, cam efektli kart, açılış animasyonu, Garson / Kurye rozetleri.
- Ana eylemler (Sipariş Al, Mutfağa Gönder, Yola Çıktım, Teslim Ettim, Servis Ettim) parlayan geçişli düğme olsun.
- Android'de uygulama simgesi LezzetPOS logosu olsun. Uyarlanabilir simge ve Android 13 temalı simge desteklensin.

## Çıktılar

- **Oluşturulan dosya:** `widgets/gradient_button.dart`.
- **Değişen dosyalar:** `core/theme.dart`, giriş, kurye ve garson ekranları, `order_card.dart`,
  `channel_badge.dart`, `complete_delivery_sheet.dart`.
- Android simge dosyaları: `mipmap-*`, `drawable/ic_launcher_*`. Açılış ekranı koyu oldu.

## Sonradan değişenler

- Logo 2026-11-17'de web ile ortak, özgün bir çizime geçti (`geriye-donuk-2026-11-17-01`).
- Tasarım kuralları 2026-12-09'da `05-arayuz-kurallari.md` olarak yazıldı. Kurala uymayan yerler 2026-12-09-02'de
  düzeltildi.

## Doğrulama

`05-arayuz-kurallari.md`'deki kontrol listesi. Bütün ekranlar 2026-12-23'te telefonda gözden geçirildi.
