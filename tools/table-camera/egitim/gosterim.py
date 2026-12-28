"""Gösterim videosu: aynı kareler üzerinde hazır COCO modeli ile kendi SENUS modelimizi yan yana çalıştırır.

    python egitim/gosterim.py                                  # SENUS test bölmesindeki ardışık tavan kamerası kareleri
    python egitim/gosterim.py --video salon.mp4 --saniye 0.5   # kendi videonuz (0,5 sn'de bir kare)

Sol: hazır YOLOv8n (COCO). Herkes "kişi"dir; garson da masayı dolu yapar, kirli masayı tanımaz (yalnız bardak/kase).
Sağ: SENUS ile eğittiğimiz model. Garsonu ayırır (masayı dolu yapmaz), kirli masayı bulur (Toplanacak).
İkisi de aynı karar zincirini kullanır: table_camera.classify (kutu–masa kesişimi) + StatusTracker (zamansal doğrulama).

Masa alanları elle çizilmez. Kare klasöründe, insanların elle işaretlediği etiketlerden (modellerden bağımsız)
müşterilerin karelerin çoğunda oturduğu yerler bulunur ve her oturma kümesi bir masa alanı olur. Videoda iki modelin
masa kutuları (COCO "dining table", SENUS kirli masa) toplanır. Gerçek kullanımda alanlar --calibrate ile çizilir.

Çıktı: gosterim/masa-gosterim.mp4 ve gosterim/kararlar.csv (yöntem, kare, saniye, masa, eski, yeni). Klasör git'e girmez.
Görüntü sunucuya gönderilmez; bu betik sunucuya hiç bağlanmaz.
"""
import argparse, csv, os, re, shutil, subprocess, sys

import cv2
import numpy as np

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, KOK)
from table_camera import (STAFF, STATUS_CLEARING, STATUS_COLORS, STATUS_EMPTY, STATUS_LABELS, STATUS_OCCUPIED,  # noqa: E402
                          Detector, StatusTracker, TableRegion, classify)

COCO_ESYA = ["cup", "bowl", "bottle", "wine glass", "fork", "knife", "spoon", "pizza", "sandwich", "cake", "donut"]
SENUS_HARITA = {"Customer": "person", "Staff": STAFF, "dirty_table_no_people": "kirli_masa",
                "dirty_table_with_people": "kirli_masa"}


def kareler(args):
    """(zaman_sn, kare) üretir."""
    if args.video:
        cap = cv2.VideoCapture(args.video)
        fps = cap.get(cv2.CAP_PROP_FPS) or 25
        adim = max(1, round(fps * args.saniye))
        i = 0
        while True:
            ok, kare = cap.read()
            if not ok:
                break
            if i % adim == 0:
                yield i / fps, kare
            i += 1
        return
    d = args.kareler
    adlar = [a for a in os.listdir(d) if re.match(r"videos_(\d+)", a)]
    sirali = sorted(adlar, key=lambda a: int(re.match(r"videos_(\d+)", a).group(1)))
    goruldu = set()
    for a in sirali:
        n = int(re.match(r"videos_(\d+)", a).group(1))
        if n in goruldu or not (args.ilk <= n <= args.son):
            continue
        goruldu.add(n)
        args.adlar.append(a)
        yield n * args.saniye, cv2.imread(os.path.join(d, a))


def oturma_alanlari(args, liste_adlari, w, h, izgara=32, en_az=0.35):
    """Etiketlerdeki müşteri (sınıf 0) merkezlerinden, karelerin en az %35'inde dolu olan ızgara hücreleri; komşu
    hücreler birleştirilip her küme bir masa alanı olur."""
    say = np.zeros((izgara, izgara), np.float32)
    etiket_klasoru = os.path.join(os.path.dirname(args.kareler.rstrip("/\\")), "labels")
    for ad in liste_adlari:
        dolu = np.zeros_like(say, bool)
        for satir in open(os.path.join(etiket_klasoru, os.path.splitext(ad)[0] + ".txt"), encoding="utf-8"):
            p = satir.split()
            if p and p[0] == "0":
                cx, cy = float(p[1]), float(p[2])
                dolu[min(izgara - 1, int(cy * izgara)), min(izgara - 1, int(cx * izgara))] = True
        say += dolu
    maske = (say >= en_az * len(liste_adlari)).astype(np.uint8)
    maske = cv2.dilate(maske, np.ones((3, 3), np.uint8))
    n, _, stats, _ = cv2.connectedComponentsWithStats(maske)
    alanlar = []
    for i in range(1, n):
        x, y, bw, bh, _ = stats[i]
        alanlar.append((x / izgara, y / izgara, (x + bw) / izgara, (y + bh) / izgara))
    alanlar.sort(key=lambda a: (round(a[1] * 4), a[0]))
    return [TableRegion(i + 1, "Masa %d" % (i + 1), [(a[0], a[1]), (a[2], a[1]), (a[2], a[3]), (a[0], a[3])])
            for i, a in enumerate(alanlar)]


