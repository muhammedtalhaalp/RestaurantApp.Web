# Demo sipariş üreticisi

Bir restorana her gün rastgele 25-30 civarı (hafta sonu %20 fazla) masa ve paket siparişi yazar; 9 Aralık 2026'dan itibaren öğle ile akşam arasına (14:30-18:30) ayrıca 4-6 sipariş eklenir; 24 Aralık 2026'dan itibaren günün cirosu 20-25 bin ₺ hedefinin (hafta sonu %20 fazla) altında kalırsa hedefe ulaşana kadar ek sipariş yazılır (`revenue_target`). Her sipariş
uygulamadaki tam döngüyü tamamlamış hâlde kaydedilir:

- **Masa:** sipariş → mutfakta hazırlanır (ortalama ~11 dk, öğle/akşam yoğunluğunda daha uzun) → servis → ödeme
  (nakit / kredi kartı / yemek kartı / parçalı) → masa boşaltılır. Ara sıra ikinci tur ürün, iade, acil sipariş ya da not.
  Bütün masalar doluysa müşteri ilk boşalan masaya oturur.
- **Paket:** Telefon, Gel-Al, Yemeksepeti, Getir, Trendyol. Platform siparişleri çoğunlukla online ödenir (komisyon oranı
  Paket Servis ayarlarından), telefon siparişleri kapıda nakit/kart, gel-al gişede. Kurye atanır, yola çıkar, teslim eder;
  gün sonunda kurye kasası kapatılır. Ara sıra iptal.

Ciro ve Grafikler, Kontrol Paneli, Mutfak Raporu/Performansı, Paket Servis, kanal raporu ve Satış Tahmini bu verilerle dolar.
Siparişler gerçek sipariş gibi görünür; ayrıca `DemoOrderMarks` tablosuna yazılır (`Database/015`), böylece ayırt edilebilir
ve tek komutla silinebilir. Ek kütüphane gerekmez; `sqlcmd` ile yazar.

## Kullanım

```
python demo_orders.py                   # son 90 günün ve bugünün eksik siparişlerini yazar
python demo_orders.py --gun 2026-12-01  # tek bir gün
python demo_orders.py --durum           # kaç gün / sipariş üretildi
python demo_orders.py --sil             # bütün demo siparişlerini siler
```

Her günün planı tohumlu rastgele çıkarılır (aynı gün hep aynı plan). Bugünün siparişleri **canlı** yazılır: açılış saati gelen
sipariş o anki hâliyle eklenir ("Hazırlanıyor", masa "Dolu"); sonraki çalışmalarda planına göre ilerletilir (ürünler hazır,
servis edildi, paket yolda) ve bitince son hâline getirilir (ödendi, masa boş). Böylece gün içinde mutfak ekranı, masalar ve
Sipariş Takip dolu görünür. Canlı siparişler `DemoOrderMarks.IsLive` ile işaretlidir (`Database/022`). Canlı bir demo siparişi
uygulamadan kapatılır ya da iptal edilirse (ör. POS'tan ödeme alınırsa) betik ona bir daha dokunmaz. Geçmiş günler doğrudan son
hâliyle yazılır. İade ve iptaller ancak sipariş bitince görünür.

## Otomatik çalışma

```
powershell -ExecutionPolicy Bypass -File gorev-kur.ps1
```

Görev Zamanlayıcı'ya "LezzetPOS Demo Siparisleri" görevini ekler: oturum açıkken 30 dakikada bir ve oturum açılışında çalışır.
Görev `gizli-calistir.vbs` üzerinden çalışır, ekranda komut penceresi açılmaz (betik değişirse görevi yeniden kurun).
Bilgisayarın kapalı kaldığı günler bir sonraki çalışmada doldurulur. Çıktı `logs/gunluk.log` dosyasına yazılır. Kaldırmak için:

```
Unregister-ScheduledTask -TaskName 'LezzetPOS Demo Siparisleri' -Confirm:$false
```

## Ayarlar (isteğe bağlı `config.json`)

`company_id` (varsayılan 1), `backfill_days` (90), `orders_per_day` ([25, 30]), `weekend_factor` (1.2),
`open_hour` / `last_order_hour` (11 / 22), `delivery_share` (0.35), `sql_server`, `database`.

Gerçek veriyle ölçüm (ör. TÜBİTAK M4 satış tahmini) yapılacaksa demo siparişler `DemoOrderMarks` ile ayrılmalı ya da silinmelidir.

## Otomatik gün sonu

Restoranın Gün Sonu ayarı "her gün sabit saatte" ise (şirket 1 için 23:00), görev her çalışmanın sonunda süresi dolmuş
ve henüz kapatılmamış günleri kapatır; o günün bütün demo siparişleri yazılmadan kapatmaz. Kasa gerçekten
sayılmadığı için sayılan nakit = beklenen nakit yazılır ve kapanış notuna bunun otomatik olduğu eklenir.
Giriş için `tools/sales-forecast/config.json` içindeki yönetici hesabı kullanılır; site kapalıysa sonraki çalışmada
yeniden dener. Bilgisayar birkaç gün kapalı kaldıysa en fazla `auto_close_lookback_days` (14) gün geriye bakar.
Kapatmak için `config.json` içine `"auto_close": false` yazın.
