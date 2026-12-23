# 05 – Arayüz Kuralları

Bu doküman mobil uygulamanın görünüşünü ve ekran davranışlarını tanımlar. Yeni bir ekran yazılırken yapay
zekâya verilen komut bu kurallara atıf yapar; kurala uymayan ekran kabul edilmez.

2026-12-09 tarihinde **mevcut Flutter kodundan okunarak** yazılmıştır (`lib/core/theme.dart`, `lib/core/format.dart`,
`lib/widgets/`, `lib/screens/`). Okuma sırasında bulunan farklar aynı gün kodda düzeltilmiştir; doküman kodun
şimdiki hâlini anlatır. Kod bu kurallardan ayrılırsa önce bu doküman güncellenir.

## 1. Tasarım dili

| Konu | Kural |
|---|---|
| Tema | Koyu, "premium" görünüm (Material 3, `Brightness.dark`). Açık tema yoktur. |
| Marka | Web paneliyle aynı marka rengi **#4A154B** (LezzetPOS moru). Koyu zeminde okunması için yazı ve simgelerde açık tonu (`accent` #D9A6E3) kullanılır. |
| Logo | Web'deki logo (yaprak süslü servis kapağı); giriş ekranında `assets/brand/logo_glyph.png`, uygulama simgesi `ic_launcher`. Başka logo kullanılmaz. |
| Zemin | Sayfalar `AppBackground` içinde açılır: sol üstten hafif mor ışık veren radyal geçiş. İçerik telefonun alt tuşlarının üstünde biter, zemin altlarında devam eder. Alt gezinme çubuğu olan ekranda `avoidSystemBar: false` verilir; boşluğu çubuk bırakır. Alt sayfalar `SafeArea` kullanır. |
| Web ile ilişki | Web paneli açık temadır, mobil koyu temadır; ortak olan marka rengi, logo, durum renklerinin anlamı ve Türkçe metinlerdir. Durum adları ve renk anlamları iki tarafta aynı tutulur. |

## 2. Renkler

Renkler yalnızca `AppColors` sınıfından alınır; ekranda `Color(0x...)` yazılmaz. İki istisna vardır: giriş ekranının
arka planındaki süs ışıkları ve paket servis kanallarının marka renkleri (`channel_badge.dart`).

| Ad | Değer | Kullanım |
|---|---|---|
| `background` | #0E0911 | Sayfa zemini |
| `surface` | #19111D | Kart, alt sayfa, alt gezinme çubuğu |
| `surfaceHigh` | #241829 | Form alanı, diyalog, çip, pasif düğme |
| `border` | %12 beyaz | Kart ve alan kenarlığı |
| `text` / `muted` / `subtle` | #F6F1F8 / #A99DB0 / #6E6375 | Ana yazı / ikincil yazı / ipucu ve pasif |
| `brand` / `brandBright` | #4A154B / #7B2D7E | Marka geçişi (ana düğme), seçili çip |
| `accent` | #D9A6E3 | Bağlantı, seçili sekme, yükleniyor halkası, odaklanan alan |
| `kitchen` | #F5A524 (turuncu) | Mutfakta / hazırlanıyor |
| `ready` | #2FD67B (yeşil) | Hazır, boş masa, başarılı işlem |
| `onTheWay` | #4C9BFF (mavi) | Yolda (paket servis) |
| `danger` | #FF6B6B (kırmızı) | Hata, iptal, dolu masa, çıkış |
| `cash` | #F27A1A (turuncu) | Kuryenin elindeki nakit |
| `heroGradient` | #64246A → #2B1030 | Öne çıkan kart (`HeroCard`) |
| `readyGradient` | #34E089 → #13A456 | Tamamlama düğmeleri (servis ettim, teslim ettim) |

- Rozet ve simge kutularının zemini rengin saydam tonudur: `AppColors.tint(renk)` (%14).
- Paket servis kanallarının (Telefon, Gel-Al, Yemeksepeti, Getir, Trendyol, Diğer) renkleri ve logoları
  `widgets/channel_badge.dart` içindedir ve web'deki `delivery-channels.js` ile aynı tutulur.
- Raporlarda (Admin ekranları) olumlu değer yeşil (`ready`), olumsuz değer kırmızı (`danger`) gösterilir;
  renk tek başına anlam taşımaz, yanında işaret (+ / −) ya da ok bulunur.

## 3. Yazı, boşluk ve şekil

