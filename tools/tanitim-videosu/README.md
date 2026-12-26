# LezzetPOS tanıtım videosu

30 saniyelik tanıtım videosu: yatay (1920×1080) ve Instagram için dikey (1080×1920). Videodaki uygulama ekranları gerçek uygulamanın görüntüleridir; verileri kurgusaldır.

- `sahne.html`: bütün animasyon. `renderAt(t)` sahnenin t. saniyedeki hâlini çizer; her kare yalnızca zamana bağlıdır.
  Sayfa tarayıcıda açılınca video döngü hâlinde oynar; `sahne.html?dikey` dikey düzeni gösterir (altyazı üstte, Instagram'ın alt alanından uzak).
- `ekran-al.mjs`: ekranları çalışan sunucudan alır (POS, mutfak, Masa Yönetimi ödemesi, Ciro ve Grafikler). Admin hesabıyla
  girer, ama sayfaların çektiği veriler (mutfak siparişleri, masalar, adisyon, ciro) tarayıcıda kurgusal verilerle değiştirilir
  ve hiçbir POST sunucuya gitmez: veritabanına bir şey yazılmaz, gerçek isim ya da satış görünmez (kullanıcı adı "Selin").
  Ürün listesi ve fotoğrafları restoranın menüsünden gelir. Görüntüler ve dokunuş noktaları (`dokunuslar.js`)
  `ekranlar/yatay` (1600×900 ×1,2) ve `ekranlar/dikey` (830×1180 ×1,3) altına yazılır; ürün fotoğrafları restoran verisi
  olduğu için `ekranlar/` git dışındadır. Uygulamanın görünümü değişince yeniden çalıştırılır.
- `render.mjs`: sayfayı Chrome'da kare kare açar (Playwright) ve görüntüleri ffmpeg'e verir.
- `ses.mjs`: videoya ses efektlerini ekler (kapak açılışı, dokunuşlar, mutfak, bildirim, ödeme, kapanış). Her ses olayın
  bir kare sonrasına oturur; zamanlar `sahne.html`'deki olaylarla aynıdır. Sesler HyperFrames eklentisiyle gelen Pixabay
  lisanslı efektlerdir ve depoya kopyalanmaz. `--muzik <dosya> --muzik-bas <sn>` altına müzik koyar; müzik HyperFrames'in
  HeyGen arşivinden (`media-use resolve --type bgm`, HeyGen girişi gerekir) indirilir, `cikti/` altında kalır, depoya girmez.
  Şu anki parça 93 BPM; `--muzik-bas 28.48` kapanış vuruşunu (27 sn) parçanın bir vuruşuna, parçanın bitişini videonun sonuna denk getirir.

## Sahneler

| Saniye | Sahne |
|---|---|
| 0–3,5 | Logo: servis kapağı açılır, yaprak çıkar, LezzetPOS yazısı gelir |
| 3,5–7 | "Sipariş. Mutfak. Kasa." ve "Restoranınızın bütün işi tek sistemde" |
| 7–12,5 | POS: Masa-4'e 2 Adana Kebap, Mercimek ve Ezogelin eklenir, "Mutfağa gönder" |
| 12,5–17,5 | Mutfak ekranı: Masa-4'ün yemekleri işaretlenir, "Hepsi hazır", garsonun telefonuna bildirim gelir |
| 17,5–22,5 | Masa Yönetimi: Masa-4 adisyonu (1.070 ₺), Ödeme Al, 1.200 ₺ verilir, para üstü 130 ₺ |
| 22,5–26,5 | Ciro ve Grafikler: günün cirosu, sipariş, saatlik grafikler, kanal tablosu (sayfa aşağı kayar) |
| 26,5–30 | Kapanış: logo, "Restoranınız servise hazır", "14 gün ücretsiz deneyin" |

## Çalıştırma

Gerekenler: Node.js, Google Chrome ve ffmpeg (`winget install Gyan.FFmpeg`). Ses efektleri için HyperFrames eklentisi
(`claude plugin install hyperframes@hyperframes`); sfx klasörü `~/.claude/plugins/cache/hyperframes/hyperframes/<sürüm>/media-use/audio/assets/sfx`.

```
npm install
node ekran-al.mjs http://localhost:50693 <hesap.json>    # ekranlar/yatay ({"admin":{"email","sifre"}}, git dışı bir dosya)
node ekran-al.mjs http://localhost:50693 <hesap.json> --dikey
node render.mjs <ffmpeg.exe yolu>                       # cikti/lezzetpos-tanitim.mp4
node render.mjs <ffmpeg.exe yolu> --dikey               # cikti/lezzetpos-tanitim-dikey.mp4
node ses.mjs <ffmpeg.exe yolu> <sfx klasörü> cikti/lezzetpos-tanitim.mp4   # ...-sesli.mp4
node render.mjs x cikti/k.mp4 --kareler 2,9.8,15.8      # yalnız o saniyelerin PNG görüntüleri
```

Chrome başka bir yerdeyse `CHROME_PATH` ortam değişkeniyle verilir. `cikti/` git dışındadır.
