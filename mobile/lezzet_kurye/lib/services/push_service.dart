import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../core/api_client.dart';
import '../core/session.dart';
import 'notification_service.dart';

/// Firebase bildirimleri.
///
/// - Sunucu (Helpers/PushNotifier) iki Android kanalına gönderir:
///   "deliveries" (kurye: atandı, hazır, sizden alındı, iptal) ve "tables" (garson: masa siparişi hazır).
/// - Uygulama kapalı / arka plandayken bildirimi Android kendisi gösterir. Uygulama açıkken Android göstermez;
///   o durumda bildirim burada yerel olarak gösterilir ve [messages] akışıyla ekrana haber verilir.
/// - Telefonun bildirim kimliği girişte sunucuya kaydedilir, çıkışta silinir.
///
/// Kimlik, FCM'in yeni yöntemiyle alınan Firebase Installation ID'dir (FID): `register()` çağrılır, FID
/// [FirebaseMessaging.onRegistered] ile gelir. Klasik `getToken()` yeni Firebase projelerinde
/// "FCM Registration failed" hatası veriyor. Sunucu (PushNotifier) da mesajı `fid` alanıyla hedefler.
class PushService {
  PushService._();
  static final PushService instance = PushService._();

  static const _channels = [
    AndroidNotificationChannel(
      'deliveries',
      'Teslimatlar',
      description: 'Yeni atanan, hazır olan ve iptal edilen teslimatlar',
      importance: Importance.high,
    ),
    AndroidNotificationChannel(
      'tables',
      'Masa siparişleri',
      description: 'Mutfakta hazırlanıp servise hazır olan masa siparişleri',
      importance: Importance.high,
    ),
  ];

  final _local = FlutterLocalNotificationsPlugin();
  final _events = StreamController<RemoteMessage>.broadcast();
  bool _ready = false;

  /// Bu telefonun son bilinen FID'si (çıkışta sunucudan silmek için).
  String? _fid;

  /// Uygulamayı açan bildirimin numarası; oturum hazır olunca okundu yapılır.
  int? _pendingReadId;

  static const _enabledKey = 'push_enabled';
  final _storage = const FlutterSecureStorage();

  /// Ayarlar → "Telefona bildirim gelsin". Kapalıyken telefon sunucuya kaydolmaz; bildirimler sunucuda yine
  /// saklanır ve Bildirimler ekranında görünür. Seçim bu telefonda saklanır (giriş yapan herkes için geçerli).
  bool enabled = true;

  /// Bildirim altyapısı çalışıyor mu (Firebase başlatılamadıysa ayar gösterilmez).
  bool get isAvailable => _ready;

  /// Uygulama açıkken gelen ya da dokunularak açılan bildirimler (liste yenilensin diye).
  Stream<RemoteMessage> get messages => _events.stream;

  /// Bildirimler başlatılamazsa (ör. Firebase ayarı yok) uygulama bildirimsiz çalışmaya devam eder.
  Future<void> init() async {
    try {
      enabled = await _storage.read(key: _enabledKey) != 'false';
      await Firebase.initializeApp();
      await _local.initialize(
        settings: const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')),
      );
      final android = _local.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      for (final channel in _channels) {
        await android?.createNotificationChannel(channel);
      }

      FirebaseMessaging.onMessage.listen(_showWhileOpen);
      FirebaseMessaging.onMessageOpenedApp.listen((message) {
        _markOpened(message);
        _events.add(message);
      });
      // Uygulama kapalıyken bildirime dokunularak açıldıysa o bildirim de okundu sayılır (giriş yüklenince)
      final initial = await FirebaseMessaging.instance.getInitialMessage();
      if (initial != null) _pendingReadId = _notificationId(initial);

      // FID her kayıtta / yenilendiğinde gelir; giriş yapılmışsa sunucuya iletilir
      FirebaseMessaging.instance.onRegistered.listen((fid) {
        _fid = fid;
        if (enabled) _sendFid(fid);
      });
      _ready = true;
    } catch (e) {
      debugPrint('Bildirimler başlatılamadı: $e');
    }
  }

