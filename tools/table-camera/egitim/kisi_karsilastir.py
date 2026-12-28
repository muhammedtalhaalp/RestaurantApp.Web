"""Kişi bulma karşılaştırması.

Dikkat: SENUS kişileri tavandan bakışta küçük kutularla (baş/omuz, görüntünün ~%0,1'i) işaretler; hazır COCO modeli
kişiyi boydan büyük kutuyla bulur. Kutular örtüşmediği için IoU'ya dayalı AP hazır modeli haksızca sıfırlar.
Bu yüzden ikinci, etiket biçiminden bağımsız ölçüt de verilir: işaretli kişinin merkezi bir tespit kutusunun
içindeyse kişi bulunmuş sayılır (her tespit en çok bir kişiyi karşılar; güven >= 0,35).

Birinci ölçüt (Ultralytics val'den bağımsız, kendi hesabımız): test bölmesinde müşteri+garson
etiketleri "kişi" sayılır; hazır COCO modelinin "person" tespitleri ile bizim modelin müşteri+garson tespitleri
IoU>=0,5 ile eşlenir. AP@0.5: güvene göre sıralı tespitlerden 101 noktalı kesinlik–duyarlılık eğrisi (COCO usulü)."""
import os, sys
import numpy as np
KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST = os.path.join(KOK, "veri", "senus-oturum", "test")


def iou(a, b):
    x1, y1 = np.maximum(a[:, None, 0], b[None, :, 0]), np.maximum(a[:, None, 1], b[None, :, 1])
    x2, y2 = np.minimum(a[:, None, 2], b[None, :, 2]), np.minimum(a[:, None, 3], b[None, :, 3])
    ic = np.clip(x2 - x1, 0, None) * np.clip(y2 - y1, 0, None)
    alan = lambda k: (k[:, 2] - k[:, 0]) * (k[:, 3] - k[:, 1])
    return ic / (alan(a)[:, None] + alan(b)[None, :] - ic + 1e-9)


def olc(model, siniflar, device):
    from ultralytics import YOLO
    m = YOLO(model)
    kayit, toplam_gt = [], 0
    tp35 = fp35 = 0
    mtp = mfp = 0
    for ad in sorted(os.listdir(os.path.join(TEST, "images"))):
        img = os.path.join(TEST, "images", ad)
        r = m.predict(img, conf=0.001, iou=0.7, classes=siniflar, device=device, verbose=False, max_det=300)[0]
        h, w = r.orig_shape
        gt = []
        for s in open(os.path.join(TEST, "labels", os.path.splitext(ad)[0] + ".txt"), encoding="utf-8"):
            p = s.split()
            if p and p[0] in ("0", "1"):
                cx, cy, bw, bh = (float(v) for v in p[1:5])
                gt.append([(cx - bw / 2) * w, (cy - bh / 2) * h, (cx + bw / 2) * w, (cy + bh / 2) * h])
        gt = np.array(gt).reshape(-1, 4)
        toplam_gt += len(gt)
        b = r.boxes.xyxy.cpu().numpy(); c = r.boxes.conf.cpu().numpy()
        sira = np.argsort(-c)
        b, c = b[sira], c[sira]
        kullanildi = np.zeros(len(gt), bool)
        M = iou(b, gt) if len(b) and len(gt) else np.zeros((len(b), len(gt)))
        for i in range(len(b)):
            j = int(np.argmax(M[i])) if len(gt) else -1
            ok = j >= 0 and M[i, j] >= 0.5 and not kullanildi[j]
            if ok:
                kullanildi[j] = True
            kayit.append((c[i], ok))
            if c[i] >= 0.35:
                tp35 += ok; fp35 += not ok
        # merkez ölçütü
        alindi = np.zeros(len(gt), bool)
        merk = (gt[:, :2] + gt[:, 2:]) / 2 if len(gt) else np.zeros((0, 2))
        for i in range(len(b)):
            if c[i] < 0.35:
                break
            icinde = np.where((merk[:, 0] >= b[i, 0]) & (merk[:, 0] <= b[i, 2]) & (merk[:, 1] >= b[i, 1]) & (merk[:, 1] <= b[i, 3]) & ~alindi)[0]
            if len(icinde):
                alindi[icinde[0]] = True; mtp += 1
            else:
                mfp += 1
    kayit.sort(key=lambda x: -x[0])
    tp = np.cumsum([k[1] for k in kayit]); fp = np.cumsum([not k[1] for k in kayit])
    rec = tp / max(1, toplam_gt); prec = tp / np.maximum(1, tp + fp)
    prec = np.maximum.accumulate(prec[::-1])[::-1]
    ap = np.mean([prec[rec >= t].max() if (rec >= t).any() else 0 for t in np.linspace(0, 1, 101)])
    return ap, tp35 / max(1, tp35 + fp35), tp35 / max(1, toplam_gt), toplam_gt, mtp / max(1, mtp + mfp), mtp / max(1, toplam_gt)


if __name__ == "__main__":
    dev = sys.argv[1] if len(sys.argv) > 1 else "0"
    for ad, model, sn in (("Hazır YOLOv8n (COCO person)", os.path.join(KOK, "yolov8n.pt"), [0]),
                          ("Bizim model (müşteri+garson)", os.path.join(KOK, "modeller", "masa-senus.pt"), [0, 1])):
        ap, p, r, n, mp, mr = olc(model, sn, dev)
        print("| %s | %.2f | %.2f | %.2f | %.2f | %.2f |" % (ad, ap, p, r, mp, mr))
