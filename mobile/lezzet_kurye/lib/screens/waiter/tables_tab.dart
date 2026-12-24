// PDD kaydı: geriye-donuk-2026-10-31-01 (docs/prompts, geriye dönük)
// Değiştiren kayıtlar: geriye-donuk-2026-10-31-02, 2026-12-09-02, 2026-12-17-02, 2026-12-21-01
import 'package:flutter/material.dart';

import '../../core/format.dart';
import '../../core/theme.dart';
import '../../models/waiter_models.dart';
import '../../widgets/feedback.dart';

/// Masa planı: bölüme (Salon, Bahçe...) ve doluluğa göre süzülen masa kartları. Web karşılığı: POS'taki masa seçimi.
/// Üstteki "Dolu" / "Boş" kutusuna dokununca yalnız o masalar görünür; aynı kutuya tekrar dokununca hepsi.
class TablesTab extends StatefulWidget {
  const TablesTab({
    super.key,
    required this.tables,
    required this.error,
    required this.onRefresh,
    required this.onOpenTable,
  });

  final List<TableInfo>? tables;
  final String? error;
  final Future<void> Function() onRefresh;
  final void Function(TableInfo table) onOpenTable;

  @override
  State<TablesTab> createState() => _TablesTabState();
}

class _TablesTabState extends State<TablesTab> {
  static const _all = 'Hepsi';
  String _section = _all;

  /// null: hepsi, true: yalnız dolu, false: yalnız boş
  bool? _occupiedFilter;

  void _toggleFilter(bool occupied) => setState(() => _occupiedFilter = _occupiedFilter == occupied ? null : occupied);

  @override
  Widget build(BuildContext context) {
    final tables = widget.tables;
    if (tables == null) {
      return widget.error == null
          ? const Center(child: CircularProgressIndicator())
          : Padding(
              padding: const EdgeInsets.all(16),
              child: EmptyCard(
                icon: Icons.cloud_off,
                title: widget.error!,
                action: OutlinedButton(onPressed: widget.onRefresh, child: const Text('Tekrar Dene')),
              ),
            );
    }

    final sections = [
      _all,
      ...{for (final t in tables) t.section},
    ];
    if (!sections.contains(_section)) _section = _all;
    // Sayılar seçili bölümün masalarıdır; böylece "Bahçe"de "2 Dolu"ya basınca 2 masa görünür
    final inSection = _section == _all ? tables : tables.where((t) => t.section == _section).toList();
    final occupied = inSection.where((t) => t.isOccupied).length;
    final visible = _occupiedFilter == null
        ? inSection
        : inSection.where((t) => t.isOccupied == _occupiedFilter).toList();

    return RefreshIndicator(
      onRefresh: widget.onRefresh,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (widget.error != null) ...[ConnectionWarning(message: widget.error!), const SizedBox(height: 12)],
          Row(
            children: [
              Expanded(child: _countTile('Dolu', occupied, AppColors.accent, Icons.people, true)),
              const SizedBox(width: 8),
              Expanded(child: _countTile('Boş', inSection.length - occupied, AppColors.ready, Icons.event_seat, false)),
            ],
          ),
          if (_occupiedFilter != null)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: () => setState(() => _occupiedFilter = null),
                icon: const Icon(Icons.close, size: 18),
                label: Text(
                  _occupiedFilter! ? 'Yalnız dolu masalar · Tümünü göster' : 'Yalnız boş masalar · Tümünü göster',
                ),
              ),
            ),
          const SizedBox(height: 14),
          SizedBox(
            height: 38,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                for (final section in sections)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(section),
                      selected: _section == section,
                      onSelected: (_) => setState(() => _section = section),
                      selectedColor: AppColors.brandBright,
                      labelStyle: TextStyle(
                        color: _section == section ? Colors.white : AppColors.text,
                        fontWeight: FontWeight.w600,
                      ),
                      showCheckmark: false,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          if (visible.isEmpty)
            EmptyCard(
              icon: Icons.table_restaurant,
              title: _occupiedFilter == null
                  ? 'Bu bölümde masa bulunmuyor.'
                  : _occupiedFilter!
                  ? 'Şu an dolu masa yok.'
                  : 'Şu an boş masa yok.',
            )
          else
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 180,
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                childAspectRatio: 1.05,
              ),
              itemCount: visible.length,
              itemBuilder: (_, i) => _TableCard(table: visible[i], onTap: () => widget.onOpenTable(visible[i])),
            ),
        ],
      ),
    );
  }

  Widget _countTile(String label, int count, Color color, IconData icon, bool occupied) {
    final selected = _occupiedFilter == occupied;
    return Semantics(
      button: true,
      selected: selected,
      label: selected ? '$label masalar gösteriliyor, hepsini göstermek için dokunun' : 'Yalnız $label masaları göster',
      child: Card(
        margin: EdgeInsets.zero,
        color: selected ? AppColors.tint(color, 0.16) : null,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: BorderSide(color: selected ? color : AppColors.border, width: selected ? 1.6 : 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => _toggleFilter(occupied),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              children: [
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(
                    color: color.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(icon, color: color, size: 18),
                ),
                const SizedBox(width: 10),
                Text('$count', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: selected ? color : AppColors.muted,
                      fontWeight: selected ? FontWeight.w700 : null,
                    ),
                  ),
                ),
                if (selected) Icon(Icons.filter_alt, color: color, size: 18),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _TableCard extends StatelessWidget {
  const _TableCard({required this.table, required this.onTap});

  final TableInfo table;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final occupied = table.isOccupied;
    final color = occupied ? AppColors.accent : AppColors.ready;

    return Material(
      color: occupied ? AppColors.tint(AppColors.accent, 0.10) : AppColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: occupied ? AppColors.accent.withValues(alpha: 0.35) : AppColors.border, width: 1.4),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      table.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16, color: AppColors.text),
                    ),
                  ),
                  if (table.isPriority) const Icon(Icons.local_fire_department, color: AppColors.danger, size: 18),
                ],
              ),
              const SizedBox(height: 4),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  occupied ? 'Dolu' : 'Boş',
                  style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 12),
                ),
              ),
              const Spacer(),
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: occupied
                        ? FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: Alignment.centerLeft,
                            child: Text(
                              formatMoney(table.remainingAmount),
                              style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.accent),
                            ),
                          )
                        : Text(table.section, style: const TextStyle(color: AppColors.muted, fontSize: 12)),
                  ),
                  Icon(occupied ? Icons.people : Icons.event_seat, color: color.withValues(alpha: 0.5), size: 22),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
