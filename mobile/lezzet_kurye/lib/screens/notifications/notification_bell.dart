// PDD kaydı: 2026-12-21-01 (docs/prompts)
import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/theme.dart';
import '../../services/notification_service.dart';
import '../../services/push_service.dart';
import 'notifications_screen.dart';

/// Garson ve kurye ana ekranının üstündeki zil: okunmamış bildirim sayısı rozet olarak görünür.
/// Yeni bildirim gelince, okundu yapılınca ve uygulamaya geri dönülünce sayı kendiliğinden yenilenir.
/// [onClosed] Bildirimler ekranı kapanınca çağrılır (ana ekran listesini yenilesin diye).
class NotificationBell extends StatefulWidget {
  const NotificationBell({super.key, this.onClosed});

  final VoidCallback? onClosed;

  @override
  State<NotificationBell> createState() => _NotificationBellState();
}

class _NotificationBellState extends State<NotificationBell> with WidgetsBindingObserver {
  final _service = NotificationService();
  final _subscriptions = <StreamSubscription<Object?>>[];
  int _unread = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _refresh();
    _subscriptions
      ..add(PushService.instance.messages.listen((_) => _refresh()))
      ..add(NotificationService.changes.stream.listen((_) => _refresh()));
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    for (final s in _subscriptions) {
      s.cancel();
    }
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refresh();
  }

  Future<void> _refresh() async {
    try {
      final count = await _service.unreadCount();
      if (mounted && count != _unread) setState(() => _unread = count);
    } on ApiException {
      // Rozet bir sonraki yenilemede düzelir; oturum düşmesini ana ekran zaten yakalar
    }
  }

  Future<void> _open() async {
    await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => const NotificationsScreen()));
    _refresh();
    widget.onClosed?.call();
  }

  @override
  Widget build(BuildContext context) {
    final label = _unread > 99 ? '99+' : '$_unread';
    return IconButton(
      tooltip: _unread > 0 ? 'Bildirimler, $_unread okunmamış' : 'Bildirimler',
      onPressed: _open,
      icon: Badge(
        isLabelVisible: _unread > 0,
        label: Text(label),
        backgroundColor: AppColors.danger,
        child: Icon(_unread > 0 ? Icons.notifications : Icons.notifications_none),
      ),
    );
  }
}
