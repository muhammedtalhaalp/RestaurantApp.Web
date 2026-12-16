# Admin ana ekranı ve Ciro

- **Tarih:** 2026-12-16
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** FIN-01…07, AUTH-10 (A)
- **Referans verilen dokümanlar:** modules/admin-raporlar.md, 05-arayuz-kurallari.md; sunucuda `AdminController`
  (`GetFinancialData`, `GetChannelReport`)

## Komut

```
bugün mobilde adminin ana ekranını ve ciro sayfasını yapalım. modules/admin-raporlar.md'deki 15 ve 16 numaralı ekranlara göre git, arayüzde 05-arayuz-kurallari.md'ye uy. sırayla şöyle:

1. önce sunucuda GetFinancialData ve GetChannelReport ne dönüyor ona bak. webin kullandıklarını kullan, aynı hesabı mobilde tekrar yazma.
2. ödeme türleri (nakit, kart, yemek kartı, online, ödenmemiş) dönem bazında dönmüyor. yeni endpoint açma, GetChannelReport'un cevabına ödeme dağılımını ve ortalama adisyonu ekle, webdeki sayfa bozulmasın.
3. report_models.dart ve report_service.dart dosyalarını aç, cevapları orda modele çevir.
4. admin ana ekranında bugünkü ciro, sipariş sayısı ve ortalama adisyon olsun. altında dünün aynı saatine göre yüzde kaç arttı azaldı yazsın, sadece renkle değil okla da belli olsun.
5. "raporlar henüz telefonda değil" yazısını kaldır, yerine ciro kartını koy. daha yapmadığımız sayfaların kartını koyma, boşa tıklanmasın.
6. ciro sayfasında üstte bugün / son 7 gün / son 30 gün seçimi olsun. altında toplam ciro, sipariş sayısı, ortalama adisyon, sonra ödeme türleri.
7. grafiği paket eklemeden kendimiz çizelim. en yüksek çubuk belli olsun, çubuğa basınca tutarı altta yazsın, daha gelmemiş saatler boş kalsın.
8. satış kanallarını brüt, komisyon ve net olarak listele. en çok satan yemekleri de koy, içecekler girmesin.
9. yükleniyor, hata, eski veri ve boş durumlarını unutma. dönem hızlı hızlı değiştirilince eski cevap yeni seçimin üstüne yazılmasın.
10. AR-01, AR-02, AR-06 ve AR-07 senaryolarını dene, mobildeki sayılar webin gördüğüyle aynı mı karşılaştır. flutter analyze temiz olsun.
11. dokümanları güncelle, komutun kaydını prompts'a ekle.
```

## Sonuç
**Yeni dosyalar**
- `models/report_models.dart`, `services/report_service.dart`: iki rapor action'ının cevapları.
- `widgets/report_widgets.dart`: özet kutusu, düne göre değişim, bölüm kartı, çubuk grafik. Sonraki rapor ekranları
  da bunları kullanacak.
- `screens/admin/revenue_screen.dart`: Ciro ekranı.

**Değişen dosyalar**
- `screens/admin/admin_home_screen.dart`: bugünün özeti ve Ciro kartı.
- `core/format.dart`: `formatChange` (yüzde değişim biçimi).
- Sunucu `AdminController.GetChannelReport`: cevaba `payments` ve `totals.averageTicket` eklendi; var olan alanlar
  değişmedi.
- `tests/api/yetki_testi.py`: `/Admin/GetChannelReport` satırı.

**Kararlar**
- Dönemler sunucunun gerçekten hesapladığı aralıkla adlandırıldı: "Son 7 gün" ve "Son 30 gün" (dokümanda "bu hafta"
  ve "bu ay" yazıyordu).
- Son 30 gün seçiliyken grafik, web'deki gibi son 6 ayı gösterir; başlığında yazar.
- Düne göre değişim yüzdesi web'de olduğu gibi sunucunun verdiği iki değerden ekranda bulunur.

## İnceleme ve test
- Gerçek ekranlar geçici bir Flutter testiyle test sunucusuna bağlanarak denendi. Üç dönemin cirosu, sipariş sayısı
  ve ödeme türleri doğrudan veritabanından alınan toplamlarla birebir aynı (AR-01, AR-02).
- AR-06: son 30 günün en çok satan ürünü içecek olduğu hâlde listede yalnız yemekler var.
- AR-07: `yetki_testi.py` 147 denemede geçti; iki action'a da Admin dışındaki roller 403 alıyor.
- Çubuğa dokunma, hızlı dönem değiştirme, eski veri varken ve yokken bağlantı hatası, oturum düşmesi, 320 px ekranda
  1,5 kat yazı boyutu denendi.
- Bulunan sorun: kanal satırında "₺" tek başına alt satıra düşüyordu, düzeltildi.
- Gerçek telefonda denenmedi.
- `flutter analyze`: sorun yok.

## Commit
Bu kaydın eklendiği commit: "Mobil: Admin ana ekranı ve Ciro"
