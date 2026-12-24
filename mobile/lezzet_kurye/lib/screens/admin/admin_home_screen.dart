// PDD kaydı: 2026-12-15-01 (docs/prompts)
// Değiştiren kayıtlar: 2026-12-16-01, 2026-12-17-01, 2026-12-17-02, 2026-12-17-03, 2026-12-19-01, 2026-12-20-01
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../models/report_models.dart';
import '../../services/report_service.dart';
import '../../widgets/feedback.dart';
import '../../widgets/report_widgets.dart';
import '../profile_screen.dart';
import 'day_end_screen.dart';
import 'forecast_screen.dart';
import 'kitchen_performance_screen.dart';
import 'kitchen_report_screen.dart';
import 'revenue_screen.dart';
import 'staff/staff_list_screen.dart';

/// Admin'in ana ekranı: karşılama, bugünün özeti, rapor kartları ve personel
/// (docs/modules/admin-raporlar.md). Admin'e giden bildirim olmadığı için telefon bildirime kaydedilmez.
class AdminHomeScreen extends StatefulWidget {
  const AdminHomeScreen({super.key});

  @override
  State<AdminHomeScreen> createState() => _AdminHomeScreenState();
}

class _AdminHomeScreenState extends State<AdminHomeScreen> {
  final _session = AppSession.instance;
  final _reports = ReportService();

  UserProfile? _profile;
  FinancialSummary? _today;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final profile = await _session.fetchProfile();
      final today = await _reports.fetchFinancial(ReportPeriod.today);
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _today = today;
        _error = null;
      });
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  void _retry() {
    setState(() => _error = null);
    _load();
  }

  Future<void> _open(Widget screen) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
    if (mounted) _load();
  }

  @override
  Widget build(BuildContext context) {
    return AppBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          titleSpacing: 16,
          title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Merhaba ${_session.fullName}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 19)),
            if (_profile?.companyName?.isNotEmpty == true)
              Text(_profile!.companyName!, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
          ]),
          actions: [ProfileButton(onPressed: () => _open(const ProfileScreen()))],
        ),
        body: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            children: _content(),
          ),
        ),
      ),
    );
  }

  List<Widget> _content() {
    final today = _today;
    if (today == null) {
      return [
        if (_error == null)
          const Padding(padding: EdgeInsets.only(top: 120), child: Center(child: CircularProgressIndicator()))
        else
          EmptyCard(
            icon: Icons.cloud_off,
            title: _error!,
            action: OutlinedButton(onPressed: _retry, child: const Text('Tekrar Dene')),
          ),
      ];
    }

    const gap = SizedBox(height: 12);
    return [
      if (_error != null) ...[ConnectionWarning(message: _error!), gap],
      StatTile(label: 'Bugünkü ciro', value: formatMoney(today.revenue.current), compared: today.revenue, large: true),
      gap,
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          child: StatTile(label: 'Sipariş', value: '${today.orderCount.current.toInt()}', compared: today.orderCount),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: StatTile(
            label: 'Ortalama adisyon',
            value: formatMoney(today.averageTicket.current),
            compared: today.averageTicket,
          ),
        ),
      ]),
      const SizedBox(height: 8),
      const Text('Karşılaştırma, dünün bu saatine kadar olan satışla yapılır.',
          style: TextStyle(color: AppColors.muted, fontSize: 12)),
      const SizedBox(height: 20),
      const Text('Raporlar', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
      const SizedBox(height: 10),
      _menuCard(Icons.bar_chart, 'Ciro', 'Ödeme türleri, grafik, satış kanalları', const RevenueScreen()),
      const SizedBox(height: 10),
      _menuCard(Icons.point_of_sale, 'Gün Sonu', 'Günün satışı, kasa, iade ve iptaller', const DayEndScreen()),
      const SizedBox(height: 10),
      _menuCard(Icons.trending_up, 'Satış Tahmini', 'Beklenen satış ve malzeme ihtiyacı', const ForecastScreen()),
      const SizedBox(height: 10),
      _menuCard(Icons.timer_outlined, 'Mutfak Performansı', 'Hazırlık süreleri ve gecikenler',
          const KitchenPerformanceScreen()),
      const SizedBox(height: 10),
      _menuCard(Icons.soup_kitchen_outlined, 'Mutfak Raporu', 'Günün siparişleri ve içerikleri',
          const KitchenReportScreen()),
      const SizedBox(height: 20),
      const Text('Yönetim', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
      const SizedBox(height: 10),
      _menuCard(Icons.group_outlined, 'Personel', 'Ekleme, düzenleme, işten çıkarma', const StaffListScreen()),
    ];
  }

  Widget _menuCard(IconData icon, String title, String subtitle, Widget screen) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        leading: IconTile(icon),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text(subtitle, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => _open(screen),
      ),
    );
  }
}
