# LezzetPOS Yazıcı

Fiş yazıcısının bağlı olduğu Windows bilgisayara bir kez kurulan küçük program. Sunucudan fişleri alır ve pencere açmadan basar.
Windows 10/11'de ek kurulum istemez (.NET Framework 4.7.2+ hazır gelir), yönetici izni gerekmez.

## Restoranda kurulum
1. Yazıcının bağlı olduğu bilgisayarda **Fiş Yazıcı** sayfasını açın, **Yazıcı programını indir**'e basın.
2. İnen dosyayı çift tıklayın. Program imzasız olduğu için Windows uyarı gösterebilir: **Ek bilgi → Yine de çalıştır**.
3. Program kendini `%LOCALAPPDATA%\LezzetYazici` altına kopyalar, oturum açılınca arka planda başlar ve sayfaya bağlanır.

Adres ve tek kullanımlık kod dosyanın adındadır (30 dakika geçerli). Dosyanın adı değiştiyse program bunları sorar.
Kaldırma: Windows Ayarlar → Uygulamalar → LezzetPOS Yazıcı.

## Dosyalar
- `Worker.cs`: 2 saniyede bir `/PrintAgent/Poll`; durum bildirir, fiş alır, basar. Basılan fişin numarası diske yazılır.
- `Printers.cs`: Windows'taki yazıcılar ve sorunları (kapalı, kâğıt bitti). PDF, faks gibi sanal yazıcılar listelenmez.
- `ReceiptPrinter.cs`: fiş satırlarını yazıcı sürücüsüyle çizer (satır türleri: `Helpers/ReceiptLayout.cs`).
- `Installer.cs`, `PairingName.cs`, `Settings.cs`, `MainForm.cs`: kurulum, dosya adındaki bağlantı, kayıt (anahtar DPAPI ile şifreli), durum penceresi.
- Günlük: `%LOCALAPPDATA%\LezzetYazici\gunluk.txt`

## Güncelleme
Sunucudaki programın sürümü her `/PrintAgent/Poll` cevabında (`latest`) gelir. Kurulu program daha yeni sürüm görürse, fiş basmadığı bir anda
`/PrintAgent/Update`'ten (kendi anahtarıyla) indirir, dosyanın gerçekten `LezzetYazici` ve beklenen sürüm olduğunu kontrol eder, çalışan exe'nin
adını `LezzetYazici.eski.exe` yapıp yenisini yerine koyar ve `--guncellendi` ile yeni sürümü başlatır; yeni sürüm eskisinin kapanmasını bekler,
eski dosyayı siler. Başarısız olursa eski dosya geri konur, bir saat sonra yeniden dener. 1.0.0 sürümü bunu bilmez; bir kez elle yeniden indirilmeli.

## Geliştirme
Çözüm derlenince exe `RestaurantApp.Web/App_Data/print-agent/` altına kopyalanır. Değişiklikte `LezzetYazici.csproj` içindeki `Version` artırılır;
kurulu programlar birkaç dakika içinde kendini günceller.

Yazıcısız deneme: `LEZZET_YAZICI_KLASOR` (program kurulmadan bu klasörle çalışır) ve `LEZZET_YAZICI_PDF` (Microsoft Print to PDF fiş yazıcısı sayılır,
fişler bu klasöre yazılır) ortam değişkenleri verilip indirilen exe çalıştırılır. Deneme kopyası kurulu programla karışmaz (ayrı adlar);
güncellemeyi denemek için eski sürümlü bir exe o klasöre `LezzetYazici.exe` adıyla konup oradan çalıştırılır. Bu PDF sürücüsü özel kâğıt boyunu kabul etmez, sayfa A4 çıkar.

Gerçek fiş yazıcısında henüz denenmedi; bakılacaklar: kâğıt fişin boyunda duruyor ve kesiliyor mu, kenar boşluğu, kapalı yazıcının algılanması.
