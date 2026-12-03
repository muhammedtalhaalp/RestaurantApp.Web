"""Görüntü kaynağı ve kare yardımcıları."""

import sys
import time
from pathlib import Path

import cv2


class FrameSource:
    """Görüntü kaynağı: kamera numarası (0, 1…), ağ akışı (telefonda IP kamera uygulaması, tavan
    kamerasının RTSP adresi) ya da video dosyası. Video dosyası gerçek zaman hızında oynatılır ve
    bitince başa sarar; böylece kayıtlı bir kamera videosu canlı kamera gibi kullanılabilir.
    Canlı kaynak koparsa bir kez yeniden bağlanmayı dener."""

    def __init__(self, source):
        if isinstance(source, str) and source.strip().isdigit():
            source = int(source)
        self.source = source
        self.is_file = isinstance(source, str) and Path(source).is_file()
        self.is_stream = isinstance(source, str) and not self.is_file
        if isinstance(source, str) and not self.is_file and "://" not in source:
            sys.exit(f"Görüntü kaynağı bulunamadı: {source}\nKamera numarası (0), video dosyası ya da http:// / rtsp:// adresi verin.")
        try:
            self._open()
        except RuntimeError as exc:
            sys.exit(f"{exc} Kamera başka bir programda açık ya da adres / numara yanlış olabilir.")

    def _open(self):
        # Windows'ta DirectShow arka ucu kamerayı daha hızlı açar
        if isinstance(self.source, int) and sys.platform == "win32":
            self.capture = cv2.VideoCapture(self.source, cv2.CAP_DSHOW)
        else:
            self.capture = cv2.VideoCapture(self.source)
        if not self.capture.isOpened():
            raise RuntimeError(f"Görüntü kaynağı açılamadı: {self.source}.")
        if self.is_file:
            self.fps = self.capture.get(cv2.CAP_PROP_FPS) or 25.0
            self.frame_count = int(self.capture.get(cv2.CAP_PROP_FRAME_COUNT)) or 0
            self.position = 0
            self.started = time.time()

    def read(self):
        if self.is_file:
            return self._read_file()
        ok, frame = self.capture.read()
        if not ok or frame is None:
            # Ağ akışı kopmuş ya da kamera çıkarılmış olabilir: bir kez yeniden bağlan
            self.capture.release()
            time.sleep(1)
            self._open()
            ok, frame = self.capture.read()
        if not ok or frame is None:
            raise RuntimeError("Görüntü kaynağından kare alınamadı.")
        return frame

    def _read_file(self):
        # Geçen süreye karşılık gelen kareye kadar ilerle (grab kareyi çözmeden atlar)
        target = int((time.time() - self.started) * self.fps)
        if self.frame_count and target >= self.frame_count:
            self._rewind()
            target = 0
        while self.position < target:
            if not self.capture.grab():
                break
            self.position += 1
        ok, frame = self.capture.read()
        self.position += 1
        if not ok or frame is None:
            self._rewind()
            ok, frame = self.capture.read()
            if not ok or frame is None:
                raise RuntimeError(f"Video dosyası okunamadı: {self.source}")
        return frame

    def _rewind(self):
        self.capture.set(cv2.CAP_PROP_POS_FRAMES, 0)
        self.position = 0
        self.started = time.time()

    def release(self):
        self.capture.release()


def source_of(config):
    """Ayarlardaki görüntü kaynağı: camera_source (dosya / adres / numara), yoksa camera_index."""
    return config.get("camera_source", config.get("camera_index", 0))


def resize_to_width(frame, max_width):
    """Kareyi en fazla max_width genişliğe küçültür; (kare, ölçek) döner."""
    height, width = frame.shape[:2]
    if width <= max_width:
        return frame, 1.0
    scale = max_width / width
    return cv2.resize(frame, (max_width, int(height * scale))), scale


def encode_jpeg(frame, quality=80):
    ok, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        raise RuntimeError("Kamera karesi JPEG'e çevrilemedi.")
    return buffer.tobytes()
