"""OpenCV ekran yazıları. OpenCV'nin yazı tipi Türkçe karakter çizemez; metinler sadeleştirilir."""

import cv2

_TR = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")


def ascii_name(text):
    return str(text).translate(_TR)


def draw_text(frame, text, origin, color=(255, 255, 255), scale=0.55):
    """Koyu zeminli etiket; origin yazının sol alt köşesidir."""
    text = ascii_name(text)
    x, y = origin
    (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, scale, 1)
    cv2.rectangle(frame, (x - 3, y - th - 5), (x + tw + 3, y + 5), (30, 20, 35), -1)
    cv2.putText(frame, text, (x, y), cv2.FONT_HERSHEY_SIMPLEX, scale, color, 1, cv2.LINE_AA)


def draw_status(frame, text, color=(255, 255, 255), scale=0.6):
    """Karenin altına gölgeli durum satırı."""
    text = ascii_name(text)
    y = frame.shape[0] - 12
    cv2.putText(frame, text, (10, y), cv2.FONT_HERSHEY_SIMPLEX, scale, (0, 0, 0), 4, cv2.LINE_AA)
    cv2.putText(frame, text, (10, y), cv2.FONT_HERSHEY_SIMPLEX, scale, color, 1, cv2.LINE_AA)


def draw_box(frame, box, label, color, thickness=1, scale=0.45):
    """(x1, y1, x2, y2) kutusu ve üstünde etiketi."""
    x1, y1, x2, y2 = (int(v) for v in box)
    cv2.rectangle(frame, (x1, y1), (x2, y2), color, thickness)
    cv2.putText(frame, ascii_name(label), (x1, max(12, y1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, scale, color,
                max(1, thickness), cv2.LINE_AA)
