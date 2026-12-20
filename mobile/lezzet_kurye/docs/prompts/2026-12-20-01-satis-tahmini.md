# Satış Tahmini

- **Tarih:** 2026-12-20
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** FCST-01…05
- **Referans verilen dokümanlar:** modules/admin-raporlar.md, 05-arayuz-kurallari.md; sunucuda
  `ForecastController.GetLatest`

## Komut

```
bugün mobilde adminin satış tahmini ekranını yapalım. modules/admin-raporlar.md'deki 18 numaralı ekrana ve FCST-01…05'e göre git, arayüzde 05-arayuz-kurallari.md'ye uy. sırayla şöyle:

1. önce sunucuda Forecast/GetLatest ne dönüyor ona bak, webdeki satış tahmini sayfasını da incele. mobil için yeni endpoint açma, tahmini de mobilde hesaplama.
2. toplam porsiyon, içecek adedi, ciro ve güvenilirlik şu an webde javascript'te hesaplanıyor. mobilde ikinci kez yazma, bu hesabı sunucuya al, web de mobil de aynı cevabı kullansın. hesap ayrı bir yardımcı sınıfta olsun, birim testi yaz.
3. en üstte hangi gün için olduğu yazsın, bugün ya da yarınsa öyle desin. bugünü telefon değil sunucu söylesin. altında beklenen porsiyon, içecek adedi ve tahmini ciro olsun.
4. geçen haftanın aynı günü kaç porsiyon satılmış onu da göster, karşılaştırabileyim.
5. yemekler çoktan aza sıralansın, ilk 10 görünsün, tümü açılabilsin. her satırda geçen haftaki satış da yazsın. satışta olmayan ürün belli olsun.
6. içecek ve paketli ürünler ayrı bölümde adet olarak dursun, porsiyon toplamına karışmasın.
7. hiç satış beklenmeyen ürünleri listeye doldurma, altta kaç tane olduğu yazsın yeter.
8. güvenilirlik yüksek, orta, düşük diye yazsın, yanında günde ortalama kaç porsiyon şaştığını sade cümleyle anlatsın. yöntem adı, MAE gibi teknik şeyleri mobile koyma.
9. malzeme ihtiyacını maliyet kartlarından gelen haliyle listele. 1 kilonun altını gram, 1 litrenin altını ml göster. kaç ürünün kartı olduğu yazsın ki liste tam sanılmasın.
10. tahmin hiç yoksa, veri azsa ya da tahmin eski kaldıysa nedenini yaz, boş sayfa kalmasın. yükleniyor, hata ve eski veri durumlarını da unutma.
11. admin ana ekranına kartını ekle. ekran salt okunur olsun.
12. sayıları veritabanından ayrıca alınan toplamlarla karşılaştır, webdeki sayfa da eskisiyle aynı sayıları göstersin. tahmini olmayan ve verisi az olan restoranı da dene. garson ve kurye token'ı 403 alsın. flutter analyze temiz olsun.
13. dokümanları güncelle, komutun kaydını prompts'a ekle.
```

## Sonuç
**Yeni dosyalar**
- `screens/admin/forecast_screen.dart`
- Sunucu: `Helpers/ForecastSummary.cs` (gösterilen sayı, toplamlar, güvenilirlik) ve `ForecastSummaryTests.cs`

**Değişen dosyalar**
- Sunucu: `GetLatest` cevabına `today`, `summary`, `trust` ve üründe `quantity` eklendi.
- Web: Satış Tahmini sayfası toplamları ve güvenilirliği kendisi hesaplamaz, sunucudan gelen değeri gösterir.
- `models/report_models.dart`, `services/report_service.dart`, `core/format.dart` (`formatAmount`),
  `screens/admin/admin_home_screen.dart` (kart).

**Kararlar**
- Adetle alınan malzeme (ör. yumurta) yukarı yuvarlanır: 3,2 adet yerine 4 adet yazar.
- Bütün ürünlerin maliyet kartı varsa sayı yerine "Bütün ürünler için" yazar.
- Webdeki ürün arama, kategori süzgeci, sıralama ve "Teknik ayrıntılar" bölümü mobile alınmadı.

## İnceleme ve test
- Gerçek ekranlar geçici bir Flutter testiyle test sunucusuna bağlanarak denendi (390 px; 320 px ve 1,5 kat yazı).
- 20 Aralık tahmini: 74 porsiyon, 23 adet, 17.970,00 ₺; geçen hafta 81 porsiyon. Veritabanından ayrı alınan
  toplamlarla aynı. Webin önceki JavaScript hesabı aynı veriyle çalıştırıldı: toplamlar, 50 ürünün sayısı ve
  güvenilirlik birebir aynı.
- Malzeme ihtiyacının ilk beş satırı veritabanıyla karşılaştırıldı: dördü aynı, birinde yuvarlamadan 1 gram fark var.
- Üç geçici restoranla denendi (sonra silindi): tahmini olmayan, 3 günlük satışı olan, tahmini 3 gün eski kalan.
- Bağlantı kesilince eski veri uyarıyla kaldı; ilk açılışta hata ve "Tekrar Dene" çalıştı.
- AR-13: `yetki_testi.py` 213 kontrolün tamamını geçti (Garson ve Kurye 403). Birim testleri: 63 testin hepsi geçti.
- Telefonda denenmedi. `flutter analyze`: sorun yok.

## Commit
Bu kaydın eklendiği commit: "Mobil: Satış Tahmini"
