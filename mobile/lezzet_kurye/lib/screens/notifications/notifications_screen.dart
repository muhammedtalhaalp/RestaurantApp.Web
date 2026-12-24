// PDD kaydı: 2026-12-21-01 (docs/prompts)
import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../models/notification_models.dart';
import '../../models/waiter_models.dart';
import '../../services/notification_service.dart';
import '../../services/push_service.dart';
import '../../widgets/feedback.dart';
import '../../widgets/report_widgets.dart';
import '../waiter/table_detail_screen.dart';

/// Bildirimler (NTF-03/04): sunucunun gönderdiği bildirimlerin geçmişi. Garson ve kurye kullanır.
/// Dokununca okundu olur ve ilgili ekran açılır: garsonda masa, kuryede Teslimatlarım (ekran `true` ile kapanır).
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  final _service = NotificationService();

  NotificationList? _data;
  String? _error;
  bool _loading = true;
  bool _markingAll = false;
  StreamSubscription<Object>? _pushSubscription;

  @override
  void initState() {
    super.initState();
    _load();
    // Ekran açıkken gelen bildirim listeye hemen düşsün
    _pushSubscription = PushService.instance.messages.listen((_) => _load(silent: true));
  }

  @override
  void dispose() {
    _pushSubscription?.cancel();
    super.dispose();
  }

  Future<void> _load({bool silent = false}) async {
    if (!silent && _data == null) setState(() => _loading = true);
    try {
      final data = await _service.fetch();
      if (!mounted) return;
      setState(() {
        _data = data;
        _error = null;
      });
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _markAllRead() async {
    final data = _data;
    if (data == null || data.unreadCount == 0) return;
    setState(() => _markingAll = true);
    try {
      await _service.markAllRead();
      if (!mounted) return;
      setState(() {
        for (final n in data.items) {
          n.isRead = true;
        }
        data.unreadCount = 0;
      });
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message);
    } finally {
      if (mounted) setState(() => _markingAll = false);
    }
  }

  Future<void> _open(AppNotification n) async {
    if (!n.isRead) {
      setState(() {
        n.isRead = true;
        _data!.unreadCount = (_data!.unreadCount - 1).clamp(0, 1 << 30);
      });
      // Okundu bilgisi gitmezse liste bir sonraki yenilemede düzelir; ekranı açmayı bekletmez
      _service.markRead(n.id).catchError((_) {});
    }

    final waiter = AppSession.instance.isWaiter;
    if (!n.orderOpen) {
      _info(waiter ? 'Bu siparişin masası kapanmış.' : _closedCourierText(n));
      return;
    }

    if (waiter) {
      if (n.tableId == null) return;
      final table = TableInfo(
        tableId: n.tableId!,
        name: n.tableName ?? 'Masa',
        section: n.tableSection ?? '',
        isOccupied: true,
        remainingAmount: 0,
        isPriority: false,
      );
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => TableDetailScreen(table: table)));
      if (mounted) _load(silent: true);
    } else {
      // Kuryenin ilgili ekranı ana ekrandır: Teslimatlarım
      Navigator.of(context).pop(true);
    }
  }

  String _closedCourierText(AppNotification n) {
    if (n.type == 'cancelled') return 'Bu teslimat iptal edildi.';
    if (n.type == 'unassigned') return 'Bu teslimat artık size atanmış değil.';
    return 'Bu teslimat artık listenizde değil.';
  }

  void _info(String text) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text), backgroundColor: AppColors.surfaceHigh));
  }

  void _remove(AppNotification n) {
    final data = _data!;
    final index = data.items.indexOf(n);
    setState(() {
      data.items.remove(n);
      if (!n.isRead) data.unreadCount = (data.unreadCount - 1).clamp(0, 1 << 30);
    });

    // Silme şerit kapanınca sunucuya gider; "Geri al"a basılırsa hiç gitmez
    final messenger = ScaffoldMessenger.of(context)..hideCurrentSnackBar();
    messenger
        .showSnackBar(SnackBar(
          content: const Text('Bildirim silindi.'),
          backgroundColor: AppColors.surfaceHigh,
          duration: const Duration(seconds: 4),
          persist: false, // düğmeli şerit kendiliğinden kapansın, silme o zaman gitsin
          action: SnackBarAction(label: 'Geri al', textColor: AppColors.accent, onPressed: () {}),
        ))
        .closed
        .then((reason) async {
      if (reason == SnackBarClosedReason.action) {
        if (!mounted) return;
        setState(() {
          data.items.insert(index.clamp(0, data.items.length), n);
          if (!n.isRead) data.unreadCount++;
        });
        return;
      }
      try {
        await _service.delete(n.id);
      } on ApiException catch (e) {
        if (mounted) {
          showMessage(context, e.message);
          _load(silent: true);
        }
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return AppBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          title: const Text('Bildirimler', style: TextStyle(fontWeight: FontWeight.w700)),
        ),
        body: SafeArea(top: false, child: _body()),
      ),
    );
  }

  Widget _body() {
    final data = _data;
    if (data == null) {
      if (_loading) return const Center(child: CircularProgressIndicator());
      return ListView(padding: const EdgeInsets.all(16), children: [
        EmptyCard(
          icon: Icons.wifi_off,
          title: _error ?? 'Bildirimler yüklenemedi.',
          action: OutlinedButton.icon(onPressed: _load, icon: const Icon(Icons.refresh), label: const Text('Tekrar Dene')),
        ),
      ]);
    }

    final waiter = AppSession.instance.isWaiter;
    final children = <Widget>[
      if (_error != null) ...[ConnectionWarning(message: _error!), const SizedBox(height: 12)],
      // Başlığın yanında yer kalmıyor (dar ekran, büyük yazı); listenin üstünde durur
      if (data.unreadCount > 0)
        Align(
          alignment: Alignment.centerRight,
          child: TextButton.icon(
            onPressed: _markingAll ? null : _markAllRead,
            icon: _markingAll
                ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.done_all, size: 18),
            label: Text('Tümünü okundu yap (${data.unreadCount})'),
          ),
        ),
    ];

    if (data.items.isEmpty) {
      children.add(EmptyCard(
        icon: Icons.notifications_none,
        title: 'Henüz bildiriminiz yok.',
        subtitle: waiter
            ? 'Mutfak bir masanın siparişini hazır yapınca burada görünür.'
            : 'Size teslimat atanınca, sipariş hazır olunca ya da iptal edilince burada görünür.',
      ));
    } else {
      DateTime? day;
      for (final n in data.items) {
        final d = DateTime(n.createdDate.year, n.createdDate.month, n.createdDate.day);
        if (day == null || d != day) {
          day = d;
          children.add(_DayTitle(text: _dayLabel(d, data.today)));
        }
        children.add(Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Dismissible(
            key: ValueKey(n.id),
            direction: DismissDirection.endToStart,
            background: const _DeleteBackground(),
            onDismissed: (_) => _remove(n),
            child: _NotificationCard(notification: n, onTap: () => _open(n)),
          ),
        ));
      }
      children.add(Padding(
        padding: const EdgeInsets.only(top: 6),
        child: Text('Bildirimler ${data.keepDays} gün saklanır. Silmek için sola kaydırın.',
            textAlign: TextAlign.center, style: const TextStyle(color: AppColors.subtle, fontSize: 12)),
      ));
    }

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: children),
    );
  }

  String _dayLabel(DateTime day, DateTime today) {
    final diff = DateTime(today.year, today.month, today.day).difference(day).inDays;
    if (diff == 0) return 'Bugün';
    if (diff == 1) return 'Dün';
    return '${formatDate(day)} · ${formatWeekday(day)}';
  }
}

