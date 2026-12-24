// PDD kaydı: geriye-donuk-2026-10-31-01 (docs/prompts, geriye dönük)
// Değiştiren kayıtlar: geriye-donuk-2026-10-31-02, 2026-12-09-02, 2026-12-17-02, 2026-12-21-01, 2026-12-23-01
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api_client.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../models/waiter_models.dart';
import '../../services/push_service.dart';
import '../../services/waiter_service.dart';
import '../notifications/notification_bell.dart';
import '../profile_screen.dart';
import 'ready_orders_tab.dart';
import 'table_detail_screen.dart';
import 'tables_tab.dart';
import '../../widgets/feedback.dart';

/// Garsonun ana ekranı: Masalar ve Hazır Siparişler sekmeleri. Web karşılığı: POS masa seçimi ve "Sipariş Takip".
class WaiterHomeScreen extends StatefulWidget {
  const WaiterHomeScreen({super.key});

  @override
  State<WaiterHomeScreen> createState() => _WaiterHomeScreenState();
}

class _WaiterHomeScreenState extends State<WaiterHomeScreen> with WidgetsBindingObserver {
  // Değişiklikler (mutfak "hazır") bildirimle anında gelir; masalar başka garsonlar yüzünden de değiştiği için
  // liste ayrıca belirli aralıklarla yenilenir
  static const _refreshInterval = Duration(seconds: 30);

  final _service = WaiterService();
  final _session = AppSession.instance;

  int _tab = 0;
  List<TableInfo>? _tables;
  List<PendingOrder>? _pending;
  String? _error;
  Timer? _timer;
  StreamSubscription<Object>? _pushSubscription;
  StreamSubscription<Map<String, dynamic>>? _openedSubscription;

  int get _readyCount => _pending?.where((o) => o.hasReadyItems).length ?? 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    _timer = Timer.periodic(_refreshInterval, (_) => _load());
    _pushSubscription = PushService.instance.messages.listen((_) {
      HapticFeedback.heavyImpact();
      _load();
    });
    // Bildirim çubuğundaki "Masa-1: sipariş hazır"a dokununca o masa açılır
    _openedSubscription = PushService.instance.opened.listen(_openFromNotification);
    final launch = PushService.instance.takeLaunchData();
    if (launch != null) _openFromNotification(launch);
    PushService.instance.registerDevice();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _pushSubscription?.cancel();
    _openedSubscription?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _load();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([_service.fetchTables(), _service.fetchPendingOrders()]);
      if (!mounted) return;
      setState(() {
        _tables = results[0] as List<TableInfo>;
        _pending = results[1] as List<PendingOrder>;
        _error = null;
      });
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _openTable(TableInfo table) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => TableDetailScreen(table: table)));
    _load();
  }

  /// Bildirimler ekranındaki dokunmayla aynı: masa hâlâ doluysa masa ekranı, kapanmışsa kısa mesaj.
  Future<void> _openFromNotification(Map<String, dynamic> data) async {
    final tableId = int.tryParse(data['tableId']?.toString() ?? '');
    if (tableId == null) return;
    await _load();
    if (!mounted) return;
    TableInfo? table;
    for (final t in _tables ?? const <TableInfo>[]) {
      if (t.tableId == tableId) table = t;
    }
    if (table == null || !table.isOccupied) {
      showMessage(context, 'Bu siparişin masası kapanmış.');
      return;
    }
    await _openTable(table);
  }

  Future<void> _openProfile() async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ProfileScreen()));
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    // Sekme ayrı sayfa değildir: "Hazır Siparişler"deyken geri tuşu önce Masalar'a döner; Masalar'da çıkış onayı (ExitGuard)
    return ExitGuard(
      onBack: () {
        if (_tab == 0) return false;
        setState(() => _tab = 0);
        return true;
      },
      child: AppBackground(
        avoidSystemBar: false,
        child: Scaffold(
          backgroundColor: Colors.transparent,
          appBar: AppBar(
            titleSpacing: 16,
            title: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _tab == 0 ? 'Masalar' : 'Hazır Siparişler',
                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 19),
                ),
                if (_session.fullName.isNotEmpty)
                  Text(_session.fullName, style: TextStyle(fontSize: 13, color: AppColors.muted)),
              ],
            ),
            actions: [
              NotificationBell(onClosed: _load),
              ProfileButton(onPressed: _openProfile),
            ],
          ),
          body: IndexedStack(
            index: _tab,
            children: [
              TablesTab(tables: _tables, error: _error, onRefresh: _load, onOpenTable: _openTable),
              ReadyOrdersTab(orders: _pending, error: _error, onRefresh: _load),
            ],
          ),
          bottomNavigationBar: NavigationBar(
            selectedIndex: _tab,
            onDestinationSelected: (i) => setState(() => _tab = i),
            destinations: [
              const NavigationDestination(
                icon: Icon(Icons.table_restaurant_outlined),
                selectedIcon: Icon(Icons.table_restaurant, color: AppColors.accent),
                label: 'Masalar',
              ),
              NavigationDestination(
                icon: Badge(
                  isLabelVisible: _readyCount > 0,
                  label: Text('$_readyCount'),
                  backgroundColor: AppColors.ready,
                  child: const Icon(Icons.room_service_outlined),
                ),
                selectedIcon: Badge(
                  isLabelVisible: _readyCount > 0,
                  label: Text('$_readyCount'),
                  backgroundColor: AppColors.ready,
                  child: const Icon(Icons.room_service, color: AppColors.accent),
                ),
                label: 'Hazır Siparişler',
              ),
            ],
          ),
        ),
      ),
    );
  }
}
