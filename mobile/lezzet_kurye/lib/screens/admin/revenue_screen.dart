import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../models/report_models.dart';
import '../../services/report_service.dart';
import '../../widgets/channel_badge.dart';
import '../../widgets/feedback.dart';
import '../../widgets/report_widgets.dart';

/// Ciro: dönem toplamı, ödeme türleri, grafik, satış kanalları ve en çok satan yemekler.
/// Web karşılığı: "Ciro ve Grafikler". Salt okunurdur; aşağı çekince ya da dönem değişince yenilenir.
class RevenueScreen extends StatefulWidget {
  const RevenueScreen({super.key});

  @override
  State<RevenueScreen> createState() => _RevenueScreenState();
}

class _RevenueScreenState extends State<RevenueScreen> {
  final _service = ReportService();

  ReportPeriod _period = ReportPeriod.today;
  RevenueReport? _report;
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
      final report = await _service.fetchRevenue(_period);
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
        appBar: AppBar(title: const Text('Ciro', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 19))),
        body: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            children: [
              Wrap(spacing: 8, children: [
                for (final period in ReportPeriod.values)
                  ChoiceChip(
                    label: Text(period.label),
                    selected: _period == period,
                    onSelected: (_) => _select(period),
                    selectedColor: AppColors.brandBright,
                    labelStyle: TextStyle(
                      color: _period == period ? Colors.white : AppColors.text,
                      fontWeight: FontWeight.w600,
                    ),
                    showCheckmark: false,
                  ),
              ]),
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
    final channels = report.channels;
    final today = report.period == ReportPeriod.today ? report.summary : null;
    return [
      if (_error != null) ...[ConnectionWarning(message: _error!), gap],
      StatTile(label: 'Toplam ciro', value: formatMoney(channels.gross), compared: today?.revenue, large: true),
      gap,
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: StatTile(label: 'Sipariş', value: '${channels.orderCount}', compared: today?.orderCount)),
        const SizedBox(width: 12),
        Expanded(
          child: StatTile(
            label: 'Ortalama adisyon',
            value: formatMoney(channels.averageTicket),
            compared: today?.averageTicket,
          ),
        ),
      ]),
      gap,
      if (channels.orderCount == 0)
        const EmptyCard(
          icon: Icons.receipt_long_outlined,
          title: 'Bu dönemde sipariş yok.',
          subtitle: 'Sipariş alındıkça ödeme türleri ve kanallar burada görünecek.',
        )
      else
        ReportSection(title: 'Ödeme türleri', child: _payments(channels.payments)),
      gap,
      _chart(report),
      if (channels.rows.isNotEmpty) ...[
        gap,
        ReportSection(title: 'Satış kanalları', child: _channelList(channels)),
      ],
      if (report.summary.topProducts.isNotEmpty) ...[
        gap,
        ReportSection(
          title: 'En çok satan yemekler',
          subtitle: 'Son 30 gün',
          child: Column(children: [
            for (final (i, product) in report.summary.topProducts.indexed)
              _line(
                leading: SizedBox(
                  width: 18,
                  child: Text('${i + 1}', style: const TextStyle(color: AppColors.accent, fontWeight: FontWeight.w700)),
                ),
                label: product.name,
                value: '${product.portions} porsiyon',
              ),
          ]),
        ),
      ],
    ];
  }

  Widget _payments(PaymentBreakdown p) {
    Widget row(IconData icon, String label, double amount, [Color color = AppColors.accent]) =>
        _line(leading: Icon(icon, size: 18, color: color), label: label, value: formatMoney(amount));
    return Column(children: [
      row(Icons.payments_outlined, 'Nakit', p.cash),
      row(Icons.credit_card, 'Kart', p.card),
      row(Icons.restaurant_menu, 'Yemek kartı', p.mealCard),
      row(Icons.language, 'Online (platform)', p.online),
      if (p.unpaid != 0) row(Icons.hourglass_bottom, 'Henüz ödenmedi', p.unpaid, AppColors.kitchen),
    ]);
  }

  /// Sunucu grafiği döneme göre farklı dilimlerle döner; başlık hangi aralık olduğunu söyler.
  Widget _chart(RevenueReport report) {
    final (title, shortLabel) = switch (report.period) {
      ReportPeriod.today => ('Saatlere göre ciro', (String label) => label.split(':').first),
      ReportPeriod.week => ('Günlere göre ciro', (String label) => label.split(' ').last),
      ReportPeriod.month => ('Aylara göre ciro (son 6 ay)', (String label) => label.split(' ').first),
    };
    return ReportSection(
      title: title,
      child: RevenueBarChart(key: ValueKey(report.period), points: report.summary.chart, shortLabel: shortLabel),
    );
  }

  Widget _channelList(ChannelReport report) {
    return Column(children: [
      for (final row in report.rows) ...[_channelRow(row), const Divider(height: 20)],
      _line(
        label: 'Platform komisyonu',
        value: report.commission == 0 ? formatMoney(0) : formatMoney(-report.commission),
      ),
      _line(label: 'Komisyon sonrası net', value: formatMoney(report.net), bold: true),
    ]);
  }

  Widget _channelRow(ChannelRow row) {
    final info = row.isDineIn ? null : ChannelInfo.of(row.channel);
    final icon = Icon(info?.icon ?? Icons.table_restaurant, size: 18, color: info?.color ?? AppColors.accent);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      _line(
        leading: info?.logo == null
            ? icon
            : ClipRRect(
                borderRadius: BorderRadius.circular(4),
                child: Image.asset(info!.logo!, width: 18, height: 18, errorBuilder: (_, _, _) => icon),
              ),
        label: row.label,
        value: formatMoney(row.gross),
        bold: true,
      ),
      Padding(
        padding: const EdgeInsets.only(left: 30),
        child: Text(
          row.isPlatform
              ? '${row.orderCount} sipariş · komisyon ${_unbroken(row.commission)} · net\u00A0${_unbroken(row.net)}'
              : '${row.orderCount} sipariş · komisyon yok',
          style: const TextStyle(color: AppColors.muted, fontSize: 13),
        ),
      ),
    ]);
  }

  /// Satır sonunda "₺" tek başına alta düşmesin.
  String _unbroken(double amount) => formatMoney(amount).replaceAll(' ', '\u00A0');

  Widget _line({Widget? leading, required String label, required String value, bool bold = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(children: [
        if (leading != null) ...[leading, const SizedBox(width: 12)],
        Expanded(child: Text(label, style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w400))),
        const SizedBox(width: 12),
        Text(value, style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w600)),
      ]),
    );
  }
}
