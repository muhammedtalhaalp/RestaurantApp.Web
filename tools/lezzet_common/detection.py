"""Yerel YOLO modeli (Ultralytics). Görüntü bu bilgisayarda işlenir; hiçbir tespit servisine gitmez.

Hijyen kamerası kendi eğittiğimiz modeli (models/hijyen.pt), masa kamerası COCO ile eğitilmiş hazır
modeli (yolov8n.pt, ilk çalıştırmada indirilir) kullanır; ikisi de bu sınıf üzerinden çalışır.
"""

import sys
from collections import namedtuple
from pathlib import Path

# box = (x1, y1, x2, y2) piksel; track_id yalnız iz takibinde, kesinleşmemişse None
Detection = namedtuple("Detection", "name confidence box track_id")


class YoloDetector:
    def __init__(self, model, confidence=0.35, iou=None, imgsz=None, base_dir=None, must_exist=False, missing_hint=""):
        """model: dosya yolu ya da Ultralytics'in kendisi indirebileceği hazır model adı (yolov8n.pt).
        confidence / iou 0–1. Göreli yol önce base_dir'de aranır. must_exist: kendi eğittiğimiz model
        gibi indirilemeyecek bir dosyaysa, yoksa program missing_hint açıklamasıyla durur."""
        path = Path(model)
        if base_dir is not None and not path.is_absolute():
            path = Path(base_dir) / path
        if must_exist and not path.exists():
            sys.exit(f"Model dosyası bulunamadı: {path}\n{missing_hint}".rstrip())
        if not path.exists():
            path = Path(model)              # hazır model adı: Ultralytics indirir
        from ultralytics import YOLO      # ağır kütüphane; yalnız model gerektiğinde yüklenir
        self.model = YOLO(str(path))
        self.names = self.model.names
        self.options = {"conf": confidence, "verbose": False}
        if iou is not None:
            self.options["iou"] = iou
        if imgsz is not None:
            self.options["imgsz"] = imgsz

    def detect(self, frame):
        """Karedeki tespitler: [Detection, ...]"""
        return self._detections(self.model.predict(frame, **self.options)[0])

    def track(self, frame, tracker="bytetrack.yaml"):
        """Aynı tespit + kareler arası geçici iz kimlikleri (ByteTrack, `lap` paketi gerekir).
        Kareler sırayla verilmelidir."""
        return self._detections(self.model.track(frame, persist=True, tracker=tracker, **self.options)[0])

    def _detections(self, result):
        out = []
        boxes = result.boxes
        if boxes is None:
            return out
        ids = boxes.id.tolist() if boxes.id is not None else [None] * len(boxes)
        for xyxy, cls, conf, tid in zip(boxes.xyxy.tolist(), boxes.cls.tolist(), boxes.conf.tolist(), ids):
            out.append(Detection(self.names[int(cls)], float(conf), tuple(int(v) for v in xyxy),
                                 int(tid) if tid is not None else None))
        return out
