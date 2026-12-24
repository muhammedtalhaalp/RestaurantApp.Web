// PDD kaydı: geriye-donuk-2026-10-28-01 (docs/prompts, geriye dönük)
// Değiştiren kayıtlar: geriye-donuk-2026-10-31-02, 2026-12-09-02, 2026-12-21-01, 2026-12-21-02, 2026-12-23-01
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../core/session.dart';
import '../core/theme.dart';
import '../models/courier_models.dart';
import '../services/courier_service.dart';
import '../services/push_service.dart';
import '../widgets/channel_badge.dart';
import '../widgets/complete_delivery_sheet.dart';
import '../widgets/feedback.dart';
import '../widgets/order_card.dart';
import 'delivery_history_screen.dart';
import 'notifications/notification_bell.dart';
import 'profile_screen.dart';

/// Ana ekran: kuryeye atanmış teslimatlar. Web karşılığı: Views/Courier/Index.cshtml.
class DeliveriesScreen extends StatefulWidget {
  const DeliveriesScreen({super.key});

  @override
  State<DeliveriesScreen> createState() => _DeliveriesScreenState();
}

class _DeliveriesScreenState extends State<DeliveriesScreen> with WidgetsBindingObserver {
  // Değişiklikler bildirimle anında gelir; bildirim kaçarsa diye liste ayrıca belirli aralıklarla yenilenir
  static const _refreshInterval = Duration(seconds: 45);

  final _service = CourierService();
  final _session = AppSession.instance;

  CourierDashboard? _data;
  String? _error;
  bool _loading = true;
  int? _busyOrderId;
  Set<int> _knownOrderIds = {};
  Set<int> _newOrderIds = {};
  Timer? _timer;
  StreamSubscription<Object>? _pushSubscription;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    _timer = Timer.periodic(_refreshInterval, (_) => _load(silent: true));
    _pushSubscription = PushService.instance.messages.listen((_) => _load(silent: true));
    PushService.instance.registerDevice();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _pushSubscription?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Uygulamaya geri dönülünce (ör. haritadan) liste hemen güncellensin
    if (state == AppLifecycleState.resumed) _load(silent: true);
  }

  Future<void> _load({bool silent = false}) async {
    if (!silent) setState(() => _loading = true);
    try {
      final data = await _service.fetchDashboard();
      if (!mounted) return;

      final ids = data.active.map((o) => o.orderId).toSet();
      final firstLoad = _data == null;
      final added = firstLoad ? <int>{} : ids.difference(_knownOrderIds);
      if (added.isNotEmpty) _announceNewOrders(added);

      setState(() {
        _data = data;
        _error = null;
        _knownOrderIds = ids;
        _newOrderIds = {..._newOrderIds.intersection(ids), ...added};
      });
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted && !silent) setState(() => _loading = false);
    }
  }

  void _announceNewOrders(Set<int> orderIds) {
    HapticFeedback.heavyImpact();
    SystemSound.play(SystemSoundType.alert);
    final text = orderIds.length == 1
        ? 'Yeni teslimat atandı: #${orderIds.first}'
        : '${orderIds.length} yeni teslimat atandı';
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(text), backgroundColor: AppColors.brandBright, duration: const Duration(seconds: 5)),
    );
  }

  Future<void> _runAction(int orderId, Future<String> Function() action) async {
    setState(() => _busyOrderId = orderId);
    try {
      final message = await action();
      if (mounted) showMessage(context, message, success: true);
      await _load(silent: true);
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message);
      await _load(silent: true);
    } finally {
      if (mounted) setState(() => _busyOrderId = null);
    }
  }

  Future<void> _outForDelivery(CourierOrder order) {
    return _runAction(order.orderId, () => _service.markOutForDelivery(order.orderId));
  }

  Future<void> _complete(CourierOrder order) async {
    final result = await showCompleteDeliverySheet(context, order);
    if (result == null) return;
    await _runAction(order.orderId, () => _service.completeDelivery(order.orderId, result.paymentMethod));
  }

  Future<void> _openHistory() async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const DeliveryHistoryScreen()));
    if (mounted) _load(silent: true);
  }

  Future<void> _openProfile() async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ProfileScreen()));
    if (mounted) setState(() {}); // ad değişmiş olabilir
  }

  @override
  Widget build(BuildContext context) {
    return AppBackground(
      child: Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(
        titleSpacing: 16,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Teslimatlarım', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 19)),
            if (_session.fullName.isNotEmpty)
              Text(_session.fullName, style: TextStyle(fontSize: 13, color: AppColors.muted)),
          ],
        ),
        actions: [
          NotificationBell(onClosed: () => _load(silent: true)),
          ProfileButton(onPressed: _openProfile),
        ],
      ),
      body: _body(),
    ),
    );
  }

  Widget _body() {
    final data = _data;
    if (data == null) {
      if (_loading) return const Center(child: CircularProgressIndicator());
      return _ErrorView(message: _error ?? 'Teslimatlar yüklenemedi.', serverUrl: _session.api.baseUrl, onRetry: _load);
    }

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_error != null) ...[ConnectionWarning(message: _error!), const SizedBox(height: 12)],
          _SummaryRow(data: data),
          const SizedBox(height: 20),
          _SectionTitle(icon: Icons.route, title: 'Aktif Teslimatlar', count: data.active.length),
          const SizedBox(height: 10),
          if (data.active.isEmpty)
            const EmptyCard(
              icon: Icons.local_cafe_outlined,
              title: 'Şu an size atanmış teslimat yok.',
              subtitle: 'Yeni sipariş atanınca burada görünecek.',
            )
          else
            for (final order in data.active) ...[
              OrderCard(
                key: ValueKey(order.orderId),
                order: order,
                isNew: _newOrderIds.contains(order.orderId),
                isBusy: _busyOrderId == order.orderId,
                onOutForDelivery: () => _outForDelivery(order),
                onComplete: () => _complete(order),
              ),
              const SizedBox(height: 12),
            ],
          const SizedBox(height: 12),
          Row(children: [
            const Expanded(child: _SectionTitle(icon: Icons.history, title: 'Bugün Teslim Ettiklerim')),
            TextButton.icon(
              onPressed: _openHistory,
              icon: const Icon(Icons.calendar_month_outlined, size: 18),
              label: const Text('Geçmiş'),
            ),
          ]),
          const SizedBox(height: 10),
          _RecentList(orders: data.recent),
          const SizedBox(height: 24),
        ],
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({required this.data});

  final CourierDashboard data;

  @override
  Widget build(BuildContext context) {
    // Büyük yazı boyutunda etiket iki satıra iner; üç kutu yine aynı boyda kalır
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(child: _KpiTile(icon: Icons.inventory_2, color: AppColors.accent, label: 'Aktif', value: '${data.active.length}')),
          const SizedBox(width: 8),
          Expanded(
            child: _KpiTile(
                icon: Icons.check_circle, color: AppColors.ready, label: 'Bugün Teslim', value: '${data.deliveredTodayCount}'),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: _KpiTile(
                icon: Icons.account_balance_wallet, color: AppColors.cash, label: 'Elimdeki Nakit', value: formatMoney(data.cashOnHand)),
          ),
        ],
      ),
    );
  }
}

