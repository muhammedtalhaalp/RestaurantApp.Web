// PDD kaydı: geriye-donuk-2026-10-31-01 (docs/prompts, geriye dönük)
// Değiştiren kayıtlar: geriye-donuk-2026-10-31-02, 2026-12-09-02
import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../models/waiter_models.dart';

/// Ürünün mutfak durumu rozeti (web'deki garson ekranıyla aynı renkler).
class ItemStatusChip extends StatelessWidget {
  const ItemStatusChip({super.key, required this.status});

  final ItemStatus status;

  @override
  Widget build(BuildContext context) {
    final (color, icon) = switch (status) {
      ItemStatus.preparing => (AppColors.kitchen, Icons.soup_kitchen),
      ItemStatus.ready => (AppColors.ready, Icons.notifications_active),
      ItemStatus.served => (AppColors.muted, Icons.check),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(999)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 13, color: color),
        const SizedBox(width: 4),
        Text(status.label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: color)),
      ]),
    );
  }
}
