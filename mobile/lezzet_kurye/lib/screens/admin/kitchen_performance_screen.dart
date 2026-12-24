// PDD kaydı: 2026-12-19-01 (docs/prompts)
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../models/report_models.dart';
import '../../services/report_service.dart';
import '../../widgets/feedback.dart';
import '../../widgets/report_widgets.dart';

/// Mutfak performansı: ortalama hazırlık süresi, geciken siparişler, saatlere göre süre ve en çok çıkan yemekler.
/// Web karşılığı: "Mutfak Performansı". Salt okunurdur; aşağı çekince ya da dönem değişince yenilenir.
class KitchenPerformanceScreen extends StatefulWidget {
  const KitchenPerformanceScreen({super.key});

  @override
  State<KitchenPerformanceScreen> createState() => _KitchenPerformanceScreenState();
}

class _KitchenPerformanceScreenState extends State<KitchenPerformanceScreen> {
  final _service = ReportService();

  ReportPeriod _period = ReportPeriod.today;
  KitchenPerformance? _report;
  String? _error;

  /// Son isteğin numarası: dönem hızlı değişince geç gelen eski cevap yok sayılır.
  int _request = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final request = ++_request;
    try {
      final report = await _service.fetchKitchenPerformance(_period);
      if (!mounted || request != _request) return;
      setState(() {
        _report = report;
        _error = null;
      });
    } on UnauthorizedException catch (e) {
      if (mounted && request == _request) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted && request == _request) setState(() => _error = e.message);
    }
  }

  void _select(ReportPeriod period) {
    if (period == _period) return;
    setState(() {
      _period = period;
      _report = null; // önceki dönemin sayıları yeni seçimin altında görünmesin
      _error = null;
    });
    _load();
  }

  void _retry() {
    setState(() => _error = null);
    _load();
  }

  @override
  Widget build(BuildContext context) {
    return AppBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          title: const Text('Mutfak Performansı', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 19)),
        ),
        body: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            children: [
              PeriodChips(selected: _period, onSelect: _select),
              const SizedBox(height: 12),
              ..._content(),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _content() {
    final report = _report;
    if (report == null) {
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
      if (report.orderCount == 0)
        const EmptyCard(
          icon: Icons.timer_off_outlined,
          title: 'Bu dönemde hazırlanan sipariş yok.',
          subtitle: 'Mutfak siparişleri hazır yaptıkça süreler burada görünecek.',
        )
      else ...[
        StatTile(
          label: 'Ortalama hazırlık süresi',
          value: '${formatDecimal(report.averageMinutes)} dk',
          note: 'Sipariş girildiğinden mutfakta hazır olana kadar',
          large: true,
        ),
        gap,
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: StatTile(
              label: 'Hazırlanan sipariş',
              value: '${report.orderCount}',
              note: '${report.portions} porsiyon yemek',
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: StatTile(
              label: '15 dakikada çıkan',
              value: '%${formatDecimal(report.onTimeRate)}',
              note: report.delayedOrders == 0 ? 'Geciken sipariş yok' : '${report.delayedOrders} sipariş gecikti',
            ),
          ),
        ]),
        gap,
        ReportSection(
          icon: Icons.bar_chart,
          title: 'Saatlere göre hazırlık süresi',
          subtitle: 'Siparişin girildiği saate göre ortalama',
          child: ReportBarChart(
            key: ValueKey(_period),
            points: report.hourly,
            shortLabel: (label) => label.split(':').first,
            formatValue: (minutes) => '${formatDecimal(minutes)} dk',
            missingText: 'sipariş yok',
            emptyText: '08:00 – 24:00 arasında sipariş yok.',
          ),
        ),
      ],
      if (report.topProducts.isNotEmpty) ...[
        gap,
        ReportSection(
          icon: Icons.emoji_events_outlined,
          title: 'En çok çıkan yemekler',
          subtitle: _period.label,
          child: TopProductLines(report.topProducts),
        ),
      ],
    ];
  }
}
