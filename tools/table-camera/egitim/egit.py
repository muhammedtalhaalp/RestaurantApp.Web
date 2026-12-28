"""SENUS ile masa kamerası modelini eğitir ve test bölmesinde ölçer.

Önce:  python egitim/senus_hazirla.py   (veri/senus-oturum, oturuma göre 70/15/15)
Sonra: python egitim/egit.py [--epochs 40] [--batch 8] [--device 0|cpu] [--yalniz-olc]

Çıktılar:
  calismalar/senus/              Ultralytics eğitim klasörü (grafikler, karışıklık matrisi, weights/best.pt)
  modeller/masa-senus.pt         kamera programının kullanacağı model (best.pt kopyası)
  egitim/sonuclar.md             test bölmesi sonuçları + hazır COCO modeliyle "kişi" karşılaştırması

Ayarlar (epoch, görüntü boyutu, erken durdurma) yalnız doğrulama bölmesine bakılarak seçilir; test bölmesi
en sonda bir kez ölçülür. Bu sonuçlar hazır veri setindendir; restoranın kendi kamerasındaki başarı değildir.
"""
import argparse, os, shutil, sys, time

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERI = os.path.join(KOK, "veri", "senus-oturum")
CALISMA = os.path.join(KOK, "calismalar")
MODEL = os.path.join(KOK, "modeller", "masa-senus.pt")
SINIFLAR = ["Customer", "Staff", "dirty_table_no_people", "dirty_table_with_people"]
TR = {"Customer": "Müşteri", "Staff": "Garson", "dirty_table_no_people": "Kirli masa (kişisiz)",
      "dirty_table_with_people": "Kirli masa (kişili)"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=40)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--device", default="0")
    ap.add_argument("--yalniz-olc", action="store_true", help="eğitmeden, var olan modeli ölç")
    a = ap.parse_args()

    from ultralytics import YOLO
    veri = os.path.join(VERI, "data.yaml")
    if not os.path.exists(veri):
        sys.exit("Önce: python egitim/senus_hazirla.py")

    if not a.yalniz_olc:
        basla = time.time()
        model = YOLO(os.path.join(KOK, "yolov8n.pt"))   # COCO ile eğitilmiş ağırlıklardan başlar (transfer öğrenme)
        model.train(data=veri, epochs=a.epochs, imgsz=a.imgsz, batch=a.batch, device=a.device, patience=10,
                    project=CALISMA, name="senus", exist_ok=True, seed=42, deterministic=True, workers=2,
                    plots=True, verbose=False)
        os.makedirs(os.path.dirname(MODEL), exist_ok=True)
        shutil.copy2(os.path.join(CALISMA, "senus", "weights", "best.pt"), MODEL)
        sure = (time.time() - basla) / 60
    else:
        sure = None

    # Test bölmesi: bir kez
    ours = YOLO(MODEL)
    r = ours.val(data=veri, split="test", imgsz=a.imgsz, batch=a.batch, device=a.device, project=CALISMA,
                 name="senus-test", exist_ok=True, plots=True, verbose=False)
    satirlar = []
    for i, ad in enumerate(SINIFLAR):
        p, rc, m50, m = r.box.class_result(i)
        satirlar.append("| %s | %.2f | %.2f | %.2f | %.2f |" % (TR[ad], p, rc, m50, m))

    # Kişi karşılaştırması (kendi hesabımız, egitim/kisi_karsilastir.py)
    sys.path.insert(0, os.path.join(KOK, "egitim"))
    from kisi_karsilastir import olc
    kars = [(ad, olc(m, sn, a.device)) for ad, m, sn in (("Hazır YOLOv8n (COCO, person)", os.path.join(KOK, "yolov8n.pt"), [0]),
                                                           ("Bizim model (müşteri + garson)", MODEL, [0, 1]))]

    md = ["# Masa kamerası modeli: SENUS sonuçları", "",
          "Hazır veri seti (SENUS, kafe tavan kameraları, CC BY 4.0) üzerinde; restoranın kendi kamerasındaki başarı değildir.",
          "Bölme kayıt oturumuna göre (egitim/senus_hazirla.py, veri/senus-oturum/bolme.csv); test bölmesi bir kez ölçüldü.", "",
          "Model: YOLOv8n (COCO ağırlıklarından transfer öğrenme), %d epoch üst sınır, erken durdurma 10, görüntü %d px."
          % (a.epochs, a.imgsz) + (" Eğitim süresi: %.0f dk." % sure if sure else ""), "",
          "## Test bölmesi (sınıf bazında)", "", "| Sınıf | Kesinlik | Duyarlılık | mAP@0.5 | mAP@0.5:0.95 |", "|---|---|---|---|---|",
          *satirlar, "| **Tümü** | %.2f | %.2f | **%.2f** | %.2f |" % (r.box.mp, r.box.mr, r.box.map50, r.box.map), "",
          "## Kişi bulma: hazır COCO modeli ile karşılaştırma (aynı test görüntüleri)", "",
          "SENUS kişileri tavandan bakışta küçük kutularla (baş/omuz, görüntünün ~%0,1'i) işaretler; hazır model kişiyi boydan",
          "büyük kutuyla bulur. Bu yüzden IoU'ya dayalı AP hazır modeli haksızca sıfırlar. Adil ölçüt sağdaki iki sütundur:",
          "işaretli kişinin merkezi bir tespit kutusunun içindeyse kişi bulunmuş sayılır (güven >= 0,35).", "",
          "| Model | AP@0.5 (IoU) | Kesinlik (IoU) | Duyarlılık (IoU) | Kesinlik (merkez) | Duyarlılık (merkez) |",
          "|---|---|---|---|---|---|",
          *["| %s | %.2f | %.2f | %.2f | %.2f | %.2f |" % (ad, k[0], k[1], k[2], k[4], k[5]) for ad, k in kars], "",
          "Hazır model eğitildiği açılardan (yandan, göz hizası) farklı bir tavan açısında kişilerin çoğunu kaçırır (alan kayması).",
          "Ayrıca garsonla müşteriyi ayıramaz ve kirli masayı tanımaz; bizim model ikisini de ayrı sınıf olarak bulur.",
          "Grafikler: calismalar/senus/ (results.png, confusion_matrix.png), test: calismalar/senus-test/."]
    open(os.path.join(KOK, "egitim", "sonuclar.md"), "w", encoding="utf-8").write("\n".join(md) + "\n")
    print("\n".join(md))


if __name__ == "__main__":
    main()
