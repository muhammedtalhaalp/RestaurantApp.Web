# Geriye Dönük: Web ve Mobil İçin Ortak Logo

- **Tarih:** 2026-11-17 (PDD sürecinden önce)
- **Kaynak:** commit `75bec22` "Ortak özgün logo: servis kapağı + yaprak (web ve mobil)"
- **Komut metni:** Aşağıdaki komut o günün konuşma kaydından **olduğu gibi** alındı. O gün bir komut kaydı dosyası
  açılmamıştı; bu dosya 2026-12-24'te geriye dönük olarak yazıldı.
- **Bugünkü karşılığı:** `05-arayuz-kurallari.md` (logo)
- **Amaç:** Web ve mobil için ortak, özgün bir logo çizmek.
- **Kabul kriterleri:** Logo web'de ve uygulamada aynı; telefonda bakış.

## Promptlar

```
bak şimdi ne fark ettim anasatfamızdaki logo ile login ekranındaki logo farklı. mobildeki logoyu hatarlıyamıyorum ama hepsi özgün bir logo olsun ve ortak olsun . bi de logindeki logo diğer kayıt ol ve giriş yap ikonları gibi sanki tıklanacak bir düğmeymiş gibi gözüküyo. onun sadece orda bir logomuz olduğunu belirtelim
```

## Çıktılar

- Logo: mor geçişli kare içinde servis kapağı ve üstünde yaprak. Web'de `lezzet-glyph.svg` / `lezzet-mark.svg`
  dosyaları.
- **Mobilde:**
  - Uyarlanabilir simge katmanları (`ic_launcher_foreground` / `monochrome`) ve `mipmap` PNG'leri aynı çizimle
    yenilendi.
  - Giriş ekranındaki logo `assets/brand/logo_glyph.png` oldu. Düğmeye benzemesin diye yalnız marka işareti
    olarak duruyor.
- **Değişen dosyalar:** `screens/login_screen.dart`, `pubspec.yaml`.

## Doğrulama

Giriş ekranı ve telefon ana ekranındaki simge 2026-12-23'te telefonda görüldü. Ekran görüntüsü:
`docs/ekran-goruntuleri/01-giris.png`.
