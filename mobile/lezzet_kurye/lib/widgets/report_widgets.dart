// PDD kaydı: 2026-12-16-01 (docs/prompts)
// Değiştiren kayıtlar: 2026-12-17-01, 2026-12-17-02, 2026-12-19-01
import 'package:flutter/material.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../models/report_models.dart';
import 'hero_card.dart';

/// Admin rapor ekranlarının ortak parçaları (docs/05-arayuz-kurallari.md, bölüm 9).

/// Özet kutusu ([large] ise mor geçişli öne çıkan kart): etiket, büyük sayı, isteğe bağlı karşılaştırma ya da açıklama satırı.
class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value, this.compared, this.note, this.large = false});

  final String label;
  final String value;
  final ComparedValue? compared;
  final String? note;
  final bool large;

  @override
  Widget build(BuildContext context) {
    final secondary = large ? AppColors.text.withValues(alpha: 0.78) : AppColors.muted;
    final content = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: TextStyle(color: secondary, fontSize: large ? 14 : 13)),
        const SizedBox(height: 4),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(
            value,
            style: TextStyle(
              fontSize: large ? 34 : 20,
              fontWeight: large ? FontWeight.w800 : FontWeight.w700,
              letterSpacing: large ? -0.5 : 0,
            ),
          ),
        ),
        if (compared != null) ...[const SizedBox(height: 6), DeltaText(compared!, color: secondary)],
        if (note != null) ...[
          const SizedBox(height: 6),
          Text(note!, style: TextStyle(color: secondary, fontSize: 12)),
        ],
      ],
    );
    return large ? HeroCard(child: content) : Card(child: Padding(padding: const EdgeInsets.all(16), child: content));
  }
}

/// "↑ +%12,5 düne göre": renk tek başına anlam taşımaz, ok ve işaret de vardır.
class DeltaText extends StatelessWidget {
  const DeltaText(this.value, {super.key, this.color = AppColors.muted});

  final ComparedValue value;

  /// Yanındaki açıklamanın rengi.
  final Color color;

  @override
  Widget build(BuildContext context) {
    final percent = value.changePercent;
    if (percent == null) {
      return Text('Dün bu saatte veri yoktu', style: TextStyle(color: color, fontSize: 12));
    }
    final up = percent >= 0.05, down = percent <= -0.05;
    final trend = up ? AppColors.ready : (down ? AppColors.danger : color);
    return Row(children: [
      Icon(up ? Icons.trending_up : (down ? Icons.trending_down : Icons.trending_flat), size: 16, color: trend),
      const SizedBox(width: 4),
      Expanded(
        child: Text.rich(
          TextSpan(children: [
            TextSpan(text: formatChange(percent), style: TextStyle(color: trend, fontWeight: FontWeight.w700)),
            TextSpan(text: ' düne göre', style: TextStyle(color: color)),
          ]),
          style: const TextStyle(fontSize: 12),
        ),
      ),
    ]);
  }
}

/// Renkli zeminli simge kutusu.
class IconTile extends StatelessWidget {
  const IconTile(this.icon, {super.key, this.color = AppColors.accent, this.size = 44});

  final IconData icon;
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(color: AppColors.tint(color), borderRadius: BorderRadius.circular(12)),
      child: Icon(icon, color: color, size: size * 0.5),
    );
  }
}

/// Başlıklı kart: rapor ekranlarının her bölümü.
class ReportSection extends StatelessWidget {
  const ReportSection({super.key, required this.icon, required this.title, this.subtitle, required this.child});

  final IconData icon;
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
            Row(children: [
              IconTile(icon, size: 36),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                  if (subtitle != null) Text(subtitle!, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
                ]),
              ),
            ]),
            const SizedBox(height: 14),
            child,
          ],
        ),
      ),
    );
  }
}

/// Rapor satırı: solda ad (altında isteğe bağlı açıklama), sağda değer.
class ReportLine extends StatelessWidget {
  const ReportLine({
    super.key,
    this.leading,
    required this.label,
    this.detail,
    required this.value,
    this.bold = false,
    this.struck = false,
    this.valueColor,
  });

  final Widget? leading;
  final String label;
  final String? detail;
  final String value;
  final bool bold;

