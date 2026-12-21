# Bildirimler

- **Tarih:** 2026-12-21
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** NTF-03, NTF-04
- **Referans verilen dokümanlar:** modules/bildirimler-ayarlar.md, 04-veritabani-tasarimi.md (8. bölüm),
  05-arayuz-kurallari.md; sunucuda `Helpers/PushNotifier`, `CourierNotifications`, `WaiterNotifications`

## Komut

```
bugün mobilde bildirimler ekranını yapalım. modules/bildirimler-ayarlar.md'deki 7 numaralı ekrana ve NTF-03, NTF-04'e göre git, tablo için 04-veritabani-tasarimi.md'nin 8. bölümüne bak, arayüzde 05-arayuz-kurallari.md'ye uy. sırayla şöyle:

1. önce sunucuda bildirimler nasıl gidiyor ona bak (PushNotifier, CourierNotifications, WaiterNotifications), mobilde push_service'i de incele. bildirim metinlerini mobilde üretme, sunucudakiler aynen kalsın.
2. veritabanına Notifications tablosunu ekle. betik Database altında sıradaki numarayla, tekrar çalıştırılabilir olsun. edmx'i ve şema dosyasını da güncelle, işletme silinirken bu tablo da silinsin.
3. sunucu gönderdiği her bildirimi bu tabloya da yazsın. firebase anahtarı olmasa ya da telefon kapalı olsa bile kayıt düşsün. 30 günden eski bildirimler silinsin, tablo şişmesin.
4. bildirimleri listeleme, okundu yapma, tümünü okundu yapma ve silme için endpoint aç. herkes yalnız kendi bildirimini görsün, başkasının bildirim numarasını yollarsa bulunamadı desin.
5. admine şu an hiç bildirim gitmiyor, o yüzden ekran garson ve kurye için olsun. admine boş ekran koyma.
6. garsonun ve kuryenin ana ekranının üstüne zil koy, okunmamış sayısı rozet olarak görünsün. yeni bildirim gelince sayı kendiliğinden artsın.
7. listede okunmamışlar belli olsun, en yeni üstte. bugün, dün diye günlere ayır, saat yazsın.
8. bildirime dokununca okundu olsun ve ilgili ekran açılsın: garsonda o masanın ekranı, kuryede teslimatlarım. masa kapanmışsa ya da sipariş iptal olduysa uygulama çökmesin, sade bir mesaj versin.
9. "tümünü okundu yap" olsun, kaydırarak tek tek silinebilsin. silince geri al seçeneği olsun.
10. telefonun bildirim çubuğundaki bildirime dokunarak uygulama açılırsa o bildirim de okundu sayılsın.
11. bildirim yoksa boş ekran kalmasın, ne zaman bildirim geleceğini yazsın. yükleniyor, hata ve bağlantı yok durumlarını da unutma.
12. başka kullanıcının bildirimiyle okundu ve sil denensin bulunamadı alsın, kurye garsonun bildirimini görmesin. bildirim gönderildiğinde tabloya düştüğünü dene, test kayıtlarını sonra sil. yetki testine yeni endpointleri ekle, flutter analyze temiz olsun.
13. dokümanları güncelle, komutun kaydını prompts'a ekle.
```

## Sonuç
**Yeni dosyalar**
- `models/notification_models.dart`, `services/notification_service.dart`
- `screens/notifications/notifications_screen.dart`, `screens/notifications/notification_bell.dart`
- Sunucu: `Database/033_Notifications.sql`, `Controllers/NotificationController.cs`, `Data/Notifications.cs`

**Değişen dosyalar**
- Sunucu: `Helpers/PushNotifier` her bildirimi önce tabloya yazar, telefona giden veriye `notificationId` ekler;
  30 günden eskileri siler. `Helpers/WaiterNotifications`: "henüz hazır değil" bildirimi artık kendi türüyle
  (`notReady`) kaydedilir. EDMX, `000_Baseline_Schema.sql`, `Helpers/CompanyEraser`, `ActivityLogTests`
  (okundu/sil istisnası), `tests/api/yetki_testi.py` (2 yeni satır).
- `services/push_service.dart`: bildirim çubuğundan açılan bildirim okundu yapılır (uygulama kapalıyken açıldıysa
  oturum yüklenince).
- `screens/waiter/waiter_home_screen.dart`, `screens/deliveries_screen.dart`: zil eklendi, "Yenile" düğmesi kaldırıldı.

**Kararlar**
- Admin'e hiç bildirim gitmediği için ekran ve uç noktalar yalnız Garson ve Kurye içindir; Admin 403 alır.
- Bildirim tabloya telefona gönderilmeden önce yazılır; Firebase anahtarı ya da kayıtlı telefon olmasa da listede görünür.
- `OrderId`'ye yabancı anahtar konmadı: demo siparişleri silinebiliyor. Masa adı ve siparişin açık olup olmadığı
  listede siparişten canlı okunur (masa taşınmış ya da kapanmış olabilir).
