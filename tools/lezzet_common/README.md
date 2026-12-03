# Ortak modül (`lezzet_common`)

`tools/` altındaki Python programlarının paylaştığı kod. Bir hata ya da değişiklik burada bir kez düzeltilir,
hepsine geçer.

| Modül | İçerik | Kullananlar |
|---|---|---|
| `server.py` | `LezzetPosClient`: `/Auth/ApiLogin` ile giriş, Bearer token + `X-Client-App` başlığı, süresi dolan oturumda bir kez yeniden giriş, 401/403 ve eski sunucunun Login/AccessDenied yönlendirmesi, `success:false` → hata | hijyen kamerası, masa kamerası, satış tahmini |
| `camera.py` | `FrameSource` (kamera numarası, `http://`/`rtsp://` akışı, gerçek hızda oynayıp başa saran video dosyası; kopan canlı kaynağa yeniden bağlanma), `source_of`, `resize_to_width`, `encode_jpeg` | hijyen kamerası, masa kamerası |
| `detection.py` | `YoloDetector` (yerel Ultralytics YOLO): `detect` ve ByteTrack ile `track`; sonuç `Detection(name, confidence, box, track_id)` | hijyen kamerası, masa kamerası |
| `drawing.py` | `ascii_name`, `draw_text`, `draw_status`, `draw_box` (OpenCV Türkçe karakter çizemez; metinler sadeleştirilir) | iki kamera ve eğitim/etiketleme araçları |
| `config.py` | `load_config`, `save_config` | iki kamera |

Her program bu klasörü kendisi bulur (`sys.path`'e `tools/` eklenir); ayrıca kurulum gerekmez. Paket kendi
bağımlılığını getirmez: her programın `.venv`'inde zaten olan `requests`, `opencv-python` ve (yalnız
`detection.py` için) `ultralytics` kullanılır.

Kurallar:
- Görüntü bu bilgisayarda işlenir. `detection.py` hiçbir tespit servisine bağlanmaz; uzak tespit servisi eklenmez.
- Programa özgü kurallar (ihlal sayma, masa durumu, tahmin yöntemi) burada değil, programın kendisinde kalır.
