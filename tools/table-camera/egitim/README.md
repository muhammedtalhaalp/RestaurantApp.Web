# Masa kamerası: SENUS ile kendi modelimiz

Hazır YOLOv8n (COCO) modeli tavandan bakan kafe kamerasında kişilerin çoğunu kaçırır, garsonu müşteriden
ayıramaz ve kirli masayı tanımaz. Açık **SENUS** veri setiyle YOLOv8n'i ince ayarladık (transfer öğrenme).
Model dosyası `modeller/masa-senus.pt` (6,5 MB) ve tamamen yerelde çalışır. Görüntü bilgisayardan çıkmaz.

Bu çalışma ders gösterimi ve deneme içindir. Sonuçlar **hazır veri setindendir** ve restoranın kendi kamerasındaki
başarıyı göstermez. O ölçüm kendi salon videomuzla ayrıca yapılacaktır (`evaluate_video.py`).

## Veri

| | |
|---|---|
| Kaynak | [SENUS](https://universe.roboflow.com/b-harald/senus), Roboflow Universe, **CC BY 4.0** |
| İçerik | Kafe tavan kameraları, 2.520 görüntü, 640×640 |
| Sınıflar | `Customer` (müşteri), `Staff` (garson), `dirty_table_no_people`, `dirty_table_with_people` (kirli masa, yanında kişi yok/var) |
| Etiket biçimi | Kişiler tavandan küçük kutularla işaretlidir (baş/omuz, görüntünün ~%0,1'i) |

`veri/` klasörü git'e girmez, çünkü insan görüntüleri içerir. İndirmek için `ROBOFLOW_API_KEY` ortam değişkeni gerekir
(anahtar koda ya da ayar dosyasına yazılmaz).

### Bölme: kayıt oturumuna göre

Roboflow'un bölmesi rastgeledir: aynı kayıttan art arda alınmış neredeyse aynı kareler hem eğitimde hem testte olur.
Model sınavda ezberlediği kareleri görür ve başarı olduğundan yüksek çıkar (veri sızıntısı).
`senus_hazirla.py` her **oturumun** bütün karelerini tek bir bölmeye koyar:

- fotoğraflar: tarih + saat bir oturumdur
- video kareleri: 100'lük ardışık bloklar bir oturumdur

Bölme, kare sayısı ve her sınıfın kutu sayısı %70/15/15'e en yakın olacak şekilde seçilir (sabit tohum 42,
5.000 deneme). Sonuç `veri/senus-oturum/bolme.csv` dosyasındadır.

| Bölme | Kare | Oturum | Müşteri | Garson | Kirli (kişisiz) | Kirli (kişili) |
|---|---|---|---|---|---|---|
| Eğitim | 1.784 (%71) | 10 | 11.122 | 940 | 1.058 | 1.248 |
| Doğrulama | 368 (%15) | 6 | 2.824 | 270 | 234 | 260 |
| Test | 368 (%15) | 11 | 2.039 | 147 | 240 | 251 |

## Model ve eğitim

| | |
|---|---|
| Mimari | YOLOv8n: 130 katman, 3,14 milyon parametre, 8,8 GFLOPs. Omurga (CSPDarknet, C2f blokları) + boyun (PAN-FPN) + çapasız ayrık başlık |
| Başlangıç | COCO ağırlıkları (`yolov8n.pt`). Son katman 80 sınıftan 4 sınıfa değişir (transfer öğrenme) |
| Ayarlar | 40 epoch üst sınır, erken durdurma 10 epoch, 640 px, yığın 8, AdamW (lr 0,00125, otomatik), tohum 42 |
| Artırma | Yalnız eğitimde: mozaik, yatay çevirme, renk (HSV) oynatma, ölçek/öteleme (Ultralytics varsayılanları) |
| Donanım | NVIDIA GeForce MX350 (2 GB). 40 epoch 75 dakika sürdü |
| Seçim | En iyi ağırlık doğrulama bölmesinde seçildi (epoch 33, doğrulama mAP@0.5 0,78). Test bölmesi en sonda bir kez ölçüldü |

Eğitim kaybı (box) 1,73'ten 0,91'e, doğrulama kaybı 1,75'ten 1,55'e indi. Aradaki fark biraz aşırı öğrenmeye
işaret ediyor; doğrulama mAP'si 33. epoch'tan sonra artmadığı için en iyi ağırlık o epoch'tan alındı.

## Sonuçlar (test bölmesi)

Ayrıntılar ve tablolar: [sonuclar.md](sonuclar.md).

- Bütün sınıflar: **mAP@0.5 0,76**, kesinlik 0,76, duyarlılık 0,81.
- Sınıf bazında: müşteri 0,83, garson 0,79, kirli masa 0,72.
- Kişi bulma, etiket biçiminden bağımsız ölçütle (işaretli kişinin merkezi tespit kutusunun içinde):
  - hazır COCO modeli kişilerin **%4'ünü** buluyor;
  - bizim model **%92'sini** buluyor.
  - Hazır model eğitildiği yandan çekilmiş görüntülerden farklı bir açıda çöküyor (alan kayması, *domain shift*).
- Masa kararı (gösterim videosu, 115 kare × 3 masa, etiketlerdeki gerçek durumla):
  - hazır model %8 doğru;
  - bizim model **%96** doğru.

Grafikler `calismalar/` klasöründe (git'e girmez):
- `senus/`: `results.svg` (kayıp ve mAP eğrileri), `confusion_matrix*.svg`, kesinlik–duyarlılık eğrileri, örnek eğitim yığınları.
- `senus-test/`: test bölmesinin aynı grafikleri.

## Kamera programında kullanmak

`config.json`:

```json
"model": "modeller/masa-senus.pt",
"class_map": { "Customer": "person", "Staff": "staff",
               "dirty_table_no_people": "kirli_masa", "dirty_table_with_people": "kirli_masa" },
"item_classes": ["kirli_masa"],
"person_assignment": "kesisim"
```

Kurallar:
- Garson (`staff`) ekranda görünür ama masayı dolu yapmaz.
- Kirli masa kutusunun merkezi masa alanındaysa masa "Toplanacak" olur.
- `kesisim` kullanılmalıdır. Bu model kişiyi baş/omuz kutusuyla bulur, bu yüzden `takip`/`poz` yöntemlerinin kullandığı "ayak noktası" (kutunun alt kenarı) burada ayak değildir.

## Komutlar

Eğitim, CUDA'lı PyTorch ister. Kamera programının `.venv`'i yalnız işlemci içindir, bu yüzden ayrı bir ortam kurulur:

```
py -3.12 -m venv egitim-venv
egitim-venv\Scripts\pip install torch==2.6.0 torchvision==0.21.0 --index-url https://download.pytorch.org/whl/cu124
egitim-venv\Scripts\pip install ultralytics
```

Sırasıyla:

```
python egitim/senus_hazirla.py              # oturuma göre bölme (veri/senus -> veri/senus-oturum)
python egitim/egit.py --device 0            # eğitim + test ölçümü -> modeller/masa-senus.pt, egitim/sonuclar.md
python egitim/kisi_karsilastir.py 0         # kişi bulma: hazır model / bizim model
python egitim/gosterim.py --device 0        # gosterim/masa-gosterim.mp4: aynı kareler, iki model yan yana
python egitim/ornek_gorseller.py --device 0 # gosterim/ornek-1..4.jpg: kirli masa örnekleri
python egitim/gosterim.py --video salon.mp4 --saniye 0.5   # kendi videonuzla
```

### Gösterim videosu

- Test bölmesindeki tek kameradan 115 ardışık kare kullanılır (`videos_0300`–`0499`).
- Sol panel hazır model, sağ panel bizim model. İkisi de aynı karar zincirinden geçer: kutu–masa kesişimi + zamansal doğrulama.
- Masa alanları modellerden değil, etiketlerden çıkarılır: müşterilerin karelerin %35'inden fazlasında oturduğu yerler. Böylece karşılaştırma tarafsız olur.
- Kareler arası süre bilinmediği için 1 sn kabul edilir. Doğrulama süreleri kısaltılmıştır: Dolu 2 kare, Boş/Toplanacak 3 kare.
- Gerçek kullanımda masa alanları `table_camera.py --calibrate` ile çizilir.

### Sitede canlı gösterim

`gosterim/` klasöründe (git'e girmez, ayar dosyaları hesap şifresini içerir) iki "kamera" hazırdır:

| Kamera | Kaynak | Masalar |
|---|---|---|
| `kamera-1.json` | `kamera-1.mp4`: test bölmesindeki 115 ardışık kare, her kare 1 sn | Restoran 1, Bahçe-1, 2, 3 |
| `kamera-2.json` | `kamera-2.mp4`: kişisiz kirli masalı bir test fotoğrafı | Bahçe-4 |

Visual Studio'da site açıkken `gosterim\gosterimi-baslat.bat` iki pencereyi açar. Sitede POS → Masa seçimi → Kroki → Bahçe
sekmesinde masa durumları ve "Müşteri oturdu, sipariş açılmadı" / "Masa toplanacak" uyarıları görünür. Program
kapatılınca 2 dakika içinde kamera bilgileri "güncel değil"e döner. Siparişlere ve masa durumuna dokunulmaz.

## Sınırlar

- SENUS'ta kirli masa ile kişiler aynı fotoğraflarda var. Ancak ardışık video karelerinde kirli masa yok, bu yüzden videoda "Toplanacak" durumu görünmez; kirli masa örnek görsellerde gösterilir.
- SENUS'ta temiz masa sınıfı yok. Masa alanları her zaman elle (kalibrasyonla) çizilmelidir.
- Bölme oturuma göre yapıldı, ama farklı oturumlar aynı kafeden olabilir. Başka bir restorandaki başarı daha düşük olabilir; bu, kendi salon videomuzla ölçülmelidir.
- Veri setinin etiket kalitesini ayrıca kontrol etmedik; ikinci etiketleyici kontrolü yok.
