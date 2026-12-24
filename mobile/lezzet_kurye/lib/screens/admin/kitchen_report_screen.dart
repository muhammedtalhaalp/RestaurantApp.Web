// PDD kaydı: 2026-12-19-01 (docs/prompts)
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../models/report_models.dart';
import '../../services/report_service.dart';
import '../../widgets/feedback.dart';
import '../../widgets/report_widgets.dart';
import 'kitchen_order_sheet.dart';

/// Sipariş listesinin süzgeci.
enum _Filter {
  all('Tümü'),
  table('Masa'),
  delivery('Paket'),
  returned('İade'),
  cancelled('İptal');

  const _Filter(this.label);

  final String label;

  bool matches(KitchenOrder order) => switch (this) {
        all => true,
        table => !order.isDelivery,
        delivery => order.isDelivery,
        returned => order.hasReturn,
        cancelled => order.isCancelled,
      };
}

/// Mutfak raporu: seçilen takvim gününün siparişleri, içerikleri ve tutarları.
/// Web karşılığı: "Mutfak Raporu". Salt okunurdur.
class KitchenReportScreen extends StatefulWidget {
  const KitchenReportScreen({super.key});

  @override
  State<KitchenReportScreen> createState() => _KitchenReportScreenState();
}

class _KitchenReportScreenState extends State<KitchenReportScreen> {
  static const _itemsOnCard = 3;

  final _service = ReportService();

  /// Seçili gün; ilk cevap gelene kadar null (bugünü sunucu söyler).
  DateTime? _day;
  DateTime? _today;
  KitchenDayReport? _report;
  _Filter _filter = _Filter.all;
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
      final report = await _service.fetchKitchenDay(_day);
      if (!mounted || request != _request) return;
      setState(() {
        _report = report;
        _day = report.date;
        _today = report.today;
        _error = null;
        if (!report.orders.any(_filter.matches)) _filter = _Filter.all;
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
      _report = null; // önceki günün siparişleri yeni tarihin altında görünmesin
      _filter = _Filter.all;
      _error = null;
    });
    _load();
  }

  Future<void> _pickDay() async {
    final day = await showDatePicker(
      context: context,
      initialDate: _day!,
      firstDate: DateTime(2020),
      lastDate: _today!,
      helpText: 'Gün seçin',
    );
    if (day != null && mounted) _select(day);
  }

  void _retry() {
    setState(() => _error = null);
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final report = _report;
    final orders = report?.orders.where(_filter.matches).toList() ?? const <KitchenOrder>[];
    return AppBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          title: const Text('Mutfak Raporu', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 19)),
        ),
        body: RefreshIndicator(
          onRefresh: _load,
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
                sliver: SliverList.list(children: [
                  DayBar(day: _day, today: _today, onSelect: _select, onPick: _pickDay),
                  const SizedBox(height: 12),
                  ..._head(report),
                ]),
              ),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                sliver: SliverList.builder(
                  itemCount: orders.length,
                  itemBuilder: (_, index) => _orderCard(orders[index]),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Siparişlerin üstündeki bölüm: günün özeti ve süzgeç; veri yoksa nedeni.
  List<Widget> _head(KitchenDayReport? report) {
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
      if (report.orders.isEmpty)
        EmptyCard(
          icon: Icons.soup_kitchen_outlined,
          title: 'Bu gün sipariş yok.',
          subtitle: report.date == report.today ? 'Sipariş alındıkça burada görünecek.' : null,
        )
      else ...[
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
              label: 'Toplam tutar',
              value: formatMoney(report.totalAmount),
              note: report.cancelledOrders == 0 ? 'İptal yok' : '${report.cancelledOrders} iptal hariç',
            ),
          ),
        ]),
        const SizedBox(height: 8),
        const Text(
          'Gece 00:00’dan 24:00’e kadar girilen siparişler. Gün Sonu, kasanın kapanışına göre hesaplandığı için farklı olabilir.',
          style: TextStyle(color: AppColors.muted, fontSize: 12),
        ),
        gap,
        Wrap(spacing: 8, children: [
          for (final filter in _Filter.values)
            if (filter == _Filter.all || report.orders.any(filter.matches)) _chip(filter, report.orders),
        ]),
      ],
    ];
  }

  Widget _chip(_Filter filter, List<KitchenOrder> orders) {
    final selected = _filter == filter;
    return ChoiceChip(
      label: Text('${filter.label} (${orders.where(filter.matches).length})'),
      selected: selected,
      onSelected: (_) => setState(() => _filter = filter),
      selectedColor: AppColors.brandBright,
      labelStyle: TextStyle(color: selected ? Colors.white : AppColors.text, fontWeight: FontWeight.w600),
      showCheckmark: false,
    );
  }

  Widget _orderCard(KitchenOrder order) {
    final more = order.items.length - _itemsOnCard;
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => showKitchenOrder(context, order),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Icon(order.isDelivery ? Icons.two_wheeler : Icons.table_restaurant, size: 20, color: AppColors.accent),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(order.title, style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text(
                      '${order.orderTime} · #${order.orderId}',
                      style: const TextStyle(color: AppColors.muted, fontSize: 13),
                    ),
                  ]),
                ),
                const SizedBox(width: 12),
                Text(
                  formatMoney(order.amount),
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: order.isCancelled ? AppColors.muted : AppColors.text,
                    decoration: order.isCancelled ? TextDecoration.lineThrough : null,
                  ),
                ),
              ]),
              const SizedBox(height: 10),
              for (final item in order.items.take(_itemsOnCard))
                Text(
                  '${item.quantity}× ${item.name}',
                  style: TextStyle(
                    color: item.isReturned ? AppColors.muted : AppColors.text,
                    decoration: item.isReturned ? TextDecoration.lineThrough : null,
                  ),
                ),
              if (more > 0) Text('+$more ürün', style: const TextStyle(color: AppColors.muted)),
              if (order.isCancelled || order.hasReturn || order.note != null) ...[
                const SizedBox(height: 8),
                Wrap(spacing: 12, runSpacing: 4, children: [
                  if (order.isCancelled) _tag(Icons.cancel_outlined, 'İptal edildi', AppColors.danger),
                  if (order.hasReturn) _tag(Icons.undo, 'İade var', AppColors.kitchen),
                  if (order.note != null) _tag(Icons.sticky_note_2_outlined, 'Not var', AppColors.muted),
                ]),
              ],
            ]),
          ),
        ),
      ),
    );
  }

  Widget _tag(IconData icon, String text, Color color) {
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Icon(icon, size: 16, color: color),
      const SizedBox(width: 4),
      Text(text, style: TextStyle(color: color, fontSize: 13, fontWeight: FontWeight.w600)),
    ]);
  }
}