- Okundu yapma ve silme Sistem Kayıtları'na yazılmaz; işletme verisi değildir.
- Silme 4 saniyelik "Geri al" şeridi kapanınca sunucuya gider. Geri al için ayrı bir sunucu işlemi yazılmadı.
- "Tümünü okundu yap" başlığın yanına sığmadığı için listenin üstüne alındı. Zil eklenince kurye ekranında
  "Teslimatlarım" yazısı kesildiği için ana ekranlardaki "Yenile" düğmesi kaldırıldı; liste aşağı çekince ve
  kendiliğinden yenileniyor.

## İnceleme ve test
- Uçtan uca sunucu testi (geçici işletme, sonra silindi): 22 kontrolün tamamı geçti. Mutfak "hazır" yapınca iki
  garsona birer, kurye atanınca kuryeye kayıt düştü; Admin'e kayıt düşmedi. Kurye garsonun bildirimini görmedi.
  Başkasının bildirimiyle `MarkRead` ve `Delete` "Bildirim bulunamadı." aldı, kayıt değişmedi. İptal bildirimi
  geldi, kapanan siparişte `orderOpen` false döndü. 31 günlük kayıt yeni bildirimle silindi. Admin 403 aldı.
- `yetki_testi.py`: 225 kontrolün tamamı geçti. Birim testleri: 64 testin hepsi geçti.
- Gerçek ekranlar geçici bir Flutter testiyle test sunucusuna bağlanarak denendi (390 px, 320 px, 1,5 kat yazı).
  Zil rozeti, "Bugün / Dün / tarih" başlıkları, masaya geçiş, kapanmış masa ve iptal edilen teslimat mesajı,
  kaydırarak silme ve geri alma, tümünü okundu yapma, kuryenin Teslimatlarım'a dönmesi, boş liste, bağlantı
  hatası ve "Tekrar Dene" çalıştı.
- Bulunan ve düzeltilen sorunlar: "Geri al" düğmeli şerit bu Flutter sürümünde kendiliğinden kapanmıyordu, bu
  yüzden silme sunucuya hiç gitmiyordu (`persist: false` ile düzeldi). Başlıklar dar ekranda kesiliyordu.
- Bildirimler ekranı telefonda açılıp kapatıldı (boş liste); bildirim gelmesi telefonda denenmedi. `flutter analyze`: sorun yok.

## Aynı gün verilen ek komutlar
Bildirimler bittikten sonra uygulama telefona kurulup denenirken verilen komutlar (yazıldığı gibi):

```
[ekran görüntüsü] ekranın sağ tarafında yemeksepeti yazısı üstüste binmiş gibi sanki bi de değişik bir yazı var bunu bir düzelt
```
Kurye kartında kanal rozeti ile platformun sipariş numarası tek satıra sığmıyordu (telefonun yazı boyutu büyük).
Rozette yalnız kanal adı kaldı, numara altta "Platform no: …" satırına alındı; rozet yazısı artık taşmaz, kısalır
(`widgets/order_card.dart`, `widgets/channel_badge.dart`).

```
bi de tel de geri duşuna bastığımda bi önceki sayfa neyse ona dönmesi gerekmiyor mu . direkt uygulamadan cıkıyor bu ???
```
Telefonda denendi: iç ekranlarda geri tuşu doğru çalışıyordu; sorun garsonun "Hazır Siparişler" sekmesindeydi.
Sekmedeyken geri tuşu artık Masalar'a döner.

```
bi de şunu yapalım mesela şu an ekran d aüstte 2 dolu 22 boş masa diye gösteriyor ya 2 doluya bastığımda sadece 2 dolu masayı göstersin mesela . kontrol etmesi ya da yönetmesi böyle daha kolay olur
```
Masalar ekranındaki Dolu / Boş kutuları süzgeç oldu; tekrar dokununca ya da "Tümünü göster"e basınca hepsi gelir.
Sayılar seçili bölümün masalarıdır (`screens/waiter/tables_tab.dart`).

```
burda mesela masalar kısmında geri tuuna bastığımda direkt cıkıyo normalde uygulamalarda cıkmadan önce bir bildirim verme z mi cıkmak istiyormusunu zdiye
```
Ana ekranlara (garson, kurye, Admin) `ExitGuard` eklendi: ilk geri basışta "Çıkmak için tekrar geri tuşuna basın."
yazar, 2 saniye içinde ikinci basışta uygulama kapanır.

Bu dört değişiklik gerçek telefonda (Android, USB ile geliştirme sunucusuna bağlı) ekran görüntüsü alınarak
denendi. `flutter analyze`: sorun yok.

## Commit
Bu kaydın eklendiği commit: "Mobil: Bildirimler"
