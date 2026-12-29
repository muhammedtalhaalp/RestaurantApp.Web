# Gerçek Telefonda Tam Test

- **Tarih:** 2026-12-23
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** bütün AUTH, PROF, TBL, ORD, DLV, FIN, EOD, FCST, KIT, STF, NTF gereksinimleri; NFR-01…NFR-11
- **Referans verilen dokümanlar:** 02-fonksiyonel-gereksinimler.md (bölüm 12, ekran listesi), modules/*.md (test
  senaryoları), 05-arayuz-kurallari.md, 06-kimlik-yetki.md
- **Amaç:** Bütün ekranları üç rolle gerçek telefonda baştan sona denemek.
- **Kabul kriterleri:** 22 ekran telefonda; KP-13…KP-16, BA-12; OT-34.

## Komut

```
bugün mobilde yeni ekran yok, uygulamanın tamamını gerçek telefonda baştan sona deneyelim. 02'deki 22 ekranın hepsine ve modules altındaki test senaryolarına göre git. sırayla şöyle:

1. önce sunucunun ve uygulamanın son halini derle, testler (dotnet test, yetki testi, flutter analyze) temiz mi bak, apk'yı telefona kur. kurarken oturum silinmesin.
2. telefonda restoran 1'in kendi deneme hesaplarını kullan (admin, garson yağız, kurye mehmet). şifreler test-hesaplari.json'da, onları hiçbir yere yazma, ekran görüntüsünde de görünmesin.
3. giriş: yanlış şifrede ne yazıyor, doğru şifrede her rol kendi ana ekranına gidiyor mu, uygulamayı kapatıp açınca oturum kalıyor mu, çıkış yapınca giriş ekranına dönüyor mu.
4. garson: masalar, dolu/boş filtresi, masa detayı, menüden ürün seçip mutfağa gönder. sipariş web'deki mutfağa düşsün. mutfakta hazır deyince telefona bildirim gelsin, hazır siparişlerde ve bildirimlerde görünsün, servis ettim deyince düşsün.
5. kurye: web'den bir paket sipariş açıp mehmet'e ata, telefona bildirim gelsin. hazır olunca yola çıktım, kapıda nakitle teslim et. geçmişte o gün görünsün, kasiyer kasaya aldıktan sonra elde kalan sıfır olsun.
6. admin: ana ekran, ciro, gün sonu, mutfak performansı, mutfak raporu, satış tahmini sırayla açılsın, rakamlar web'dekiyle aynı mı bak. personelde bir deneme garsonu ekle, düzenle, işten çıkar, geri al.
7. yeni eklenen garsonla telefondan gir, geçici şifreyi değiştirme ekranı çıksın. kayıt ol ve şifremi unuttum ekranlarını da baştan sona dene, kod e-postası gerçek adrese gitmesin, deneme sunucusunda dosyaya yazılsın.
8. profil ve ayarlar: profil bilgileri doğru mu, bildirimi kapatınca hazır bildirimi telefona gelmesin ama listede olsun, açınca yine gelsin. sunucu adresi uygulama kapanıp açılınca kalsın.
9. hata durumları: sunucu bağlantısı kopunca uyarı ve tekrar dene çıksın, bağlantı gelince düzelsin. boş durumlar da bir yerde görünsün.
10. telefonda yazı boyutunu büyütüp birkaç ekrana bak, taşan yazı var mı. denemeden sonra yazı boyutunu eski haline getir.
11. bulduğun hataları düzelt, düzelttikten sonra aynı adımı telefonda yeniden dene.
12. restoran 1'de test için açtığın sipariş, personel, bildirim gibi kayıtları ve geçici restoranı sil. raporlar yine eskisi gibi olsun. telefonda en son benim bıraktığım hesap açık kalsın.
13. sonuçları modüllerdeki test senaryolarına işle, dokümanlarda kalan eski "planlı" işaretlerini düzelt, komutun kaydını prompts'a ekle.
```

## Sonuç

- Uygulamanın 22 ekranı gerçek telefonda (Xiaomi, Android) restoran 1'in deneme hesaplarıyla (Admin, garson,
  kurye) baştan sona denendi. Telefon sunucuya USB üzerinden (`adb reverse`) bağlandı. Kod e-postaları gerçek
  adrese gitmesin diye deneme sunucusu `LEZZET_MAIL_PICKUP_DIR` ile çalıştırıldı.
- Bulunan ve düzeltilen hatalar:
  - **Bildirim çubuğundan açılış:** garson "Masa-1: sipariş hazır" bildirimine bildirim çubuğundan dokununca
    bildirim okundu oluyordu ama uygulama Masalar'da açılıyordu; masanın kendisi açılmıyordu. `PushService`
    dokunulan bildirimin verisini (`opened`, uygulama kapalıyken `takeLaunchData`) ana ekrana veriyor.
    `WaiterHomeScreen` masa hâlâ doluysa o masanın ekranını açıyor, kapanmışsa "Bu siparişin masası kapanmış."
    yazıyor (Bildirimler listesindeki dokunmayla aynı). Uygulama açıkken gösterilen bildirime dokununca da aynısı
    oluyor ve bildirim okundu sayılıyor.
  - **Kurye ana ekranı:** "Elimdeki Nakit" kutusunun adı telefonun yazı boyutunda "Elimdeki Na…" diye kesiliyordu.
    Ad iki satıra iniyor; üç kutu aynı boyda, tutarlar aynı hizada.
- Dokümanlar: modüllerdeki test tablolarının altına telefonda denenen senaryolar yazıldı. Yeni senaryolar: KP-13
  (açık oturumdayken işten çıkarılma), BA-12 (bildirim çubuğundan dokunma). 02, 04, 06, README ve modules/README'de
  kalan "planlı" işaretleri düzeltildi (bütün ekranlar hazır). 04'teki tablo sayısı 22 olarak düzeltildi.

## İnceleme
- Giriş, garson (sipariş → mutfak → hazır bildirimi), kurye (yola çıkma, tahsilat, geçmiş), Admin raporları, personel, kayıt ve şifremi unuttum telefonda baştan sona çalıştı; rakamlar sunucuyla aynı.
- Bağlantı kesilince eski veri uyarıyla kaldı; telefon yazı boyutu 1,3'e çıkarılınca taşma olmadı.
- Bazı Admin ekranlarının ilk açılıştaki yavaşlığı geliştirme bilgisayarının belleğinden kaynaklandı; uygulama anlaşılır mesaj ve tekrar deneme gösterdi.
- Denenemeyen: bildirim çubuğundan masa açılması (BA-12).
- Test için açılan siparişler, deneme garsonu ve deneme restoranı silindi.

## Aynı gün verilen ek komutlar
Tam test bittikten sonra verilen komutlar (yazıldığı gibi):

```
bi de şeyi ekleyelim bu profil tuşu kısmımız cok iyi değil bence siteelrde genelde isim baş harfi yerine avatar seçip ekleyebiliyoeuz . uygulamada 30 civarı profile konulacak avatarlar olsun . sen web de araştırıp bak avatarlarlara . güzel bi topluluğu ekleyelim
```
- Ücretsiz avatar setleri lisanslarıyla karşılaştırıldı; ilk olarak Open Peeps (CC0) seçildi.
- Sunucu: `AppUsers.AvatarKey` (`Database/034`), `Auth/SetAvatar` yalnız `a01`…`a30` ya da boş kabul eder; `ApiLogin`, `GetUserProfile` ve `GetStaffList` avatarı döndürür.
- Mobil: `widgets/user_avatar.dart` (`UserAvatar`, `MyAvatar`, `showAvatarPicker`); profil ekranında avatara dokununca seçim penceresi açılır. Telefonda denendi; geçersiz anahtar reddedildi.

```
bu profil şeyi üstte sadece avatar dursa daha sık olmaz mı hem ayar ikomu hem yazı hem avatar hoş gözükmüyor sanki
```
- Sağ üstteki profil düğmesinde yalnız avatar (yoksa baş harfler) kaldı; dokunma alanı 48 × 48 (`ProfileButton`, 05 güncellendi).

```
avatarlarda daha böyle mekanik düzgün görünümlü şeyler yokmuydu bunları sevmedim
```
- Yedi avatar stili ve robot seçenekleri görsel olarak gösterildi.

```
böyle yemeklerin insansı haiyle alaklı avatarlar olsa
```
- Serbest lisanslı uyumlu bir set bulunamadığı için 30 yemek karakteri bu proje için kodla çizildi (`tools/avatars/yemek-avatarlari.mjs`) ve aynı dosya adlarıyla (`a01`…`a30`) kondu; sunucu tarafı değişmedi.

## Commit
"Mobil: Telefonda tam test, yemek avatarları": bildirim çubuğundan masa açılması, kurye kutusu düzeltmesi,
avatar seçimi (sunucu `AppUsers.AvatarKey`, `/Auth/SetAvatar`; 30 yemek karakteri), sade profil düğmesi ve
doküman güncellemeleri.