| Konu | Kural |
|---|---|
| Yazı tipi | Web paneliyle aynı: **Plus Jakarta Sans** (`assets/fonts`, SIL Open Font License). Temada tanımlıdır; ekranda ayrıca yazılmaz. |
| Boyutlar | 12 (rozet, alt bilgi) · 13 (ikincil satır) · 14–16 (gövde, düğme) · 18–22 (kart başlığı, sayılar) · 24+ (ekran başlığı, büyük tutar). Kalın yazı `w600` (etiket) ve `w700` (başlık, tutar). |
| Boşluk | 4'ün katları; sayfa kenarı **16**, kartlar arası **10–14**, kart içi **12–16**. |
| Köşe | Kart **20**, alt sayfa üst köşesi **28**, diyalog **24**, ana düğme **16**, form alanı ve ikincil düğme **14**, simge kutusu **10–12**, rozet ve çip tam yuvarlak (999). |
| Gölge | Kartlarda gölge yok (`elevation: 0`), ayrım kenarlıkla yapılır. Yalnızca etkin ana düğme ve öne çıkan kart (`HeroCard`, köşe 24) hafif renkli gölge taşır. |
| Simgeler | Material simgeleri. Her durumun simgesi sabittir: hazırlanıyor `soup_kitchen`, hazır `notifications_active`, servis edildi `check`. |
| Geçiş | Android'de sayfa geçişi `FadeForwardsPageTransitionsBuilder`. Ek animasyon yalnız durum değişimini anlatmak için kullanılır. |

## 4. Ortak bileşenler

