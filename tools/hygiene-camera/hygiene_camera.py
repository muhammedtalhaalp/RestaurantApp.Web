"""LezzetPOS hijyen kamerası.

Mutfak kamerasından görüntü alır, kendi eğittiğimiz YOLOv8 modeliyle bu bilgisayarda (internetsiz)
inceler ve bonesiz / önlüksüz personel görürse ihlal fotoğrafıyla birlikte LezzetPOS'a bildirir.
LezzetPOS da uyarıyı yalnızca bu restoranın mutfak ekranına gönderir. Kamera görüntüsü hiçbir
tespit servisine gönderilmez; sunucuya yalnızca ihlal anının fotoğrafı gider.

Kullanım:
    python hygiene_camera.py              # normal mod (models/hijyen.pt gerekir)
    python hygiene_camera.py --demo       # model olmadan: B / O tuşları sahte ihlal gönderir
    python hygiene_camera.py --test-once  # giriş yapıp tek bir test ihlali gönderir ve çıkar
    python hygiene_camera.py --verbose --confidence 25   # modelin gördüğü her şeyi düşük eşikle yazdırır
    python hygiene_camera.py --source mutfak.mp4         # kamera yerine video dosyası / IP kamera adresi

Sunucu bağlantısı, görüntü kaynağı ve YOLO modeli ortak modülden gelir (tools/lezzet_common).

Ayarlar config.json dosyasından okunur (bkz. config.example.json ve README.md).
"""

import argparse
import sys
import time
from collections import deque
from pathlib import Path

import cv2

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))     # tools/: ortak modül
from lezzet_common.camera import FrameSource, encode_jpeg, resize_to_width, source_of  # noqa: E402
from lezzet_common.config import load_config as read_config  # noqa: E402
from lezzet_common.detection import YoloDetector  # noqa: E402
from lezzet_common.drawing import draw_box, draw_status  # noqa: E402
from lezzet_common.server import LezzetPosClient  # noqa: E402

CONFIG_PATH = HERE / "config.json"
DEFAULT_MODEL_PATH = "models/hijyen.pt"
WINDOW_TITLE = "LezzetPOS Hijyen Kamerasi (cikis: Q)"

# Gönderilen ihlal fotoğrafının en büyük genişliği (sunucu en fazla 2 MB kabul eder)
SNAPSHOT_MAX_WIDTH = 960
# Model 640 px görüntülerle eğitildi
INFERENCE_SIZE = 640

DEMO_KEYS = {
    ord("b"): "Bone takılmamış",
    ord("o"): "Önlük giyilmemiş",
}


def normalize_class_name(name):
    """'No Hairnet', 'no_hairnet' ve 'no-hairnet' aynı sınıf sayılsın."""
    return name.strip().lower().replace("_", "-").replace(" ", "-")


def load_config(path):
    config = read_config(path)
    if "roboflow" in config:
        print("Uyarı: config.json içindeki 'roboflow' bölümü artık kullanılmıyor; tespit yerel modelle yapılır. "
              "Bu bölümü (API anahtarıyla birlikte) silebilirsiniz.")
    config.setdefault("model", {})
    config["violation_classes"] = {
        normalize_class_name(k): v for k, v in config.get("violation_classes", {}).items()
    }
    return config


def make_client(config):
    return LezzetPosClient.from_config(
        config, "lezzet-hijyen-kamerasi",
        "Bu hesabın ihlal bildirme yetkisi yok. Kamera için 'Mutfak' rolünde bir hesap kullanın.")


def report_violation(client, violation_type, jpeg_bytes=None):
    files = {"image": ("ihlal.jpg", jpeg_bytes, "image/jpeg")} if jpeg_bytes else None
    return client.post("/AiVision/ReportHygieneViolation", data={"violationType": violation_type}, files=files)


def make_detector(settings, confidence):
    """Kendi eğittiğimiz YOLOv8 modeli (training/ klasörüne bakın). Sınıflar: bone, bonesiz, onluk,
    onluksuz; ihlal sayılanlar config.json'daki violation_classes ile seçilir."""
    return YoloDetector(settings.get("path", DEFAULT_MODEL_PATH), confidence / 100, settings.get("overlap", 45) / 100,
                        imgsz=INFERENCE_SIZE, base_dir=HERE, must_exist=True,
                        missing_hint="Eğitilen best.pt dosyasını bu ada kopyalayın (README, 4. bölüm). "
                                     "Model olmadan denemek için --demo kullanın.")


