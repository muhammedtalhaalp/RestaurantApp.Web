// PDD kaydı: 2026-12-17-01 (docs/prompts)
// Değiştiren kayıtlar: 2026-12-17-02
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../models/report_models.dart';
import '../../services/report_service.dart';
import '../../widgets/feedback.dart';
import '../../widgets/report_widgets.dart';
import 'month_days_sheet.dart';

/// Gün sonu: seçilen günün durumu, satışı, ödeme türleri, kasası, iade ve iptalleri.
/// Web karşılığı: "Gün Sonu". Salt okunurdur; günü kapatma web panelinde yapılır.
class DayEndScreen extends StatefulWidget {
  const DayEndScreen({super.key});

  @override
  State<DayEndScreen> createState() => _DayEndScreenState();
}

class _DayEndScreenState extends State<DayEndScreen> {
  final _service = ReportService();

  /// Seçili gün; ilk cevap gelene kadar null (sunucu bugünün iş gününü seçer).
  DateTime? _day;
  DateTime? _today;
  DayReport? _report;
  String? _error;

  /// Son isteğin numarası: oklara hızlı basılınca geç gelen eski günün cevabı yok sayılır.
  int _request = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final request = ++_request;
    try {
      final report = await _service.fetchDay(_day);
      if (!mounted || request != _request) return;
      setState(() {
        _report = report;
        _day = report.date;
        _today = report.today;
        _error = null;
      });
    } on UnauthorizedException catch (e) {
      if (mounted && request == _request) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted && request == _request) setState(() => _error = e.message);
    }
  }

  void _select(DateTime day) {
    if (day == _day) return;
    setState(() {
      _day = day;
      _report = null; // önceki günün sayıları yeni tarihin altında görünmesin
      _error = null;
    });
    _load();
  }

  Future<void> _pickDay() async {
    final day = await showMonthDays(context, selected: _day!, today: _today!);
    if (day != null && mounted) _select(day);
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
        appBar: AppBar(title: const Text('Gün Sonu', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 19))),
        body: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            children: [
              DayBar(day: _day, today: _today, onSelect: _select, onPick: _pickDay),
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
      _status(report),
      gap,
      if (report.hasOrders) ...[
        StatTile(label: 'Toplam satış', value: formatMoney(report.grossSales), note: 'İptaller hariç', large: true),
        gap,
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: StatTile(
              label: 'Sipariş',
              value: '${report.orderCount}',
              note: '${report.tableOrders} masa · ${report.deliveryOrders} paket',
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: StatTile(
              label: 'Ortalama adisyon',
              value: formatMoney(report.averageTicket),
              note: 'Sipariş başına',
            ),
          ),
        ]),
        gap,
        ReportSection(
          icon: Icons.account_balance_wallet_outlined,
          title: 'Ödeme türleri',
          child: PaymentLines(
            report.payments,
            unpaidDetail: report.openOrders > 0 ? '${report.openOrders} sipariş henüz kapanmadı' : null,
          ),
        ),
      ] else
        EmptyCard(
          icon: Icons.receipt_long_outlined,
          title: 'Bu gün sipariş yok.',
          subtitle: report.isOpen ? 'Sipariş alındıkça satış ve ödeme türleri burada görünecek.' : null,
        ),
      gap,
      ReportSection(icon: Icons.point_of_sale, title: 'Kasa', child: _cash(report)),
      if (report.returns.isNotEmpty) ...[
        gap,
        _losses(Icons.undo, 'İadeler', report.returnAmount, report.returns, report.date),
      ],
      if (report.cancellations.isNotEmpty) ...[
        gap,
        _losses(Icons.cancel_outlined, 'İptaller', report.cancellationAmount, report.cancellations, report.date),
      ],
      if (report.discountTotal != 0 || report.complimentaryTotal != 0) ...[
        gap,
        ReportSection(
          icon: Icons.local_offer_outlined,
          title: 'İndirim ve ikram',
          child: Column(children: [
            if (report.discountTotal != 0) ReportLine(label: 'İndirim', value: formatMoney(report.discountTotal)),
            if (report.complimentaryTotal != 0)
              ReportLine(label: 'İkram', value: formatMoney(report.complimentaryTotal)),
          ]),
        ),
      ],
    ];
  }

  /// Günün durumu: kapandıysa kim, ne zaman ve kasa farkı; kapanmadıysa hâlâ açık mı, sayılmadan mı geçmiş.
  Widget _status(DayReport report) {
    final closing = report.closing;
    final Color color;
    final IconData icon;
    final String title;
    final List<String> details;
    if (closing != null) {
      final result = cashDifference(closing.difference);
      color = result.color;
      icon = Icons.lock_outline;
      title = 'Kapatıldı · ${result.text.replaceAll(' ₺', '\u00A0₺')}'; // "₺" tek başına alta düşmesin
      details = [
        '${closing.closedBy}, ${closing.closedAt}',
        if (closing.updatedAt != null) 'Düzeltildi: ${closing.updatedAt}',
      ];
    } else if (report.isOpen) {
      color = AppColors.accent;
      icon = Icons.lock_open;
      title = 'Gün açık';
      details = const ['Kasa sayımı ve gün kapatma web panelinde yapılır.'];
    } else {
      color = AppColors.kitchen;
      icon = Icons.lock_open;
      title = 'Kapatılmadı';
      details = const ['Bu günün kasası sayılmamış. Kapatma web panelinde yapılır.'];
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          IconTile(icon, color: color),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: TextStyle(color: color, fontSize: 16, fontWeight: FontWeight.w700)),
              const SizedBox(height: 2),
              for (final line in [...details, _range(report)])
                Text(line, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            ]),
          ),
        ]),
      ),
    );
  }

  /// Raporun kapsadığı aralık: gün her restoranda gece yarısı bitmez.
  String _range(DayReport report) {
    final end = report.periodEnd;
    if (report.periodKind == DayPeriodKind.calendar) return 'Takvim günü gösteriliyor (00:00 – 24:00)';
    String full(DateTime value) => formatDateTime(value, now: DateTime(0)); // aralıkta tarih hep yazılır
    final start = full(report.periodStart);
    if (end == null) return '$start – şimdi';
    return '$start – ${full(end)}${report.isOpen ? ' (devam ediyor)' : ''}';
  }

  Widget _cash(DayReport report) {
    final closing = report.closing;
    final result = closing == null ? null : cashDifference(closing.difference);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (closing != null) ReportLine(label: 'Açılış parası', value: formatMoney(closing.openingCash)),
      ReportLine(label: 'Kasada alınan nakit', value: formatMoney(report.counterCash)),
      ReportLine(label: 'Kuryelerden teslim alınan', value: formatMoney(report.courierSettledCash)),
      const Divider(height: 16),
      ReportLine(
        label: 'Kasada olması gereken',
        detail: closing == null ? 'Açılış parası hariç' : null,
        value: formatMoney(closing?.liveExpectedCash ?? report.expectedWithoutOpening),
        bold: true,
      ),
      if (closing != null && result != null) ...[
        if (closing.changedSinceClose)
          ReportLine(label: 'Kapanışta olması gereken', value: formatMoney(closing.expectedCash)),
        ReportLine(label: 'Sayılan nakit', value: formatMoney(closing.countedCash)),
        ReportLine(
          leading: Icon(result.icon, size: 18, color: result.color),
          label: 'Fark',
          detail: closing.changedSinceClose ? 'kapanışta' : null,
          value: closing.difference.abs() < 0.01 ? formatMoney(0) : result.text,
          bold: true,
          valueColor: result.color,
        ),
        if (closing.note?.isNotEmpty == true) ...[
          const SizedBox(height: 6),
          Text('Not: ${closing.note}', style: const TextStyle(color: AppColors.muted, fontSize: 13)),
        ],
        if (closing.changedSinceClose)
          _notice(
            Icons.info_outline,
            'Kapanıştan sonra bu günün siparişleri değişti. Gerekirse kapanışı web panelinden düzeltin.',
          ),
      ],
      if (report.courierPendingCash > 0)
        _notice(
          Icons.two_wheeler,
          'Kuryelerde teslim edilmemiş ${formatMoney(report.courierPendingCash)} var '
          '(${report.courierPendingCount} sipariş). Kasaya dahil değildir.',
        ),
    ]);
  }

  Widget _notice(IconData icon, String text) {
    return Container(
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: AppColors.tint(AppColors.kitchen, 0.12), borderRadius: BorderRadius.circular(12)),
      child: Row(children: [
        Icon(icon, size: 18, color: AppColors.kitchen),
        const SizedBox(width: 8),
        Expanded(child: Text(text, style: const TextStyle(color: AppColors.kitchen, fontSize: 13))),
      ]),
    );
  }

  Widget _losses(IconData icon, String title, double amount, List<DayLossItem> items, DateTime day) {
    return ReportSection(
      icon: icon,
      title: title,
      subtitle: 'Toplam ${formatMoney(amount)}',
      child: LimitedList(
        key: ValueKey('$title $day'), // gün değişince liste yeniden kısalır
        children: [
          for (final item in items)
            ReportLine(
              label: item.title,
              detail: '#${item.orderId} · ${item.reason?.isNotEmpty == true ? item.reason : 'sebep yazılmamış'}',
              value: formatMoney(item.amount),
            ),
        ],
      ),
    );
  }
}
