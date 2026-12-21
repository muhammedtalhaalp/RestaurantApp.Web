# Teslimat Geçmişi ve Ayarlar

- **Tarih:** 2026-12-21 (planda 22 Aralık'ın işiydi, bir gün önce yapıldı)
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** DLV-05, PROF-03
- **Referans verilen dokümanlar:** modules/kurye.md (14 numaralı ekran), modules/bildirimler-ayarlar.md (6 numaralı
  ekran), 05-arayuz-kurallari.md; sunucuda `CourierController`, `DeviceController`

## Komut

```
22 aralığın işini bugün yapalım: kuryenin teslimat geçmişi ve ayarlar ekranı. modules/kurye.md'deki 14 numaralı ekrana ve DLV-05'e, modules/bildirimler-ayarlar.md'deki 6 numaralı ekrana ve PROF-03'e göre git, arayüzde 05-arayuz-kurallari.md'ye uy. sırayla şöyle:

1. önce sunucuda kuryenin şu an ne aldığına bak (Courier/GetMyOrders). o yalnız bugünü veriyor, geçmiş için tarih alan bir okuma işlemi ekle. kurye yalnız kendi teslimatlarını görsün, başka kuryenin siparişi asla gelmesin. tutar hesabı sunucuda olsun, mobilde toplama yapma.
2. geçmiş ekranında üstte gün seçilsin, önceki gün sonraki gün okları ve takvim olsun, admin ekranlarındaki gün seçiciyi kullan. bugünü telefon değil sunucu söylesin, ileri bir gün seçilemesin.
3. o gün kaç teslimat yapılmış, ne kadar nakit, ne kadar kart toplanmış, online ödenmişler ne kadar yazsın.
4. kasaya teslim edilmemiş nakit ayrıca belli olsun: o günden kalan ve toplam elinde kalan. kasiyer kasayı kapattıysa sıfır görünsün.
5. altta o günün teslimatları saatiyle, müşteri, adres, kanal, ödeme şekli ve tutarla listelensin. kasaya teslim edildi mi edilmedi mi her satırda belli olsun.
6. o gün hiç teslimat yoksa boş ekran kalmasın, yükleniyor, hata ve bağlantı yok durumlarını unutma.
7. geçmişe teslimatlarım ekranından kolayca girilsin.
8. ayarlar ekranı profilden açılsın. içinde sunucu adresi, bildirimleri açma kapama ve uygulama sürümü olsun. ayarlar telefonda saklansın.
9. bildirimleri kapatınca bu telefonun sunucudaki kaydı silinsin, bildirim gelmesin. açınca yeniden kaydolsun. uygulama kapanıp açılınca da seçim kalsın. bu işlem sistem kayıtlarına çıkış yapıldı diye düşmesin. bildirimler listesi yine dolsun, sadece telefona gelmesin. admine zaten bildirim gitmiyor, adminde bu ayarı gösterme.
10. sunucu adresi değişince eski oturum geçersiz kalacağı için önce sor, onaylarsa çıkış yapıp giriş ekranına dönsün. yeni adres uygulama yeniden açılınca da kalsın.
11. başka kuryenin siparişinin gelmediğini, kasaya teslimden sonra sıfır göründüğünü, ileri tarihin reddedildiğini dene. garson ve admin geçmişe 403 alsın. test kayıtlarını sonra sil, yetki testine ekle. gerçek telefonda da dene. flutter analyze temiz olsun.
12. dokümanları güncelle, komutun kaydını prompts'a ekle.
```

## Aynı gün verilen ek komutlar

```
uygulamayı açtım testleri yap
```

## Sonuç

- **Sunucu:** `CourierController.GetMyHistory(date)`: yalnız kuryenin kendi tamamlanan teslimatları, seçilen
  takvim günü (`CompletedDate`). Sayı, nakit, kart, online, toplam, o günden kasaya verilmeyen nakit ve elde kalan
  toplam nakit sunucuda hesaplanır; ileri ve bozuk tarih reddedilir. `DeviceController.UnregisterToken`'a
  `logout` parametresi eklendi (varsayılan `true`); Ayarlar'dan bildirimi kapatmak `false` gönderir ve Sistem
  Kayıtları'na çıkış yazılmaz. Yetki testine `/Courier/GetMyHistory` → yalnız Kurye eklendi.
- **Mobil:**
  - `screens/delivery_history_screen.dart`: Teslimatlarım'daki "Geçmiş"ten açılır; Admin raporlarındaki gün
    seçici (`DayBar`) ve takvim, özet kartı, "Toplanan", "Kasaya teslim", günün teslimat kartları ("Kasaya
    verildi / verilmedi"); boş, yükleniyor, hata ve eski veri durumları.
  - `screens/settings_screen.dart`: Profil → "Uygulama Ayarları". "Telefona bildirim gelsin" (garson ve kurye),
    sunucu adresi ve "Değiştir" (sorar, oturumu kapatır), uygulama adı ve sürümü (`package_info_plus`).
  - `PushService.setEnabled`: seçim telefonda saklanır; kapalıyken uygulama açılışında da cihaz kaydolmaz.
  - `widgets/server_address_dialog.dart`: giriş ekranındaki pencere ortak dosyaya alındı; `http://` ya da
    `https://` ile başlamayan adres artık kabul edilmiyor.

## İnceleme

- Sunucu testi (geçici restoran, iki kurye, garson, Admin): 14/14. Bugün 3 teslimat (nakit 300, kart 150,
  online 150); dün 1 teslimat; ikinci kurye yalnız kendi siparişini görür; ileri tarih ve bozuk tarih
  reddedildi; garson ve Admin 403; kasiyer kasayı kapatınca "teslim edilmeyen" ve "elde kalan" 0 ₺ ve satırlar
  "kasaya verildi"; bildirimi kapatmak cihazı siler ama çıkış kaydı yazmaz, normal çıkış yazar. Test kayıtları
  silindi.
- Yetki testi 231/231, `dotnet test` 64/64, `flutter analyze` temiz.
- Ekran testi (gerçek ekranlar, test sunucusu): 390 px, 320 px ve 1,5 kat yazı. İleri gün oku bugün pasif;
  boş gün mesajı; sunucuya ulaşılamayınca "Tekrar Dene" çalışıyor. Ayarlar'da hatalı adres reddedildi, aynı adres
  soru sormadı, vazgeçince adres ve oturum değişmedi.
- Testte görülüp düzeltilenler: Ayarlar'da "Değiştir" düğmesi temadan tam genişlik alıp satırı bozuyordu;
  geçmiş kartında kanal adı gereksiz kısalıyordu ("Yemeksep…"); büyük yazıda "Kasaya teslim edilmedi" sığmıyordu
  ("Kasaya verilmedi" yapıldı).
- Gerçek telefonda (Xiaomi):
  - Garson hesabıyla bildirimi kapatınca sunucudaki cihaz kaydı silindi, Sistem Kayıtları'na çıkış yazılmadı;
    uygulama tamamen kapatılıp açılınca anahtar kapalı kaldı ve telefon kaydolmadı; açınca yeniden kaydoldu.
  - Sunucu adresi `127.0.0.1:50693` yapıldı: önce soruldu, çıkış yapıldı, giriş ekranı yeni adresi gösterdi,
    uygulama kapatılıp açılınca adres kaldı. (Bu adresle giriş 400 verdi: bilgisayardaki IIS Express yalnız
    `localhost` adını kabul ediyor, uygulamanın hatası değil.) Giriş ekranından "Varsayılan"a dönüldü.
  - Geçici restoranın kuryesiyle: Teslimatlarım → "Geçmiş"; bugün 3 teslimat ve tutarlar doğru, oklarla 20 ve 19
    Aralık, takvimde ileri günler pasif, 20'yi seçmek çalışıyor; kasiyer kasayı kapatınca yenileyince "teslim
    edilmeyen" ve "elde kalan" 0 ₺ (yeşil), satırlar "Kasaya verildi".
  - Görülüp düzeltilen: Ayarlar'daki anahtar açıkken kırmızıydı (temadaki renk "Acil sipariş" için); marka moru
    yapıldı.
  - Geçici restoran silindi; telefonda kuryeden çıkış yapıldı.

## Commit

"Mobil: Teslimat geçmişi ve Ayarlar"