| Bileşen | Dosya | Kural |
|---|---|---|
| Ana eylem düğmesi | `widgets/gradient_button.dart` (`GradientButton`) | Ekranın asıl işi (Giriş Yap, Mutfağa Gönder, Teslim Ettim). En az 54 px yüksek (yazı büyüyünce uzar), marka geçişli. `loading: true` iken düğme içinde dönen halka gösterilir ve tekrar basılamaz. Yeşil geçiş (`colors: AppColors.readyGradient`) yalnız tamamlama eylemlerinde. Ekranda en fazla **bir** ana düğme olur. |
| Form sayfası | `widgets/auth_form.dart` (`AuthFormPage`, `FormMessage`, `EmailCodeField`, `NewPasswordFields`, `ResendCodeButton`) | Oturum açmadan kullanılan formlar (kayıt, şifremi unuttum). Personel formu da mesaj kutusunu ve e-posta denetimini kullanır. Sunucu mesajı formun üstünde kalır: hata kırmızı, bilgi yeşil. "Kodu tekrar gönder" 60 saniye geri sayar. |
| İkincil düğme | Tema: `OutlinedButton` (48 px) | Tekrar dene, vazgeç, filtre. |
| Metin düğmesi | Tema: `TextButton` (`accent`) | Şifremi unuttum, sunucu adresi gibi küçük bağlantılar. |
| Kart | Tema: `Card` | Liste öğeleri ve özet kutuları. Kart içinde başka kart yoktur. |
| Öne çıkan kart | `widgets/hero_card.dart` (`HeroCard`) | Ekranın asıl bilgisi: toplam ciro, toplam satış, masanın kalan tutarı, profil başlığı. Mor geçişli; ekranda en fazla bir tane. `StatTile(large: true)` bunu kullanır. |
| Sipariş kartı | `widgets/order_card.dart` | Kuryenin teslimat kartı: kanal rozeti, müşteri, adres, tutar, ödeme şekli, eylem düğmesi. |
| Rapor parçaları | `widgets/report_widgets.dart` (`StatTile`, `DeltaText`, `IconTile`, `ReportSection`, `ReportLine`, `PaymentLines`, `LimitedList`, `PeriodChips`, `TopProductLines`, `DayBar`, `ReportBarChart`) | Özet kutusu, düne göre değişim, simge kutusu, simgeli başlıklı bölüm kartı, ad–değer satırı, ödeme türleri, "Tümünü göster" ile açılan liste, dönem ve gün seçimi, en çok satan yemekler ve çubuk grafik. Bütün Admin rapor ekranları bunları kullanır. |
| Kanal rozeti | `widgets/channel_badge.dart` | Platform logosu yüklenirse logo, yoksa simge + renk. |
| Durum rozeti | `screens/waiter/waiter_widgets.dart` (`ItemStatusChip`) | Ürünün mutfak durumu; renk + simge + yazı birlikte. |
| Boş / hata kartı | `widgets/feedback.dart` (`EmptyCard`) | Simge, başlık, isteğe bağlı açıklama ve düğme (bölüm 5). Bütün rollerin ekranları bunu kullanır. |
| Bağlantı uyarısı | `widgets/feedback.dart` (`ConnectionWarning`) | Eski veri gösterilirken yenileme başarısız olduysa listenin üstünde turuncu şerit: hata mesajı + "Gösterilen bilgi güncel olmayabilir." |
| Bildirim zili | `screens/notifications/notification_bell.dart` (`NotificationBell`) | Garson ve kurye ana ekranında profil düğmesinin solunda. Okunmamış sayısı kırmızı rozet (99+); yeni bildirimde, okundu yapınca ve uygulamaya dönünce kendiliğinden yenilenir. Ana ekranlarda ayrıca "Yenile" düğmesi yoktur (başlık sığsın diye); liste aşağı çekince ve kendiliğinden yenilenir. |
| Sunucu adresi penceresi | `widgets/server_address_dialog.dart` (`showServerAddressDialog`) | Giriş ekranı ve Ayarlar aynı pencereyi kullanır. Adres `http://` ya da `https://` ile başlamalı; sondaki `/` atılır; "Varsayılan" USB adresine döner. Ayarlar'da adres değişirse önce sorulur, oturum kapanır, giriş ekranına dönülür. |
| Çıkış onayı | `widgets/feedback.dart` (`ExitGuard`) | Ana ekranlarda (garson, kurye, Admin) ilk geri basışta "Çıkmak için tekrar geri tuşuna basın.", 2 sn içinde ikincisinde uygulama kapanır. Sekmeli ekranda geri tuşu önce ilk sekmeye döner. İç ekranlarda geri tuşu önceki ekrana döner. |
| Profil düğmesi | `widgets/feedback.dart` (`ProfileButton`) | Sağ üstte yalnız kullanıcının avatarı (seçilmemişse baş harfleri), ince mor halkalı. Yazı ve ayar simgesi yok (kullanıcının isteği, 23 Aralık: üçü birlikte kalabalık görünüyordu). Dokunma alanı 48 × 48, açıklaması "Profil ayarları". |
| Alt sayfa | `showModalBottomSheet` + tema | Ekranı terk etmeden yapılan tek adımlı işler: tahsilat (`complete_delivery_sheet.dart`), sipariş notu, servis onayı. Tutamak gösterilir, üst köşe 28. |
| Diyalog | `showDialog` + tema | Yalnız onay ve kısa giriş: çıkış onayı, sunucu adresi. Uzun form diyalogda açılmaz, ayrı ekran olur. |
| Bildirim şeridi | `widgets/feedback.dart` (`showMessage`) | İşlem sonucu: başarı yeşil, hata kırmızı, kayan (floating) şerit; yazısı koyu. |
| Oturumu kapatma | `widgets/feedback.dart` (`goToLogin`) | 401 ve çıkışta: oturum silinir, giriş ekranı açılır, geri dönülemez. |
| Seçim çipi | `ChoiceChip` | Bölüm / filtre seçimi (masalar ekranında salon bölümleri); seçili çip `brandBright`, tik işareti yok. |
| Arama | `core/format.dart` (`searchKey`) | Büyük-küçük harf ve Türkçe harf ayrımı yapmaz: "icli" yazınca "İçli Köfte" bulunur. Menüde ve personelde kullanılır. |
| Alt gezinme | `NavigationBar` | Role göre ana ekrandaki sekmeler (garson: Masalar, Hazır Siparişler); seçili sekme `accent`. |

## 5. Ekran durumları

Her veri ekranı şu dört durumu ayrı ayrı ele alır:

| Durum | Ne gösterilir |
|---|---|
| **Yükleniyor** (ilk açılış, veri yok) | Ortada dönen halka (`CircularProgressIndicator`, `accent`). Eski veri varsa yenileme sırasında ekran boşaltılmaz. |
| **Hata** (veri hiç gelmedi) | Sayfa ortasında hata kartı: bulut simgesi, sunucunun ya da `ApiClient`'ın Türkçe mesajı ve **Tekrar Dene** düğmesi. Kurye ekranında sunucu adresi de yazılır. |
| **Hata** (eski veri var) | Eski veri gösterilmeye devam eder; üstte `ConnectionWarning` şeridi çıkar (masalar, hazır siparişler, masa detayı, teslimatlar). Kullanıcı verinin güncel olmayabileceğini görür. |
| **Boş** | `EmptyCard`: duruma uygun simge, ne olduğunu söyleyen başlık ve ne zaman dolacağını söyleyen açıklama (ör. "Şu an size atanmış teslimat yok. Yeni sipariş atanınca burada görünecek."). |
| **Oturum düştü** (401) | Oturum silinir, giriş ekranı açılır ve sunucunun mesajı giriş ekranında gösterilir (`goToLogin`). Geri tuşuyla eski ekrana dönülemez. |
| **Yetki yok** (403) | Ekran açık kalır, sunucunun mesajı kırmızı şeritle gösterilir. |
| **İlk şifre** | Geçici şifreyle giriş yapan personele, girişten hemen sonra şifre belirleme ekranı açılır (`mustChangePassword`); şifre belirlenmeden başka ekrana geçilemez. |

