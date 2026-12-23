# Gerçek Telefonda Tam Test

- **Tarih:** 2026-12-23
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** bütün AUTH, PROF, TBL, ORD, DLV, FIN, EOD, FCST, KIT, STF, NTF gereksinimleri; NFR-01…NFR-11
- **Referans verilen dokümanlar:** 02-fonksiyonel-gereksinimler.md (bölüm 12, ekran listesi), modules/*.md (test
  senaryoları), 05-arayuz-kurallari.md, 06-kimlik-yetki.md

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

- Başlamadan önce: sunucu derlendi; `dotnet test` 64/64, yetki testi 231/231, `flutter analyze` temiz.
- **Giriş:** yanlış şifre "E-posta veya şifre hatalı!"; üç rol kendi ana ekranında açıldı. Uygulama kapatılıp
  açılınca oturum kaldı. Çıkışta giriş ekranına dönüldü, cihaz kaydı silindi. Süresi dolmuş eski oturumda
  "Oturumunuzun süresi doldu" mesajı çıktı.
- **Garson:** Dolu süzgeci, boş masada boş durum, menüde Türkçe harfsiz arama ("kofte"), satışa kapalı üründe
  "Tükendi", sepette adet ve mutfak notu. "Mutfağa Gönder" ile sipariş web'in mutfak ekranına düştü. Mutfak "hazır"
  deyince telefona "Masa-1: sipariş hazır" bildirimi geldi, Hazır Siparişler'de ve zilde göründü. Listeden dokununca
  masa açıldı; "servis ettim" sonrası Hazır sekmesi boşaldı. Kaydırarak silme ve "Geri al" çalıştı. Geri al 4 sn
  içinde dokunulmazsa bildirim sunucudan silindi; bu beklenen davranış.
- **Kurye:** web'den açılıp mehmet'e atanan paket sipariş hemen listeye geldi (bildirim + zil). Mutfak hazır
  demeden düğme "Mutfağın hazırlamasını bekleyin". Hazır olunca "Yola Çıktım", ardından "Teslim Ettim" ve nakit
  tahsilat; elimdeki nakit 800 ₺ oldu. Geçmişte bugünün toplamları doğru çıktı (nakit 2.375 ₺, online 150 ₺).
  Kasiyer hesabı kapatınca "teslim edilmeyen" ve "elimdeki toplam" 0 ₺ (yeşil).
- **Admin:** ana ekran, Ciro (bugün ve son 7 gün), Gün Sonu (bugün açık gün; ay listesi; kapatılmış 21 Aralık
  "Kasa tuttu"), Satış Tahmini (eski tahmin uyarısı), Mutfak Performansı, Mutfak Raporu ve sipariş ayrıntısı
  denendi. Rakamlar aynı anda sunucudan okunanlarla aynıydı.
- **Personel:** deneme garsonu eklendi; geçici şifre e-postayla geldi. Ad düzenlendi. O garsonla telefondan girişte
  şifre belirleme ekranı açıldı, ardından sipariş gönderildi. Web'den işten çıkarılınca telefondaki açık oturum
  "Hesabınız artık etkin değil." ile giriş ekranına düştü; tekrar giriş reddedildi. "İşten ayrılanlar"dan hesap
  yeniden açıldı, eski şifreyle giriş çalıştı.
- **Kayıt ve şifremi unuttum:** kayıtta yanlış kod "Kalan deneme hakkı: 4" dedi, doğru kodla yeni restoranın Admin
  ana ekranı açıldı. Boş restoranda Satış Tahmini, Mutfak Raporu ve Personel boş durumları anlaşılır. Şifremi
  unuttum'da kodla yeni şifre belirlendi; yeni şifre çalıştı, eski şifre çalışmadı. Profilde 4 haneli kodla şifre
  değiştirme de baştan sona çalıştı (aynı şifre yeniden yazıldı, hesabın şifresi değişmedi).
- **Ayarlar:** bildirim kapatılınca cihaz kaydı silindi; "hazır" bildirimi telefona gelmedi ama listede vardı.
  Açınca yeniden kaydoldu ve bildirim geldi.
- **Hata durumları:** bağlantı kesilince eski bilgiler yerinde kaldı, üstte turuncu "Sunucuya ulaşılamadı" uyarısı
  çıktı. Bağlantı gelince yenilemeyle uyarı kalktı.
- **Yazı boyutu:** telefon 1,15'ten 1,3'e çıkarıldı. Kurye ana ekranı, geçmiş, ayarlar, Admin ana ekranı, Ciro ve
  Gün Sonu'nda taşma yok (uzun başlık "…" ile kısalıyor). Yazı boyutu 1,15'e geri alındı.
- **Görülen yavaşlık:** bazı Admin ekranları ilk açılışta 15 sn sonra "Sunucu cevap vermedi" dedi; "Tekrar Dene"
  ile açıldı. Sebep uygulama değil, geliştirme bilgisayarının belleğiydi. 7,7 GB'ın 0,4 GB'ı boştu ve SQL Server
  okumaları diskten yapıyordu (`SLEEP_BPOOL_STEAL`, `PAGEIOLATCH_SH`); `GetReport` zaman zaman 30-36 sn sürdü. APK
  derlemesinin bıraktığı iki Gradle süreci kapatılınca boş bellek 1,6 GB'a çıktı, en uzun istek 5,7 sn'ye indi.
  Uygulama tarafında doğru davranış görüldü: anlaşılır mesaj ve tekrar deneme.
- **Denenemeyen:** bildirim çubuğundan dokununca masanın açılması (BA-12) telefonda bildirim çubuğundan
  denenmedi. Bildirim çubuğunda telefon sahibinin kişisel bildirimleri de göründüğü için o ekranla çalışılmadı.
  Kod `flutter analyze`'dan geçti; bildirimin okundu olması telefonda doğrulandı.
- **Temizlik:** test için açılan 3 sipariş (masa, paket, deneme garsonunun siparişi) kalemleri ve bildirimleriyle
  birlikte silindi. Deneme garsonu ve kayıtta açılan deneme restoranı (`CompanyEraser` adımlarıyla) silindi. Masa-1
  ve Masa-2 boşa çıkarıldı. Demo programı deneme garsonu varken bir canlı demo siparişini ona yazmıştı. O sipariş de
  işaretiyle birlikte silindi; demo programı bir sonraki çalışmada aynı saatteki siparişi kendi planıyla yeniden
  yazar. Gün sonu raporu teste başlamadan önceki tutarlara döndü. Telefonda Admin oturumu açık bırakıldı.

## Aynı gün verilen ek komutlar
Tam test bittikten sonra verilen komut (yazıldığı gibi):

```
bi de şeyi ekleyelim bu profil tuşu kısmımız cok iyi değil bence siteelrde genelde isim baş harfi yerine avatar seçip ekleyebiliyoeuz . uygulamada 30 civarı profile konulacak avatarlar olsun . sen web de araştırıp bak avatarlarlara . güzel bi topluluğu ekleyelim
```

- **Araştırma:** ücretsiz avatar setleri karşılaştırıldı. DiceBear'ın 31 çizim setinin lisansı paketin kendi
  bilgisinden okundu: Adventurer, Personas, Micah, Big Smile gibi setler CC BY 4.0 (uygulamada çizere atıf
  gerekir); Avataaars ve Bottts "kişisel ve ticari kullanıma serbest"; Lorelei, Notionists ve Open Peeps CC0 1.0
  (hiçbir koşul yok). Altı setten örnek çizilip uygulamanın koyu mor zemininde karşılaştırıldı. Seçilen
  **Open Peeps** (Pablo Stanley): el çizimi, sıcak, renkli; kadın, erkek, başörtülü, gözlüklü, sakallı, yaşlı ve
  farklı ten renkleri var; CC0 olduğu için atıf zorunluluğu yok (yine de pubspec, kod ve dokümanda adı yazılı).
- **Üretim:** 64 aday üretildi (yalnız gülen/sakin yüzler; maske, göz bandı, güneş gözlüğü ve ağlıyor gibi
  görünen yüz yok; ten renkleri eşit dağılımlı; arka planlar markanın açık tonları). İçlerinden çeşitli 30 tanesi
  seçilip 192 px PNG olarak `assets/avatars/a01.png` … `a30.png`'ye yazıldı (toplam 153 KB).
- **Sunucu:** `AppUsers.AvatarKey` (`Database/034_UserAvatar.sql`, EDMX ve `000_Baseline_Schema.sql`
  güncellendi). `AuthController.SetAvatar` yalnız `a01` … `a30` ya da boş değer kabul eder, değişikliği sistem
  kayıtlarına yazar. `ApiLogin` ve `GetUserProfile` `avatar` döndürür; `AdminController.GetStaffList` de her
  personelin avatarını döndürür.
- **Mobil:** `widgets/user_avatar.dart`: `UserAvatar` (avatar ya da baş harfler), `MyAvatar` (giriş yapanın
  avatarı; `AppSession.avatar` değişince her ekranda hemen yenilenir), `showAvatarPicker` (5 sütunlu seçim
  penceresi, ilk seçenek "Baş harflerim", seçili olan çerçeveli). Profil ekranında avatarın üstünde kalem rozeti
  var; dokununca pencere açılır. Ana ekranlardaki "Profil" düğmesi ve Admin'in personel listesi aynı bileşeni
  kullanır.
- **Deneme (telefonda):** Admin hesabında avatar seçildi; profilde ve ana ekrandaki düğmede hemen göründü,
  uygulama kapatılıp açılınca kaldı. Garson hesabına sunucudan avatar verildi; Admin'in personel listesinde
  göründü. `a31` ve `../x` "Geçersiz avatar." ile reddedildi. `flutter analyze` temiz, `dotnet test` 64/64
  (yeni POST action sistem kaydı yazdığı için kapsama testi geçti). Denemeden sonra iki hesabın avatarı
  kaldırıldı ve deneme kayıtları silindi; avatarı kullanıcı kendisi seçecek.

```
bu profil şeyi üstte sadece avatar dursa daha sık olmaz mı hem ayar ikomu hem yazı hem avatar hoş gözükmüyor sanki
```

Sağ üstteki profil düğmesinden "Profil" yazısı ve ayar simgesi kaldırıldı; yalnız avatar (seçilmemişse baş harfler)
ince mor bir halkayla duruyor. Dokunma alanı yine 48 × 48, ekran okuyucu "Profil ayarları" diyor
(`widgets/feedback.dart`, `ProfileButton`; kural `05-arayuz-kurallari.md`'de güncellendi). Telefonda Admin ana
ekranında baş harfli ve avatarlı hâli denendi; deneme avatarı sonra kaldırıldı.

```
avatarlarda daha böyle mekanik düzgün görünümlü şeyler yokmuydu bunları sevmedim
```

Yedi stilin (Avataaars, Personas, Big Smile, Micah, Lorelei, Notionists, Bottts) örnekleri ve lisansları bir
görselde gösterildi. Kullanıcı robotları (Bottts) sordu, robotların altı hâli (desenli, desensiz, koyu zemin, marka
renkleri, yalnız yüz) gösterildi. Kullanıcının cevabı:

```
böyle yemeklerin insansı haiyle alaklı avatarlar olsa
```

Serbest lisanslı, uyumlu bir "yüzlü yemek" seti bulunamadı (bulunanlar tek tük çizimler ya da atıf/ücret isteyen
setler). 30 yemek karakteri bu proje için kodla çizildi (`tools/avatars/yemek-avatarlari.mjs`): hamburger,
pizza, donut, dondurma, kahve, çay, simit, yumurta, avokado, çilek, karpuz, kek, suşi, onigiri, patates
kızartması, sosisli, tako, limon, elma, peynir, kurabiye, domates, havuç, brokoli, baklava, buzlu şeker, mantı,
ayran, pide, mantar. Hepsi aynı tarzda: koyu kahve kontur, düz renk, iki nokta göz, pembe yanak, gülümseme; açık
renkli zemin. Open Peeps avatarlarının yerine aynı dosya adlarıyla (`a01` … `a30`) kondu; sunucu tarafı
değişmedi. Lisans ya da atıf gerekmez.


## Commit
"Mobil: Telefonda tam test, yemek avatarları": bildirim çubuğundan masa açılması, kurye kutusu düzeltmesi,
avatar seçimi (sunucu `AppUsers.AvatarKey`, `/Auth/SetAvatar`; 30 yemek karakteri), sade profil düğmesi ve
doküman güncellemeleri.