  /// Değerin üstü çizilir: toplama girmeyen (iade, iptal) tutar.
  final bool struck;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(children: [
        if (leading != null) ...[leading!, const SizedBox(width: 12)],
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.w400)),
            if (detail != null) Text(detail!, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
          ]),
        ),
        const SizedBox(width: 12),
        Text(
          value,
          style: TextStyle(
            fontWeight: bold ? FontWeight.w700 : FontWeight.w600,
            color: valueColor,
            decoration: struck ? TextDecoration.lineThrough : null,
          ),
        ),
      ]),
    );
  }
}

/// Ödeme türleri satırları. [unpaidDetail], ödenmemiş tutarın altındaki açıklamadır.
class PaymentLines extends StatelessWidget {
  const PaymentLines(this.payments, {super.key, this.unpaidDetail});

  final PaymentBreakdown payments;
  final String? unpaidDetail;

  @override
  Widget build(BuildContext context) {
    Widget row(IconData icon, String label, double amount, {Color color = AppColors.accent, String? detail}) =>
        ReportLine(
          leading: Icon(icon, size: 18, color: color),
          label: label,
          detail: detail,
          value: formatMoney(amount),
        );
    return Column(children: [
      row(Icons.payments_outlined, 'Nakit', payments.cash),
      row(Icons.credit_card, 'Kart', payments.card),
      row(Icons.restaurant_menu, 'Yemek kartı', payments.mealCard),
      row(Icons.language, 'Online (platform)', payments.online),
      if (payments.unpaid != 0)
        row(Icons.hourglass_bottom, 'Henüz ödenmedi', payments.unpaid, color: AppColors.kitchen, detail: unpaidDetail),
    ]);
  }
}

/// Uzun listenin ilk [limit] satırı; kalanı "Tümünü göster" ile açılır.
class LimitedList extends StatefulWidget {
  const LimitedList({super.key, required this.children, this.limit = 5});

  final List<Widget> children;
  final int limit;

  @override
  State<LimitedList> createState() => _LimitedListState();
}

class _LimitedListState extends State<LimitedList> {
  bool _all = false;

  @override
  Widget build(BuildContext context) {
    final count = widget.children.length;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      ...widget.children.take(_all ? count : widget.limit),
      if (count > widget.limit)
        TextButton(
          onPressed: () => setState(() => _all = !_all),
          child: Text(_all ? 'Daha az göster' : 'Tümünü göster ($count)'),
        ),
    ]);
  }
}

/// Dönem seçimi: Bugün / Son 7 gün / Son 30 gün.
class PeriodChips extends StatelessWidget {
  const PeriodChips({super.key, required this.selected, required this.onSelect});

  final ReportPeriod selected;
  final ValueChanged<ReportPeriod> onSelect;

  @override
  Widget build(BuildContext context) {
    return Wrap(spacing: 8, children: [
      for (final period in ReportPeriod.values)
        ChoiceChip(
          label: Text(period.label),
          selected: selected == period,
          onSelected: (_) => onSelect(period),
          selectedColor: AppColors.brandBright,
          labelStyle: TextStyle(
            color: selected == period ? Colors.white : AppColors.text,
            fontWeight: FontWeight.w600,
          ),
          showCheckmark: false,
        ),
    ]);
  }
}

/// En çok satan / çıkan yemekler: sıra, ad, porsiyon.
class TopProductLines extends StatelessWidget {
  const TopProductLines(this.products, {super.key});

  final List<TopProduct> products;

  @override
  Widget build(BuildContext context) {
    return Column(children: [
      for (final (i, product) in products.indexed)
        ReportLine(
          leading: SizedBox(
            width: 18,
            child: Text('${i + 1}', style: const TextStyle(color: AppColors.accent, fontWeight: FontWeight.w700)),
          ),
          label: product.name,
          value: '${product.portions} porsiyon',
        ),
    ]);
  }
}

/// Gün seçimi: önceki / sonraki gün okları, ortada tarih. [today] sunucudan gelen iş günüdür; ilerisine gidilmez.
class DayBar extends StatelessWidget {
  const DayBar({super.key, required this.day, required this.today, required this.onSelect, required this.onPick});

  /// İlk cevap gelene kadar null.
  final DateTime? day;
  final DateTime? today;
  final ValueChanged<DateTime> onSelect;

  /// Tarihe dokununca.
  final VoidCallback onPick;