Yenileme kuralları:
- Liste ekranları **aşağı çekerek yenilenir** (`RefreshIndicator`).
- Canlı ekranlar ayrıca kendiliğinden yenilenir: garson ana ekranı **30 sn**, kurye teslimatları **45 sn**. Bildirim gelince
  (FCM) beklemeden yenilenir. Ekran kapanınca zamanlayıcı ve bildirim aboneliği iptal edilir.
- Rapor ekranları (Admin) kendiliğinden yenilenmez; aşağı çekerek ya da dönem değiştirerek yenilenir.
- İşlem süren düğme pasif olur ve yükleniyor gösterir; aynı istek iki kez gönderilemez.
- Ağ isteği 15 saniyede cevap almazsa "Sunucu cevap vermedi…" hatası gösterilir (`ApiClient`).

## 6. Metin ve dil

| Konu | Kural |
|---|---|
| Dil | Bütün metinler Türkçe; `locale: tr_TR` ve Türkçe Material yerelleştirmesi açık. |
| Üslup | Kısa ve "siz" diliyle: "Şu an size atanmış teslimat yok." Teknik terim (HTTP, JSON, token) kullanıcıya gösterilmez. |
| Hata metni | Ne olduğunu ve ne yapılacağını söyler: "Sunucuya ulaşılamadı. İnternet bağlantınızı ve sunucu adresini kontrol edin." Sunucu mesaj gönderirse o gösterilir. |
| Para | `formatMoney`: **1.234,50 ₺** (binlik nokta, ondalık virgül, sonda ₺). Para hiçbir yerde başka biçimde yazılmaz. |
| Yüzde değişim | `formatChange`: **+%12,5** · **−%3** · **%0**. |
| Süre | `formatMinutes`: 45 dk · 2 sa 15 dk · 2 gün. |
| Tarih | `formatDateTime`: gün.ay.yıl ve 24 saat, **09.12.2026 14:05**; aynı gün için yalnız saat (**14:05**). Yalnız tarih `formatDate`: **09.12.2026**. Tarihler sunucunun yerel saatidir (Türkiye). |
| Durum adları | Sunucudaki sabit metinlerle aynı: Hazırlanıyor, Hazır, Servis Edildi, Yolda, Tamamlandı, İptal; masa Boş / Dolu. Kendi eş anlamlısı uydurulmaz. |
| Sayılar | Yemek **porsiyon**, içecek ve paketli ürün **adet** olarak yazılır (web'deki "Adetle satılır" kategorisi). |
| Kişi adı | Avatar yerine baş harfler (`initials`): "Ahmet Yılmaz" → AY. |

## 7. Erişilebilirlik

| Konu | Kural |
|---|---|
| Dokunma alanı | En az **48 × 48**. Ana düğme en az 54 px, ikincil düğme 48 px yüksek. Tek simgeli düğmelerde (profil düğmesi dahil) `IconButton` kullanılır. |
| Açıklama | Yazısız simge düğmesinin `tooltip`'i olur (ekran okuyucu bunu okur): ör. "Yenile", "Profil", "Şifreyi göster". |
| Kontrast | Ana yazı koyu zeminde yüksek kontrastlı (`text`). `subtle` yalnız ipucu ve pasif öğelerde; önemli bilgi `subtle` ile yazılmaz. |
| Renk | Durum yalnızca renkle anlatılmaz; simge ve yazı da bulunur (rozetler böyle). |
| Yazı büyütme | Telefonun yazı boyutu ayarına uyulur; düğme ve metin kutularında sabit yükseklik yerine en az yükseklik ve esnek yerleşim kullanılır. |
| Tek el | Ana eylem ekranın altında, başparmağın erişebileceği yerdedir. |

## 8. Ekran yapısı

- Her ekran `Scaffold` + `AppBackground`; başlık sol hizalı, şeffaf `AppBar`.
- İçerik `ListView` ile kaydırılır, kenar boşluğu 16; uzun listeler `ListView.builder` ile.
- Ekran başında özet kutuları (ör. "Dolu / Boş" masa sayısı, "Elimdeki Nakit"), altında liste.
- Ayrıntı ekranı (masa detayı) ayrı sayfa olarak açılır; tek adımlı işlem alt sayfada yapılır.
- Profil ve çıkış her rolde sağ üstteki profil düğmesinden (`ProfileButton`) açılır.

## 9. Admin rapor ekranları

Admin ekranları bilgi amaçlıdır. Ek kurallar:

| Konu | Kural |
|---|---|
| Dönem seçimi | Ekranın üstünde çip grubu (`PeriodChips`): Bugün / Son 7 gün / Son 30 gün (gün sonu ve mutfak raporunda `DayBar`: önceki / sonraki gün okları ve tarih; bugünden ileri gidilmez, bugünü sunucu söyler). Seçim değişince önceki dönemin sayıları kaldırılır, veri yeniden yüklenir; geç gelen eski cevap yok sayılır. |
| Özet kutuları | Ekranın başında asıl sayı tam genişlikte, altında 2'li kutular: kısa etiket, büyük sayı, küçük karşılaştırma (ör. "+%12,5 düne göre", ok ile). Karşılaştırma yalnız bugün için vardır. |
| Grafik | `ReportBarChart` (Ciro ve Mutfak performansı). Grafik ekranın asıl bilgisini anlatıyorsa kullanılır; tek seri, çubuk ya da çizgi. Vurgulanan değer `accent`, diğerleri sönük ton. Her noktaya sayı yazılmaz; en yüksek çubuğun tutarı grafiğin altına yazılır, başka çubuğa dokununca onunki yazılır. Her çubuk ekran okuyucuya dilimi ve tutarıyla okunur. Başlamamış ya da siparişi olmayan saatler boş kalır, sıfır gibi gösterilmez. Çubuk çoksa ya da yazı büyükse etiketler birer atlanır. |
| Liste | Sıralı listeler (en çok satanlar, kanal raporu) en fazla 5–8 satır (satış tahmininde ilk 10 yemek); "Tümünü göster" ile açılır. En çok satanlar yalnız mutfakta hazırlanan ürünlerden oluşur (FIN-07). |
| Hesap | Tutarlar ve ortalamalar sunucuda hesaplanır, mobil yalnız gösterir (FIN-06). Tek istisna düne göre değişim yüzdesidir: web'de olduğu gibi sunucunun verdiği iki değerden ekranda hesaplanır. Sunucu ile web aynı sayıyı göstermelidir. |
| Tahmin | Sayılar "Yaklaşık" diye yazılır, kesin olmadığı belirtilir. Güvenilirlik sade cümleyle anlatılır; yöntem adı ve hata ölçüsü yazılmaz. Miktarlar `formatAmount`: 1 kg altı gram, 1 litre altı ml, adet yukarı yuvarlanır. |
| Kasa farkı | `cashDifference`: tuttuysa yeşil "Kasa tuttu", eksikse kırmızı "150,00 ₺ eksik", fazlaysa turuncu "… fazla"; her zaman simge ve yazıyla. |
| İade ve iptal | Toplama girmeyen tutarın üstü çizilir; yanında simge ve yazıyla "İade var" / "İptal edildi" durur, sebebi ayrıntıda yazar. |
| Salt okunur | Rapor ekranlarında düzenleme düğmesi yoktur. Gün kapatma web'de yapılır. |
| Personel | Admin'in işlem yaptığı tek modüldür; ana ekranda raporlardan ayrı, "Yönetim" başlığı altındadır. Liste + form ekranı; işten çıkarma ve hesabı yeniden açma onay ister. Ekleme sonucu kendiliğinden kaybolmayan diyalogda gösterilir (geçici şifre içerebilir). |

## 10. Yeni ekran kontrol listesi

Komutla üretilen her yeni ekran teslim edilmeden önce:

- [ ] Renkler `AppColors`'tan, para `formatMoney`, tarih `formatDateTime` ile, durum adları sunucuyla aynı
- [ ] Yükleniyor, hata (veri yok / eski veri var), boş, 401 ve 403 durumları `widgets/feedback.dart` parçalarıyla ele alındı
- [ ] Liste ekranıysa aşağı çekerek yenileniyor
- [ ] En fazla bir ana düğme; işlem sürerken düğme pasif
- [ ] Simge düğmelerinde `tooltip`, dokunma alanı ≥ 48
- [ ] Bütün metinler Türkçe ve "siz" diliyle
- [ ] `flutter analyze` temiz
