# LezzetPOS tanıtım videosu

30 saniyelik tanıtım videosu: yatay (1920×1080) ve Instagram için dikey (1080×1920). Videoda görünen uygulama ekranları kodla çizilir ve verileri kurgusaldır.

- `sahne.html`: bütün animasyon. `renderAt(t)` sahnenin t. saniyedeki hâlini çizer; her kare yalnızca zamana bağlıdır.
  Sayfa tarayıcıda açılınca video döngü hâlinde oynar; `sahne.html?dikey` dikey düzeni gösterir (altyazı üstte, Instagram'ın alt alanından uzak).
- `render.mjs`: sayfayı Chrome'da kare kare açar (Playwright) ve görüntüleri ffmpeg'e verir.

## Sahneler

| Saniye | Sahne |
|---|---|
| 0–3,5 | Logo: servis kapağı açılır, yaprak çıkar, LezzetPOS yazısı gelir |
| 3,5–7 | "Sipariş. Mutfak. Kasa." ve "Restoranınızın bütün işi tek sistemde" |
| 7–12,5 | POS: garson Masa 4'e ürün ekler, sepet dolar, "Mutfağa gönder" |
| 12,5–17,5 | Mutfak ürünleri işaretler, kart "Hazır" olur, garsonun telefonuna bildirim gelir |
| 17,5–22,5 | Nakit ödeme: 700 ₺ alınır, para üstü 20 ₺, masa "Boş" olur |
| 22,5–26,5 | Gün sonu: ciro, sipariş sayısı, ortalama adisyon, son 7 gün grafiği |
| 26,5–30 | Kapanış: logo, "Restoranınız servise hazır", "14 gün ücretsiz deneyin" |

## Çalıştırma

Gerekenler: Node.js, Google Chrome ve ffmpeg.

```
npm install
node render.mjs <ffmpeg.exe yolu>                       # cikti/lezzetpos-tanitim.mp4
node render.mjs <ffmpeg.exe yolu> --dikey               # cikti/lezzetpos-tanitim-dikey.mp4
node render.mjs x cikti/k.mp4 --kareler 2,9.8,15.8      # yalnız o saniyelerin PNG görüntüleri
```

Chrome başka bir yerdeyse `CHROME_PATH` ortam değişkeniyle verilir. `cikti/` git dışındadır.
