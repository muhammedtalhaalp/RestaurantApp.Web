// PDD kaydı: 2026-12-21-01 (docs/prompts)
import 'dart:async';

import '../core/session.dart';
import '../models/notification_models.dart';

/// Bildirim geçmişi. Metinler ve kayıt sunucudadır (Helpers/PushNotifier); burada yalnız okunur ve işaretlenir.
class NotificationService {
  final _api = AppSession.instance.api;

  /// Okunmamış sayısı değişince ana ekrandaki zil güncellensin diye (okundu yapma, silme).
  static final changes = StreamController<void>.broadcast();

  Future<NotificationList> fetch() async {
    final res = await _api.get('/Notification/GetMine');
    return NotificationList.fromJson(res['data'] as Map<String, dynamic>);
  }

  Future<int> unreadCount() async {
    final res = await _api.get('/Notification/GetUnreadCount');
    return ((res['data'] as Map<String, dynamic>)['unreadCount'] as num).toInt();
  }

  Future<void> markRead(int id) async {
    await _api.post('/Notification/MarkRead', {'id': '$id'});
    changes.add(null);
  }

  Future<void> markAllRead() async {
    await _api.post('/Notification/MarkAllRead');
    changes.add(null);
  }

  Future<void> delete(int id) async {
    await _api.post('/Notification/Delete', {'id': '$id'});
    changes.add(null);
  }
}
