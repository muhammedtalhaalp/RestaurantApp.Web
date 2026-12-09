# Satış tahmini (M4)

LezzetPOS'taki geçmiş satışlardan **ürün bazında ertesi gün satılması beklenen porsiyon sayısını** tahmin eder ve sonucu
Admin > **Satış Tahmini** sayfasına gönderir. Tahmin yalnızca öneridir; sistemdeki stok, üretim ya da fiyat kayıtlarını değiştirmez.

Yöntem TÜBİTAK 2209-A araştırma önerisindeki M4 tanımına göre kuruldu:

| Konu | Uygulama |
|---|---|
| Hedef | Ürün bazında ertesi gün porsiyon sayısı |
| Yöntemler | Geçen haftanın aynı günü (temel), hareketli ortalama (temel), gradyan artırmalı ağaç (scikit-learn `HistGradientBoostingRegressor`) |
| Özellikler | Yalnız tahmin anında bilinenler: haftanın günü, 1/7/14 gün önceki satış, 7 ve 28 günlük ortalama, ürünün geçmiş ortalaması, dün satışta mıydı, ürünün yaşı, ürün |
| Ayrım | Kronolojik: eğitim → doğrulama → test (en son dönem). Hareketli ortalama penceresi, GBDT ayarları ve **önerilen yöntem yalnız doğrulama döneminde seçilir**; test bir kez ölçülür |
| Ölçüt | Birincil MAE. MAPE yalnız test döneminde sıfır satışı olmayan serilerde. Göreli iyileşme = 100 × (MAE_temel − MAE_model) / MAE_temel (temel MAE sıfırsa mutlak fark). Hedef: geçen haftaya göre en az %20 |
| Karşılaştırma | Bütün yöntemler aynı ürün ve günlerde ölçülür |
| İşaretli günler | İşletmenin kapalı olduğu günler (hiç satış yok) ve ürünün satışta olmadığı / tükendiği günler (stok kaydı, `ProductStockEvents`) eğitimde ve değerlendirmede kullanılmaz |
| GBDT kaybı | Yalnız ortalamayı tahmin eden kayıplar (poisson, kare hata). Medyan kaybı (absolute_error) ürün bazında MAE'yi düşürse de az satılan ürünlerde günlük toplamı sürekli eksik tahmin ettiği için aday değildir |
| Günlük toplam | Raporda ayrıca günlük toplam porsiyonun sapması (`dailyTotal`) verilir; sayfadaki "Tahmin ne kadar güvenilir?" bunu gösterir. "Adetle satılır" kategorideki ürünler (içecekler; sunucu `byPiece` gönderir) porsiyona katılmaz, ayrıca `dailyTotalPieces` ve `totalPieces` olarak adet ölçülür. Ürün bazında tahmin ve MAE her ürün için aynıdır |
| Yetersiz geçmiş | 21 açık günden az: başarım raporlanmaz. 21–83 gün: yalnız temel yöntemler. 84 gün ve üstü: GBDT de |

Sonuçlar yalnızca o işletmenin verisiyle sınırlıdır; kısa geçmişte mevsimsel etkilerin öğrenildiği söylenemez.

## Kurulum

```
cd tools\sales-forecast
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
copy config.example.json config.json
```

`config.json` içine bir **Admin** hesabının e-postasını ve şifresini yazın. Bu dosya gitignore'dadır.

## Çalıştırma

```
.venv\Scripts\python.exe sales_forecast.py            # değerlendir ve tahmini gönder
.venv\Scripts\python.exe sales_forecast.py --dry-run  # gönderme, yalnız raporu göster
```

Her çalışmada `logs/rapor-<tarih>.json` dosyasına bütün rapor yazılır: dönemler, doğrulama ve test hataları, ürün bazında hatalar.

- **Ne zaman:** Her gün kapanıştan sonra. `day_closed_hour` (varsayılan 22) saatinden sonra çalışırsa bugün tamamlanmış sayılır ve tahmin yarın içindir; daha önce çalışırsa bugünün eksik satışı kullanılmaz ve tahmin bugün içindir.
- **Otomatik:** Kullanıcı hiçbir şey çalıştırmaz; sayfa en son hesaplanan tahmini gösterir. `--gerekirse` ile çalıştırıldığında program önce sayfadaki tahminin tarihine bakar: güncelse hiçbir şey yapmaz, eskiyse hesaplayıp gönderir, site kapalıysa sessizce çıkar. Bu yüzden sık aralıklı bir zamanlanmış görevden çağrılabilir.
  - Geliştirme bilgisayarında bunu demo sipariş görevi yapar (`tools/demo-orders`, 30 dakikada bir): site (Visual Studio) açıldıktan en geç yarım saat sonra tahmin günceldir.
  - Canlı sunucuda: Görev Zamanlayıcı'ya `.venv\Scripts\python.exe sales_forecast.py --gerekirse` görevini ekleyin (başlangıç klasörü bu klasör; örneğin her gün 23:30 ve sunucu açılışında, ya da saatte bir).

## Başka sistemden alınan geçmişle değerlendirme

İşletmenin önceki adisyon programından alınmış satışlar CSV olarak çevrimdışı değerlendirilebilir. Sunucuya hiçbir şey gönderilmez:

```
.venv\Scripts\python.exe sales_forecast.py --csv satislar.csv
```

CSV sütunları: `tarih,urun,adet` (tarih `YYYY-MM-DD`). Bu dosyalar gitignore'dadır.

## Ayarlar

| Ayar | Anlamı |
|---|---|
| `history_days` | Sunucudan alınacak en uzun geçmiş (gün) |
| `day_closed_hour` | Bu saatten sonra bugün tamamlanmış sayılır |
| `min_days_simple`, `min_days_model` | Temel yöntemler / GBDT için en az açık gün |
| `test_days`, `validation_days` | Test ve doğrulama dönemi uzunluğu; geçmiş kısaysa oranlı küçülür |
| `moving_average_windows` | Doğrulamada denenecek hareketli ortalama pencereleri |
| `improvement_target_pct` | GBDT'nin geçen haftaya göre hedeflenen iyileşmesi |