def detect(detector, frame):
    return [{"class": d.name, "confidence": d.confidence, "box": d.box} for d in detector.detect(frame)]


class ViolationTracker:
    """Tek karelik yanlış tespitlerle alarm çalmasın diye ihlali birkaç kontrol boyunca izler.

    Bir ihlal türü son `window` kontrolün en az `required` tanesinde görüldüyse ve o tür için
    son bildirimin üzerinden `cooldown` saniye geçtiyse bildirim tetiklenir. Tetiklendiğinde, aynı
    penceredeki kontrollerin en az `include_min` tanesinde görülen diğer ihlaller de (bekleme
    süresinde değillerse) aynı bildirime eklenir. Böylece model önlüğü her karede yakalayamasa da
    "bonesiz ve önlüksüz" bir kişi tek uyarı olarak gider.
    """

    def __init__(self, window, required, cooldown_seconds, include_min=1):
        self.window = window
        self.required = required
        self.include_min = include_min
        self.cooldown = cooldown_seconds
        self.history = deque(maxlen=window)
        self.last_reported = {}

    def update(self, detected_types, now=None):
        now = time.time() if now is None else now
        self.history.append(set(detected_types))

        def cooled_down(violation_type):
            return now - self.last_reported.get(violation_type, float("-inf")) >= self.cooldown

        def seen_count(violation_type):
            return sum(1 for checks in self.history if violation_type in checks)

        current = set(detected_types)
        any_ready = any(cooled_down(t) and seen_count(t) >= self.required for t in current)
        if not any_ready:
            return []

        seen_in_window = set().union(*self.history)
        to_report = sorted(t for t in seen_in_window if cooled_down(t) and seen_count(t) >= self.include_min)
        for violation_type in to_report:
            self.last_reported[violation_type] = now
        return to_report


class ConfidenceFilter:
    """Sınıf bazında en düşük güven eşiği. Modelin bazı sınıfları (ör. önlük) daha düşük güvenle
    bulunur; o sınıflara ayrı eşik verilir, verilmeyenler varsayılan eşiği kullanır (0-100)."""

    def __init__(self, default_percent, per_class_percent=None):
        self.default = default_percent
        self.per_class = {normalize_class_name(k): v for k, v in (per_class_percent or {}).items()}

    def threshold(self, class_name):
        return self.per_class.get(normalize_class_name(class_name), self.default)

    def lowest(self):
        """Modele verilecek eşik: düşük eşikli sınıfların tespiti modelde elenmesin."""
        return min([self.default, *self.per_class.values()])

    def accepts(self, prediction):
        return prediction["confidence"] * 100 >= self.threshold(prediction["class"])


def draw_predictions(frame, predictions, violation_classes):
    for p in predictions:
        is_violation = normalize_class_name(p["class"]) in violation_classes
        color = (0, 0, 255) if is_violation else (0, 200, 0)
        draw_box(frame, p["box"], f"{p['class']} {p['confidence']:.0%}", color, thickness=2, scale=0.6)


def send_violation(client, violation_type, frame):
    snapshot, _ = resize_to_width(frame, SNAPSHOT_MAX_WIDTH)
    try:
        report_violation(client, violation_type, encode_jpeg(snapshot))
        print(f"[{time.strftime('%H:%M:%S')}] İhlal bildirildi: {violation_type}")
        return True
    except Exception as ex:
        print(f"[{time.strftime('%H:%M:%S')}] İhlal bildirilemedi ({violation_type}): {ex}")
        return False


def run_test_once(config, client):
    camera = FrameSource(source_of(config))
    try:
        frame = camera.read()
    finally:
        camera.release()
    client.login()
    if send_violation(client, "TEST - Kamera bağlantı denemesi", frame):
        print("Test başarılı: mutfak ekranında uyarı görünmelidir.")
    else:
        sys.exit(1)


