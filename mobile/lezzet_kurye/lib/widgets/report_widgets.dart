import 'package:flutter/material.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../models/report_models.dart';

/// Admin rapor ekranlarının ortak parçaları (docs/05-arayuz-kurallari.md, bölüm 9).

/// Özet kutusu: etiket, büyük sayı, isteğe bağlı karşılaştırma satırı.
class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value, this.compared, this.large = false});

  final String label;
  final String value;
  final ComparedValue? compared;
  final bool large;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(label, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            const SizedBox(height: 4),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(value, style: TextStyle(fontSize: large ? 30 : 20, fontWeight: FontWeight.w700)),
            ),
            if (compared != null) ...[const SizedBox(height: 6), DeltaText(compared!)],
          ],
        ),
      ),
    );
  }
}

/// "↑ +%12,5 düne göre": renk tek başına anlam taşımaz, ok ve işaret de vardır.
class DeltaText extends StatelessWidget {
  const DeltaText(this.value, {super.key});

  final ComparedValue value;

  @override
  Widget build(BuildContext context) {
    final percent = value.changePercent;
    if (percent == null) {
      return const Text('Dün bu saatte veri yoktu', style: TextStyle(color: AppColors.muted, fontSize: 12));
    }
    final up = percent >= 0.05, down = percent <= -0.05;
    final color = up ? AppColors.ready : (down ? AppColors.danger : AppColors.muted);
    return Row(children: [
      Icon(up ? Icons.trending_up : (down ? Icons.trending_down : Icons.trending_flat), size: 16, color: color),
      const SizedBox(width: 4),
      Expanded(
        child: Text.rich(
          TextSpan(children: [
            TextSpan(text: formatChange(percent), style: TextStyle(color: color, fontWeight: FontWeight.w700)),
            const TextSpan(text: ' düne göre', style: TextStyle(color: AppColors.muted)),
          ]),
          style: const TextStyle(fontSize: 12),
        ),
      ),
    ]);
  }
}

/// Başlıklı kart: rapor ekranlarının her bölümü.
class ReportSection extends StatelessWidget {
  const ReportSection({super.key, required this.title, this.subtitle, required this.child});

  final String title;
  final String? subtitle;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
            if (subtitle != null) Text(subtitle!, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            const SizedBox(height: 14),
            child,
          ],
        ),
      ),
    );
  }
}

/// Tek serili çubuk grafik. Seçili çubuk (başta en yüksek olan) vurgulanır, tutarı altta yazıyla verilir;
/// başka bir çubuğa dokununca o seçilir. Henüz başlamamış dilimin çubuğu çizilmez.
class RevenueBarChart extends StatefulWidget {
  const RevenueBarChart({super.key, required this.points, required this.shortLabel});

  final List<ChartPoint> points;

  /// Çubuğun altına sığan kısa etiket (ör. "14:00-16:00" → "14").
  final String Function(String label) shortLabel;

  @override
  State<RevenueBarChart> createState() => _RevenueBarChartState();
}

class _RevenueBarChartState extends State<RevenueBarChart> {
  static const _height = 130.0;

  /// Kullanıcının dokunduğu çubuk; null ise en yüksek çubuk seçilidir.
  int? _tapped;

  @override
  Widget build(BuildContext context) {
    final points = widget.points;
    var top = 0;
    for (var i = 1; i < points.length; i++) {
      if ((points[i].value ?? 0) > (points[top].value ?? 0)) top = i;
    }
    final max = points.isEmpty ? 0.0 : points[top].value ?? 0;
    if (max <= 0) return const Text('Henüz satış yok.', style: TextStyle(color: AppColors.muted));

    final selected = _tapped ?? top;
    final value = points[selected].value;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(children: [
          for (var i = 0; i < points.length; i++) Expanded(child: _bar(i, max, i == selected)),
        ]),
        const SizedBox(height: 12),
        Text.rich(
          TextSpan(children: [
            TextSpan(text: '${selected == top ? 'En yüksek: ' : ''}${points[selected].label}  '),
            TextSpan(
              text: value == null ? 'henüz başlamadı' : formatMoney(value),
              style: const TextStyle(color: AppColors.accent, fontWeight: FontWeight.w700),
            ),
          ]),
          style: const TextStyle(color: AppColors.muted, fontSize: 13),
        ),
      ],
    );
  }

  Widget _bar(int index, double max, bool selected) {
    final point = widget.points[index];
    final value = point.value;
    return Semantics(
      button: true,
      selected: selected,
      label: '${point.label}: ${value == null ? 'henüz başlamadı' : formatMoney(value)}',
      onTap: () => setState(() => _tapped = index),
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => setState(() => _tapped = index),
        child: Column(children: [
          SizedBox(
            height: _height,
            child: value == null
                ? null
                : Align(
                    alignment: Alignment.bottomCenter,
                    child: Container(
                      margin: const EdgeInsets.symmetric(horizontal: 4),
                      height: (value / max * _height).clamp(2, _height).toDouble(),
                      decoration: BoxDecoration(
                        color: selected ? AppColors.accent : AppColors.brandBright.withValues(alpha: 0.65),
                        borderRadius: const BorderRadius.vertical(top: Radius.circular(6)),
                      ),
                    ),
                  ),
          ),
          const Divider(height: 1),
          const SizedBox(height: 6),
          Text(
            widget.shortLabel(point.label),
            maxLines: 1,
            softWrap: false,
            overflow: TextOverflow.clip,
            style: TextStyle(fontSize: 12, color: selected ? AppColors.text : AppColors.muted),
          ),
        ]),
      ),
    );
  }
}