class _DayTitle extends StatelessWidget {
  const _DayTitle({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 12, 4, 8),
      child: Text(text, style: const TextStyle(color: AppColors.muted, fontWeight: FontWeight.w700, fontSize: 13)),
    );
  }
}

class _DeleteBackground extends StatelessWidget {
  const _DeleteBackground();

  @override
  Widget build(BuildContext context) {
    return Container(
      alignment: Alignment.centerRight,
      padding: const EdgeInsets.symmetric(horizontal: 20),
      decoration: BoxDecoration(color: AppColors.tint(AppColors.danger, 0.25), borderRadius: BorderRadius.circular(20)),
      child: const Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(Icons.delete_outline, color: AppColors.danger),
        SizedBox(width: 6),
        Text('Sil', style: TextStyle(color: AppColors.danger, fontWeight: FontWeight.w700)),
      ]),
    );
  }
}

class _NotificationCard extends StatelessWidget {
  const _NotificationCard({required this.notification, required this.onTap});

  final AppNotification notification;
  final VoidCallback onTap;

  (IconData, Color) get _look => switch (notification.type) {
        'assigned' => (Icons.delivery_dining, AppColors.accent),
        'ready' || 'itemsReady' => (Icons.notifications_active, AppColors.ready),
        'notReady' => (Icons.soup_kitchen, AppColors.kitchen),
        'cancelled' => (Icons.cancel_outlined, AppColors.danger),
        'unassigned' => (Icons.remove_circle_outline, AppColors.muted),
        _ => (Icons.notifications_none, AppColors.accent),
      };

  @override
  Widget build(BuildContext context) {
    final n = notification;
    final (icon, color) = _look;
    String two(int v) => v.toString().padLeft(2, '0');
    final time = '${two(n.createdDate.hour)}:${two(n.createdDate.minute)}';

    return Card(
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: BorderSide(color: n.isRead ? AppColors.border : AppColors.tint(AppColors.accent, 0.45)),
      ),
      color: n.isRead ? null : AppColors.surfaceHigh,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            IconTile(icon, color: color, size: 40),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(
                    child: Text(n.title,
                        style: TextStyle(
                          fontWeight: n.isRead ? FontWeight.w600 : FontWeight.w700,
                          color: n.isRead ? AppColors.muted : AppColors.text,
                        )),
                  ),
                  const SizedBox(width: 8),
                  Text(time, style: const TextStyle(color: AppColors.subtle, fontSize: 12)),
                ]),
                if (n.body.isNotEmpty) ...[
                  const SizedBox(height: 3),
                  Text(n.body,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: n.isRead ? AppColors.subtle : AppColors.muted, fontSize: 13)),
                ],
              ]),
            ),
            if (!n.isRead) ...[
              const SizedBox(width: 8),
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Semantics(
                  label: 'Okunmadı',
                  child: Container(
                    width: 9,
                    height: 9,
                    decoration: const BoxDecoration(color: AppColors.accent, shape: BoxShape.circle),
                  ),
                ),
              ),
            ],
          ]),
        ),
      ),
    );
  }
}