class _KpiTile extends StatelessWidget {
  const _KpiTile({required this.icon, required this.color, required this.label, required this.value});

  final IconData icon;
  final Color color;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10)),
              child: Icon(icon, color: color, size: 18),
            ),
            const SizedBox(height: 8),
            Text(label, style: const TextStyle(fontSize: 12, color: AppColors.muted), maxLines: 2, overflow: TextOverflow.ellipsis),
            const Spacer(),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(value, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.text)),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle({required this.icon, required this.title, this.count});

  final IconData icon;
  final String title;
  final int? count;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, color: AppColors.accent, size: 20),
        const SizedBox(width: 8),
        Flexible(
          child: Text(title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16, color: AppColors.text)),
        ),
        if (count != null && count! > 0) ...[
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
            decoration: BoxDecoration(color: AppColors.brandBright, borderRadius: BorderRadius.circular(999)),
            child: Text('$count', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
          ),
        ],
      ],
    );
  }
}

class _RecentList extends StatelessWidget {
  const _RecentList({required this.orders});

  final List<DeliveredOrder> orders;

  @override
  Widget build(BuildContext context) {
    if (orders.isEmpty) {
      return const Card(
        child: Padding(
          padding: EdgeInsets.all(18),
          child: Text('Bugün henüz teslimat yok.', textAlign: TextAlign.center, style: TextStyle(color: AppColors.muted)),
        ),
      );
    }

    return Card(
      child: Column(
        children: [
          for (var i = 0; i < orders.length; i++) ...[
            if (i > 0) const Divider(height: 1, color: AppColors.border),
            _recentTile(orders[i]),
          ],
        ],
      ),
    );
  }

  Widget _recentTile(DeliveredOrder order) {
    final channel = ChannelInfo.of(order.channel);
    return ListTile(
      leading: CircleAvatar(
        backgroundColor: channel.color.withValues(alpha: 0.12),
        child: Icon(channel.icon, color: channel.color, size: 20),
      ),
      title: Text('#${order.orderId} · ${order.customerName ?? 'Müşteri'}',
          style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
      subtitle: Text('${order.completedTime} · ${order.paymentType ?? channel.label}', style: const TextStyle(fontSize: 12)),
      trailing: Text(formatMoney(order.orderValue), style: const TextStyle(fontWeight: FontWeight.w700)),
    );
  }
}

class _ErrorView extends StatelessWidget {
  const _ErrorView({required this.message, required this.serverUrl, required this.onRetry});

  final String message;
  final String serverUrl;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.cloud_off, size: 56, color: AppColors.subtle),
            const SizedBox(height: 14),
            Text(message, textAlign: TextAlign.center, style: const TextStyle(fontSize: 15)),
            const SizedBox(height: 6),
            Text('Sunucu: $serverUrl', style: const TextStyle(fontSize: 12, color: AppColors.muted)),
            const SizedBox(height: 18),
            SizedBox(
              width: 180,
              child: FilledButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh), label: const Text('Tekrar Dene')),
            ),
          ],
        ),
      ),
    );
  }
}