def iou(a, b):
    x1, y1, x2, y2 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    ic = max(0, x2 - x1) * max(0, y2 - y1)
    return ic / float((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - ic or 1)


def masa_alanlari(kutular, kare_sayisi, w, h, en_az=0.25, pay=0.15):
    """Kareler boyunca bulunan masa kutularını kümeler; karelerin en az %25'inde görülen küme masadır."""
    kumeler = []  # [toplam kutu, sayı, kareler]
    for k, kutu in kutular:
        for c in kumeler:
            if iou(c[0] / c[1], np.array(kutu, float)) > 0.4:
                c[0] += kutu
                c[1] += 1
                c[2].add(k)
                break
        else:
            kumeler.append([np.array(kutu, float), 1, {k}])
    alanlar = []
    for c in kumeler:
        if len(c[2]) < en_az * kare_sayisi:
            continue
        x1, y1, x2, y2 = c[0] / c[1]
        px, py = (x2 - x1) * pay, (y2 - y1) * pay
        x1, y1, x2, y2 = max(0, x1 - px), max(0, y1 - py), min(w, x2 + px), min(h, y2 + py)
        alanlar.append((x1 / w, y1 / h, x2 / w, y2 / h))
    # Kesişen alanlardan büyüğü kalır (aynı masa iki model tarafından biraz farklı bulunmuş olabilir)
    alanlar.sort(key=lambda a: -(a[2] - a[0]) * (a[3] - a[1]))
    secilen = []
    for a in alanlar:
        if all(iou(a, b) < 0.3 for b in secilen):
            secilen.append(a)
    secilen.sort(key=lambda a: (round(a[1] * 4), a[0]))
    return [TableRegion(i + 1, "Masa %d" % (i + 1), [(a[0], a[1]), (a[2], a[1]), (a[2], a[3]), (a[0], a[3])])
            for i, a in enumerate(secilen)]


RENK = {"person": (215, 120, 70), STAFF: (180, 180, 180), "kirli_masa": (20, 150, 230)}
AD = {"person": "kisi", STAFF: "garson", "kirli_masa": "kirli masa"}


def ciz(kare, alanlar, durumlar, tespitler, baslik, alt):
    img = kare.copy()
    ust = img.copy()
    for r in alanlar:
        cv2.fillPoly(ust, [r.points], STATUS_COLORS[durumlar.get(r.table_id)] if durumlar.get(r.table_id) else (120, 120, 120))
    cv2.addWeighted(ust, 0.28, img, 0.72, 0, img)
    for ad, conf, (x1, y1, x2, y2) in tespitler:
        if ad == "dining table":
            continue
        renk = RENK.get(ad, (40, 200, 230))
        cv2.rectangle(img, (x1, y1), (x2, y2), renk, 2)
        cv2.putText(img, "%s %.0f" % (AD.get(ad, ad), conf * 100), (x1, max(12, y1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.42, renk, 1, cv2.LINE_AA)
    for r in alanlar:
        d = durumlar.get(r.table_id)
        renk = STATUS_COLORS[d] if d else (120, 120, 120)
        cv2.polylines(img, [r.points], True, renk, 2)
        x, y = r.points.min(axis=0)
        etiket = "%s: %s" % (r.name, STATUS_LABELS[d])
        (tw, th), _ = cv2.getTextSize(etiket, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
        cv2.rectangle(img, (int(x), int(y)), (int(x) + tw + 8, int(y) + th + 8), renk, -1)
        cv2.putText(img, etiket, (int(x) + 4, int(y) + th + 3), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1, cv2.LINE_AA)
    bant = np.full((64, img.shape[1], 3), (40, 21, 74), np.uint8)
    cv2.putText(bant, baslik, (12, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (255, 255, 255), 2, cv2.LINE_AA)
    cv2.putText(bant, alt, (12, 52), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (225, 200, 230), 1, cv2.LINE_AA)
    return np.vstack([bant, img])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kareler", default=os.path.join(KOK, "veri", "senus-oturum", "test", "images"))
    ap.add_argument("--ilk", type=int, default=300, help="kare klasöründe ilk kare numarası")
    ap.add_argument("--son", type=int, default=499)
    ap.add_argument("--video")
    ap.add_argument("--saniye", type=float, default=1.0, help="iki kare arası saniye")
    ap.add_argument("--model", default=os.path.join(KOK, "modeller", "masa-senus.pt"))
    ap.add_argument("--hiz", type=float, default=3.0, help="çıktı videosunda saniyedeki kare")
    ap.add_argument("--cikti", default=os.path.join(KOK, "gosterim"))
    ap.add_argument("--device", default="cpu")
    args = ap.parse_args()
    args.adlar = []

    liste = list(kareler(args))
    if not liste:
        sys.exit("Kare bulunamadı.")
    h, w = liste[0][1].shape[:2]
    print("%d kare, %dx%d" % (len(liste), w, h))

    coco = Detector(os.path.join(KOK, "yolov8n.pt"), 0.35, COCO_ESYA)
    biz = Detector(args.model, 0.35, ["kirli_masa"], SENUS_HARITA)
    for d in (coco, biz):
        d.yolo.options["device"] = args.device

    sonuc = []
    kutular = []
    for k, (t, kare) in enumerate(liste):
        a, b = coco.detect(kare), biz.detect(kare)
        sonuc.append((a, b))
        kutular += [(k, box) for ad, _, box in a if ad == "dining table"]
        kutular += [(k, box) for ad, _, box in b if ad == "kirli_masa"]
    alanlar = oturma_alanlari(args, args.adlar, w, h) if not args.video else masa_alanlari(kutular, len(liste), w, h)
    if not alanlar:
        sys.exit("Karelerde masa bulunamadı; masa alanlarını table_camera.py --calibrate ile çizin.")
    for r in alanlar:
        r.prepare(w, h)
    print("%d masa alanı bulundu" % len(alanlar))

    hold = {STATUS_OCCUPIED: 2 * args.saniye, STATUS_EMPTY: 3 * args.saniye, STATUS_CLEARING: 3 * args.saniye}
    izci = {y: {r.table_id: StatusTracker(hold, gap_tolerance=args.saniye) for r in alanlar} for y in ("coco", "biz")}
    os.makedirs(args.cikti, exist_ok=True)
    yol = os.path.join(args.cikti, "masa-gosterim.mp4")
    yazar = None
    kayit = open(os.path.join(args.cikti, "kararlar.csv"), "w", newline="", encoding="utf-8-sig")
    cw = csv.writer(kayit)
    cw.writerow(["yontem", "kare", "saniye", "masa", "eski", "yeni"])
    degisim = {"coco": 0, "biz": 0}
    # Etiket varsa: her karede, masa alanında işaretli müşteri var mı (gerçek durum) ile modellerin kesinleşen kararı
    etiket_klasoru = None if args.video else os.path.join(os.path.dirname(args.kareler.rstrip("/\\")), "labels")
    dogru = {"coco": 0, "biz": 0}
    sayilan = 0
    for k, ((t, kare), (a, b)) in enumerate(zip(liste, sonuc)):
        paneller = []
        if etiket_klasoru:
            gercek = {r.table_id: False for r in alanlar}
            for satir in open(os.path.join(etiket_klasoru, os.path.splitext(args.adlar[k])[0] + ".txt"), encoding="utf-8"):
                p = satir.split()
                if p and p[0] == "0":
                    cx, cy = float(p[1]) * w, float(p[2]) * h
                    for r in alanlar:
                        if r.contains_center((cx, cy, cx, cy)):
                            gercek[r.table_id] = True
            sayilan += len(alanlar)
        for y, tes, baslik, alt in (("coco", a, "Hazir model (YOLOv8n, COCO)", "Herkes 'kisi': garson da masayi dolu yapar"),
                                    ("biz", b, "Bizim model (SENUS ile egitildi)", "Garson masayi dolu yapmaz, kirli masa = Toplanacak")):
            durum = {}
            for r in alanlar:
                iz = izci[y][r.table_id]
                once = iz.confirmed
                if iz.update(classify(r, tes, 0.2), t):
                    degisim[y] += 1
                    cw.writerow([y, k, round(t, 1), r.name, once or "", iz.confirmed])
                durum[r.table_id] = iz.confirmed
            if etiket_klasoru:
                for r in alanlar:
                    if durum[r.table_id] is not None:
                        dogru[y] += (durum[r.table_id] == STATUS_OCCUPIED) == gercek[r.table_id]
            paneller.append(ciz(kare, alanlar, durum, tes, baslik, alt))
        cikti = np.hstack([paneller[0], np.full((paneller[0].shape[0], 6, 3), 255, np.uint8), paneller[1]])
        if yazar is None:
            yazar = cv2.VideoWriter(yol, cv2.VideoWriter_fourcc(*"mp4v"), args.hiz, (cikti.shape[1], cikti.shape[0]))
        yazar.write(cikti)
    yazar.release()
    kayit.close()
    # OpenCV'nin mp4v kodlaması bazı oynatıcılarda (PowerPoint) açılmaz; ffmpeg varsa H.264'e çevrilir
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg:
        gecici = yol.replace(".mp4", "-h264.mp4")
        if subprocess.run([ffmpeg, "-v", "error", "-y", "-i", yol, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20",
                           "-movflags", "+faststart", gecici]).returncode == 0:
            os.replace(gecici, yol)
    print("Video: %s" % yol)
    print("Durum değişikliği: hazır model %d, bizim model %d" % (degisim["coco"], degisim["biz"]))
    if etiket_klasoru and sayilan:
        print("Etikete göre doğru masa kararı (dolu/değil, kare x masa = %d): hazır model %%%.0f, bizim model %%%.0f"
              % (sayilan, 100 * dogru["coco"] / sayilan, 100 * dogru["biz"] / sayilan))


if __name__ == "__main__":
    main()