  /// Bildirim izni ister (Android 13+) ve telefonu giriş yapan kullanıcı adına sunucuya kaydeder.
  Future<void> registerDevice() async {
    if (!_ready || !enabled) return;
    final pending = _pendingReadId;
    if (pending != null) {
      _pendingReadId = null;
      _markRead(pending);
    }
    try {
      final settings = await FirebaseMessaging.instance.requestPermission();
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;

      // Kayıt tamamlanınca FID onRegistered ile gelir (init içinde dinleniyor)
      await FirebaseMessaging.instance.register();
      if (_fid != null) await _sendFid(_fid!);
    } catch (e) {
      debugPrint('Bildirim kaydı yapılamadı: $e');
    }
  }

  /// Çıkışta çağrılır: sunucudaki kayıt silinir ve telefon FCM'den çıkarılır, böylece bu telefona
  /// sunucuya ulaşılamasa bile artık bildirim gitmez.
  Future<void> unregisterDevice() async {
    if (!_ready) return;
    try {
      if (_fid != null && AppSession.instance.isLoggedIn) {
        await AppSession.instance.api.post('/Device/UnregisterToken', {'token': _fid!});
      }
    } catch (e) {
      debugPrint('Bildirim kaydı silinemedi: $e');
    }
    await _forgetFid();
  }

  /// Ayarlar'dan bildirimleri açar / kapatır. Kapatırken sunucudaki kayıt silinir (oturum açık kalır, sistem
  /// kayıtlarına çıkış yazılmaz); sunucuya ulaşılamazsa ayar değişmez ve hata fırlatılır.
  Future<void> setEnabled(bool value) async {
    if (value == enabled) return;
    if (!value && _ready && AppSession.instance.isLoggedIn) {
      final fid = _fid;
      if (fid != null) {
        await AppSession.instance.api.post('/Device/UnregisterToken', {'token': fid, 'logout': 'false'});
      }
      await _forgetFid();
    }
    enabled = value;
    await _storage.write(key: _enabledKey, value: value ? 'true' : 'false');
    if (value) await registerDevice();
  }

  Future<void> _forgetFid() async {
    try {
      _fid = null;
      await FirebaseMessaging.instance.unregister();
    } catch (e) {
      debugPrint('Bildirim kimliği silinemedi: $e');
    }
  }

  Future<void> _sendFid(String fid) async {
    if (!AppSession.instance.isLoggedIn) return;
    try {
      await AppSession.instance.api.post('/Device/RegisterToken', {
        'token': fid,
        'platform': 'android',
        'appName': ApiClient.clientAppName,
      });
    } on ApiException catch (e) {
      debugPrint('Bildirim kimliği kaydedilemedi: ${e.message}');
    }
  }

  /// Sunucu (PushNotifier) her bildirime Notifications tablosundaki numarasını ekler.
  int? _notificationId(RemoteMessage message) => int.tryParse(message.data['notificationId']?.toString() ?? '');

  void _markOpened(RemoteMessage message) {
    final id = _notificationId(message);
    if (id == null) return;
    if (AppSession.instance.isLoggedIn) {
      _markRead(id);
    } else {
      _pendingReadId = id;
    }
  }

  Future<void> _markRead(int id) async {
    try {
      await NotificationService().markRead(id);
    } on ApiException catch (e) {
      debugPrint('Bildirim okundu yapılamadı: ${e.message}');
    }
  }

  void _showWhileOpen(RemoteMessage message) {
    final notification = message.notification;
    if (notification != null) {
      final channel = _channels.firstWhere(
        (c) => c.id == notification.android?.channelId,
        orElse: () => _channels.first,
      );
      _local.show(
        id: DateTime.now().millisecondsSinceEpoch.remainder(1 << 30),
        title: notification.title,
        body: notification.body,
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(
            channel.id,
            channel.name,
            channelDescription: channel.description,
            importance: Importance.high,
            priority: Priority.high,
            icon: '@mipmap/ic_launcher',
          ),
        ),
      );
    }
    _events.add(message);
  }
}
