"""LezzetPOS araçlarının ortak modülü (tools/ altındaki Python programları kullanır).

    server     LezzetPOS sunucusuna giriş ve istek (hijyen kamerası, masa kamerası, satış tahmini)
    config     config.json okuma / yazma
    camera     görüntü kaynağı (kamera, IP/RTSP akışı, video dosyası), kare küçültme, JPEG
    detection  yerel YOLO modeli (Ultralytics) ile tespit ve iz takibi
    drawing    OpenCV ekran yazıları (Türkçe karakterleri sadeleştirerek)

Bir araç bu paketi şöyle kullanır (paket tools/ klasöründedir):

    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from lezzet_common.server import LezzetPosClient

Modüller birbirini gerektirmez: server yalnız requests, camera ve drawing yalnız OpenCV ister;
detection Ultralytics'i ancak model açılırken yükler.
"""