  @override
  Widget build(BuildContext context) {
    final day = this.day, today = this.today;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: Row(children: [
        IconButton(
          tooltip: 'Önceki gün',
          onPressed: day == null ? null : () => onSelect(DateTime(day.year, day.month, day.day - 1)),
          icon: const Icon(Icons.chevron_left),
        ),
        Expanded(
          child: Semantics(
            button: true,
            hint: 'Gün seçimini açar',
            child: InkWell(
              onTap: day == null ? null : onPick,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Column(children: [
                  Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    const Icon(Icons.calendar_month_outlined, size: 18, color: AppColors.accent),
                    const SizedBox(width: 8),
                    Flexible(
                      child: Text(
                        day == null ? 'Bugün' : formatDate(day),
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ]),
                  Text(
                    day == null ? ' ' : '${day == today ? 'Bugün · ' : ''}${formatWeekday(day)}',
                    style: const TextStyle(color: AppColors.muted, fontSize: 13),
                  ),
                ]),
              ),
            ),
          ),
        ),
        IconButton(
          tooltip: 'Sonraki gün',
          onPressed: day != null && today != null && day.isBefore(today)
              ? () => onSelect(DateTime(day.year, day.month, day.day + 1))
              : null,
          icon: const Icon(Icons.chevron_right),
        ),
      ]),
    );
  }
}

/// Kasa farkının gösterimi: tuttuysa yeşil, eksikse kırmızı, fazlaysa turuncu; simge ve yazıyla birlikte.
({Color color, IconData icon, String text}) cashDifference(double difference) {
  if (difference.abs() < 0.01) return (color: AppColors.ready, icon: Icons.check_circle_outline, text: 'Kasa tuttu');
  return difference < 0
      ? (color: AppColors.danger, icon: Icons.error_outline, text: '${formatMoney(-difference)} eksik')
      : (color: AppColors.kitchen, icon: Icons.add_circle_outline, text: '${formatMoney(difference)} fazla');
}

/// Tek serili çubuk grafik. Seçili çubuk (başta en yüksek olan) vurgulanır, tutarı altta yazıyla verilir;
/// başka bir çubuğa dokununca o seçilir. Değeri olmayan (ör. henüz başlamamış) dilimin çubuğu çizilmez.
class ReportBarChart extends StatefulWidget {
  const ReportBarChart({
    super.key,
    required this.points,
    required this.shortLabel,
    this.formatValue = formatMoney,
    this.missingText = 'henüz başlamadı',
    this.emptyText = 'Henüz satış yok.',
  });

  final List<ChartPoint> points;

  /// Çubuğun altına sığan kısa etiket (ör. "14:00-16:00" → "14").
  final String Function(String label) shortLabel;
  final String Function(double value) formatValue;

  /// Değeri olmayan dilim seçilince yazılır.
  final String missingText;
  final String emptyText;

  @override
  State<ReportBarChart> createState() => _ReportBarChartState();
}

class _ReportBarChartState extends State<ReportBarChart> {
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
    if (max <= 0) return Text(widget.emptyText, style: const TextStyle(color: AppColors.muted));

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
              text: _valueText(value),
              style: const TextStyle(color: AppColors.accent, fontWeight: FontWeight.w700),
            ),
          ]),
          style: const TextStyle(color: AppColors.muted, fontSize: 13),
        ),
      ],
    );
  }

  String _valueText(double? value) => value == null ? widget.missingText : widget.formatValue(value);

  Widget _bar(int index, double max, bool selected) {
    final point = widget.points[index];
    final value = point.value;
    // Çok çubuk ya da büyük yazı: etiketler birbirine girmesin, birer atlansın
    final crowded = MediaQuery.textScalerOf(context).scale(widget.points.length.toDouble()) > 14;
    return Semantics(
      button: true,
      selected: selected,
      label: '${point.label}: ${_valueText(value)}',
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
                      margin: EdgeInsets.symmetric(horizontal: crowded ? 2 : 4),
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
            crowded && index.isOdd ? '' : widget.shortLabel(point.label),
            maxLines: 1,
            softWrap: false,
            overflow: crowded ? TextOverflow.visible : TextOverflow.clip,
            style: TextStyle(fontSize: 12, color: selected ? AppColors.text : AppColors.muted),
          ),
        ]),
      ),
    );
  }
}
