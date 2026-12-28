# Masa kamerası modeli: SENUS sonuçları

Hazır veri seti (SENUS, kafe tavan kameraları, CC BY 4.0) üzerinde; restoranın kendi kamerasındaki başarı değildir.
Bölme kayıt oturumuna göre (egitim/senus_hazirla.py, veri/senus-oturum/bolme.csv); test bölmesi bir kez ölçüldü.

Model: YOLOv8n (COCO ağırlıklarından transfer öğrenme), 40 epoch üst sınır, erken durdurma 10, görüntü 640 px. Eğitim süresi: 75 dk.

## Test bölmesi (sınıf bazında)

| Sınıf | Kesinlik | Duyarlılık | mAP@0.5 | mAP@0.5:0.95 |
|---|---|---|---|---|
| Müşteri | 0.83 | 0.90 | 0.83 | 0.36 |
| Garson | 0.78 | 0.86 | 0.79 | 0.37 |
| Kirli masa (kişisiz) | 0.80 | 0.68 | 0.72 | 0.23 |
| Kirli masa (kişili) | 0.64 | 0.80 | 0.72 | 0.25 |
| **Tümü** | 0.76 | 0.81 | **0.76** | 0.30 |

## Kişi bulma: hazır COCO modeli ile karşılaştırma (aynı test görüntüleri)

SENUS kişileri tavandan bakışta küçük kutularla (baş/omuz, görüntünün ~%0,1'i) işaretler; hazır model kişiyi boydan
büyük kutuyla bulur. Bu yüzden IoU'ya dayalı AP hazır modeli haksızca sıfırlar. Adil ölçüt sağdaki iki sütundur:
işaretli kişinin merkezi bir tespit kutusunun içindeyse kişi bulunmuş sayılır (güven >= 0,35).

| Model | AP@0.5 (IoU) | Kesinlik (IoU) | Duyarlılık (IoU) | Kesinlik (merkez) | Duyarlılık (merkez) |
|---|---|---|---|---|---|
| Hazır YOLOv8n (COCO, person) | 0.00 | 0.00 | 0.00 | 0.20 | 0.04 |
| Bizim model (müşteri + garson) | 0.83 | 0.82 | 0.89 | 0.85 | 0.92 |

Hazır model eğitildiği açılardan (yandan, göz hizası) farklı bir tavan açısında kişilerin çoğunu kaçırır (alan kayması).
Ayrıca garsonla müşteriyi ayıramaz ve kirli masayı tanımaz; bizim model ikisini de ayrı sınıf olarak bulur.
Grafikler: calismalar/senus/ (results.png, confusion_matrix.png), test: calismalar/senus-test/.
