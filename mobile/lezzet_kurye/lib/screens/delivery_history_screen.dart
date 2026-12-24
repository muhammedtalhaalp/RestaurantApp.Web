// PDD kaydı: 2026-12-21-02 (docs/prompts)
import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import '../core/theme.dart';
import '../models/courier_models.dart';
import '../services/courier_service.dart';
import '../widgets/channel_badge.dart';
import '../widgets/feedback.dart';
import '../widgets/hero_card.dart';
import '../widgets/report_widgets.dart';

/// Teslimat geçmişi (DLV-05): kuryenin seçtiği gündeki tamamlanmış teslimatları, topladığı tutarlar ve kasaya
/// teslim etmediği nakit. Bütün toplamlar sunucudadır (CourierController.GetMyHistory). Salt okunurdur.
class DeliveryHistoryScreen extends StatefulWidget {
  const DeliveryHistoryScreen({super.key});

  @override
  State<DeliveryHistoryScreen> createState() => _DeliveryHistoryScreenState();
}

class _DeliveryHistoryScreenState extends State<DeliveryHistoryScreen> {
  final _service = CourierService();

  /// Seçili gün; ilk cevap gelene kadar null (bugünü sunucu söyler).
  DateTime? _day;
  DateTime? _today;
  DeliveryHistory? _data;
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
      final data = await _service.fetchHistory(_day);
      if (!mounted || request != _request) return;
      setState(() {
        _data = data;
        _day = data.date;
        _today = data.today;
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
    if (_today != null && day.isAfter(_today!)) return;
    setState(() {
      _day = day;
      _data = null; // önceki günün teslimatları yeni tarihin altında görünmesin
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
    return AppBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          title: const Text('Teslimat Geçmişi', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 19)),
        ),
        body: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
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
    final data = _data;
    if (data == null) {
      if (_error == null) {
        return const [Padding(padding: EdgeInsets.only(top: 60), child: Center(child: CircularProgressIndicator()))];
      }
      return [
        EmptyCard(
          icon: Icons.cloud_off,
          title: _error!,
          action: OutlinedButton.icon(onPressed: _retry, icon: const Icon(Icons.refresh), label: const Text('Tekrar Dene')),
        ),
      ];
    }

    final isToday = data.date == data.today;
    return [
      if (_error != null) ...[ConnectionWarning(message: _error!), const SizedBox(height: 12)],
      HeroCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(isToday ? 'Bugün teslim edilen' : 'Teslim edilen',
              style: TextStyle(color: AppColors.text.withValues(alpha: 0.78), fontSize: 13)),
          const SizedBox(height: 2),
          Text('${data.count} teslimat', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700)),
          const SizedBox(height: 2),
          Text('Toplam ${formatMoney(data.total)}',
              style: TextStyle(color: AppColors.text.withValues(alpha: 0.78), fontSize: 14)),
        ]),
      ),
      const SizedBox(height: 12),
      ReportSection(
        icon: Icons.payments_outlined,
        title: 'Toplanan',
        child: Column(children: [
          ReportLine(label: 'Nakit', value: formatMoney(data.cash)),
          ReportLine(label: 'Kart', value: formatMoney(data.card)),
          ReportLine(label: 'Online ödenmiş', detail: 'Platform tahsil etti', value: formatMoney(data.online)),
        ]),
      ),
      const SizedBox(height: 12),
      _CashCard(data: data),
      const SizedBox(height: 16),
      Padding(
        padding: const EdgeInsets.only(left: 4, bottom: 8),
        child: Text(isToday ? 'Bugünün teslimatları' : 'Günün teslimatları',
            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
      ),
      if (data.orders.isEmpty)
        EmptyCard(
          icon: Icons.delivery_dining_outlined,
          title: isToday ? 'Bugün henüz teslimat yok.' : 'Bu gün teslimat yapılmamış.',
          subtitle: 'Başka bir gün seçmek için tarihe ya da oklara dokunun.',
        )
      else
        for (final order in data.orders) ...[_HistoryCard(order: order), const SizedBox(height: 10)],
    ];
  }
}

/// Kasaya teslim edilmemiş nakit: seçili günden kalan ve bütün günlerden elde kalan.
class _CashCard extends StatelessWidget {
  const _CashCard({required this.data});

  final DeliveryHistory data;

  @override
  Widget build(BuildContext context) {
    final dayClear = data.unsettledCash == 0;
    return ReportSection(
      icon: Icons.account_balance_wallet_outlined,
      title: 'Kasaya teslim',
      subtitle: 'Nakdi gün sonunda kasiyer teslim alır.',
      child: Column(children: [
        ReportLine(
          label: 'Bu günden teslim edilmeyen',
          value: formatMoney(data.unsettledCash),
          valueColor: dayClear ? AppColors.ready : AppColors.cash,
          bold: true,
        ),
        ReportLine(
          label: 'Elimdeki toplam nakit',
          detail: 'Bütün günlerden',
          value: formatMoney(data.cashOnHand),
          valueColor: data.cashOnHand == 0 ? AppColors.ready : AppColors.cash,
        ),
      ]),
    );
  }
}

class _HistoryCard extends StatelessWidget {
  const _HistoryCard({required this.order});

  final HistoryOrder order;

  @override
  Widget build(BuildContext context) {
    final hasCash = order.cash > 0;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Text(order.completedTime, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
            const SizedBox(width: 8),
            Text('#${order.orderId}', style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            const SizedBox(width: 8),
            Expanded(child: Align(alignment: Alignment.centerRight, child: ChannelBadge(channel: order.channel))),
          ]),
          const SizedBox(height: 8),
          Text(order.customerName ?? 'Müşteri', style: const TextStyle(fontWeight: FontWeight.w600)),
          if (order.address?.isNotEmpty == true)
            Text(order.address!,
                maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
          const SizedBox(height: 10),
          Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
            Expanded(
              child: Wrap(spacing: 6, runSpacing: 6, children: [
                _Pill(text: order.paymentLabel, color: AppColors.accent),
                if (hasCash)
                  order.settled
                      ? const _Pill(text: 'Kasaya verildi', color: AppColors.ready, icon: Icons.check)
                      : const _Pill(text: 'Kasaya verilmedi', color: AppColors.cash, icon: Icons.schedule),
              ]),
            ),
            const SizedBox(width: 8),
            Text(formatMoney(order.orderValue), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
          ]),
        ]),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.text, required this.color, this.icon});

  final String text;
  final Color color;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: AppColors.tint(color), borderRadius: BorderRadius.circular(999)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 13, color: color), const SizedBox(width: 4)],
        Flexible(
          child: Text(text,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w600)),
        ),
      ]),
    );
  }
}
