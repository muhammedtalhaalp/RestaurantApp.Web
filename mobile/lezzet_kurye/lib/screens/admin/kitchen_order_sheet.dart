// P-10.3 – Mutfak raporu (sipariş ayrıntısı)
import 'package:flutter/material.dart';

import '../../core/format.dart';
import '../../core/theme.dart';
import '../../models/report_models.dart';
import '../../widgets/report_widgets.dart';

/// Mutfak raporundaki siparişin ayrıntısı: adımların saatleri, not, ürünler, iade ve iptal sebebi.
Future<void> showKitchenOrder(BuildContext context, KitchenOrder order) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => SafeArea(top: false, child: _KitchenOrderDetail(order)),
  );
}

class _KitchenOrderDetail extends StatelessWidget {
  const _KitchenOrderDetail(this.order);

  final KitchenOrder order;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(order.title, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
        Text('Sipariş #${order.orderId}', style: const TextStyle(color: AppColors.muted, fontSize: 13)),
        const SizedBox(height: 14),
        if (order.isCancelled) ...[
          _notice(Icons.cancel_outlined, 'İptal edildi: ${order.cancelReason ?? 'sebep yazılmamış'}', AppColors.danger),
          const SizedBox(height: 10),
        ],
        if (order.note != null) ...[
          _notice(Icons.sticky_note_2_outlined, 'Not: ${order.note}', AppColors.accent),
          const SizedBox(height: 10),
        ],
        _time('Sipariş girildi', order.orderTime),
        _time('Mutfakta hazır', order.readyTime),
        _time(order.isDelivery ? 'Müşteriye teslim' : 'Masaya servis', order.deliveredTime),
        if (!order.isDelivery) _time('Hesap kapandı', order.closedTime),
        const Divider(height: 24),
        for (final item in order.items)
          ReportLine(
            label: '${item.quantity}× ${item.name}',
            detail: item.isReturned
                ? 'İade edildi: ${item.returnReason?.isNotEmpty == true ? item.returnReason : 'sebep yazılmamış'}'
                : (item.quantity > 1 ? 'Tanesi ${formatMoney(item.unitPrice)}' : null),
            value: formatMoney(item.lineTotal),
            valueColor: item.isReturned ? AppColors.muted : null,
            struck: item.isReturned,
          ),
        const Divider(height: 24),
        ReportLine(
          label: 'Siparişin tutarı',
          value: formatMoney(order.amount),
          bold: true,
          valueColor: order.isCancelled ? AppColors.muted : null,
          struck: order.isCancelled,
        ),
      ]),
    );
  }

  Widget _time(String label, String? time) =>
      ReportLine(label: label, value: time ?? '—', valueColor: time == null ? AppColors.muted : null);

  Widget _notice(IconData icon, String text, Color color) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: AppColors.tint(color, 0.12), borderRadius: BorderRadius.circular(12)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: 8),
        Expanded(child: Text(text)),
      ]),
    );
  }
}
