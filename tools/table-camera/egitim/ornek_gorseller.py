"""Kirli masa örnekleri: test bölmesinde en çok kirli masa işaretli fotoğraflarda hazır model (sol) ile bizim model (sağ).

    python egitim/ornek_gorseller.py [--adet 4] [--device 0]
Çıktı: gosterim/ornek-<n>.jpg (git'e girmez). Bu fotoğraflar eğitimde hiç kullanılmadı (test bölmesi).
"""
import argparse, os, sys
import cv2
import numpy as np
KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, KOK)
sys.path.insert(0, os.path.join(KOK, "egitim"))
from table_camera import Detector  # noqa: E402
from gosterim import COCO_ESYA, SENUS_HARITA, ciz  # noqa: E402

TEST = os.path.join(KOK, "veri", "senus-oturum", "test")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--adet", type=int, default=4)
    ap.add_argument("--device", default="cpu")
    a = ap.parse_args()
    puan = []
    for ad in os.listdir(os.path.join(TEST, "images")):
        if not ad.startswith("photo_"):
            continue
        satir = [l.split()[0] for l in open(os.path.join(TEST, "labels", os.path.splitext(ad)[0] + ".txt"), encoding="utf-8") if l.strip()]
        puan.append((sum(c in ("2", "3") for c in satir), sum(c == "1" for c in satir), ad))
    puan.sort(reverse=True)
    secilen, oturum = [], set()
    for kirli, garson, ad in puan:            # farklı oturumlardan, kirli masası ve tercihen garsonu olanlar
        o = ad.split("_jpg")[0].rsplit("_", 1)[0]
        if o in oturum:
            continue
        oturum.add(o)
        secilen.append(ad)
        if len(secilen) == a.adet:
            break
    coco = Detector(os.path.join(KOK, "yolov8n.pt"), 0.35, COCO_ESYA)
    biz = Detector(os.path.join(KOK, "modeller", "masa-senus.pt"), 0.35, ["kirli_masa"], SENUS_HARITA)
    for d in (coco, biz):
        d.yolo.options["device"] = a.device
    os.makedirs(os.path.join(KOK, "gosterim"), exist_ok=True)
    for i, ad in enumerate(secilen, 1):
        kare = cv2.imread(os.path.join(TEST, "images", ad))
        sol = ciz(kare, [], {}, coco.detect(kare), "Hazir model (COCO)", "Kirli masayi tanimaz, garsonu ayiramaz")
        sag = ciz(kare, [], {}, biz.detect(kare), "Bizim model (SENUS)", "Turuncu: kirli masa, gri: garson, mavi: musteri")
        cv2.imwrite(os.path.join(KOK, "gosterim", "ornek-%d.jpg" % i),
                    np.hstack([sol, np.full((sol.shape[0], 6, 3), 255, np.uint8), sag]), [cv2.IMWRITE_JPEG_QUALITY, 92])
        print("ornek-%d.jpg" % i)


if __name__ == "__main__":
    main()