def run_loop(config, client, demo, verbose=False):
    detector = None
    if not demo:
        settings = config["model"]
        confidence = ConfidenceFilter(settings.get("confidence", 50), settings.get("class_confidence"))
        detector = make_detector(settings, confidence.lowest())
        class_info = ", ".join(f"{k} %{v}" for k, v in confidence.per_class.items())
        print(f"Model: {settings.get('path', DEFAULT_MODEL_PATH)} (yerel) | güven eşiği: %{confidence.default}"
              + (f" (sınıf bazında: {class_info})" if class_info else ""))

    violation_classes = config["violation_classes"]
    window = config.get("detection_window", 5)
    tracker = ViolationTracker(window,
                               config.get("detections_required", 3),
                               config.get("cooldown_seconds", 60),
                               config.get("detections_to_include", 1))
    interval = config.get("check_interval_seconds", 1.0)
    # Bildirim fotoğrafı için penceredeki karelerden en çok ihlal içereni seçilir
    recent_snapshots = deque(maxlen=window)

    client.login()
    camera = FrameSource(source_of(config))
    print("Kamera açıldı." + (" DEMO modu: B = bonesiz, O = önlüksüz ihlali gönderir." if demo else ""))

    predictions, last_check, status = [], 0.0, "Basliyor..."
    try:
        while True:
            frame = camera.read()
            now = time.time()

            if detector and now - last_check >= interval:
                last_check = now
                try:
                    raw_predictions = detect(detector, frame)
                    predictions = [p for p in raw_predictions if confidence.accepts(p)]
                    if verbose:
                        seen = ", ".join(
                            f"{p['class']} %{p['confidence'] * 100:.0f}" + ("" if confidence.accepts(p) else " (eşik altı)")
                            for p in raw_predictions) or "hiçbir şey"
                        print(f"[{time.strftime('%H:%M:%S')}] Model gördü: {seen}")
                    detected_types = {violation_classes[normalize_class_name(p["class"])]
                                      for p in predictions
                                      if normalize_class_name(p["class"]) in violation_classes}
                    annotated = frame.copy()
                    draw_predictions(annotated, predictions, violation_classes)
                    recent_snapshots.append((len(detected_types), annotated))

                    to_report = tracker.update(detected_types, now)
                    if to_report:
                        # Penceredeki ihlaller tek bildirim ve tek kayıt olarak gider
                        best_snapshot = max(reversed(recent_snapshots), key=lambda s: s[0])[1]
                        send_violation(client, ", ".join(to_report), best_snapshot)
                    status = f"{len(predictions)} tespit, {len(detected_types)} ihlal turu"
                except Exception as ex:
                    status = "Model hatasi"
                    print(f"Tespit başarısız: {ex}")

            display = frame.copy()
            draw_predictions(display, predictions, violation_classes)
            draw_status(display, "DEMO: B=bonesiz O=onluksuz" if demo else status)
            cv2.imshow(WINDOW_TITLE, display)

            key = cv2.waitKey(1) & 0xFF
            if key in (ord("q"), 27):
                break
            if demo and key in DEMO_KEYS:
                send_violation(client, DEMO_KEYS[key], frame)
    finally:
        camera.release()
        cv2.destroyAllWindows()


def main():
    parser = argparse.ArgumentParser(description="LezzetPOS hijyen kamerası")
    parser.add_argument("--config", type=Path, default=CONFIG_PATH, help="Ayar dosyası (varsayılan: config.json)")
    parser.add_argument("--demo", action="store_true", help="Model olmadan çalış; B / O tuşları sahte ihlal gönderir")
    parser.add_argument("--test-once", action="store_true", help="Giriş yapıp tek bir test ihlali gönder ve çık")
    parser.add_argument("--verbose", action="store_true", help="Modelin her kontrolde gördüğü tüm sınıfları ve güvenlerini yaz")
    parser.add_argument("--source", help="Kamera numarası, video dosyası ya da http:// / rtsp:// adresi (config.json'daki camera_source / camera_index yerine)")
    parser.add_argument("--confidence", type=int, help="config.json'daki güven eşiğini (0-100) bu çalıştırma için geçersiz kıl")
    args = parser.parse_args()

    config = load_config(args.config)
    if args.confidence is not None:
        config["model"]["confidence"] = args.confidence
    if args.source is not None:
        config["camera_source"] = args.source
    client = make_client(config)

    if args.test_once:
        run_test_once(config, client)
    else:
        run_loop(config, client, args.demo, args.verbose)


if __name__ == "__main__":
    main()
