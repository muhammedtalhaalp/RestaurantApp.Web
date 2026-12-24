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

/// Ayın günlerini alt sayfada açar; seçilen günü döner, vazgeçilirse null.
Future<DateTime?> showMonthDays(BuildContext context, {required DateTime selected, required DateTime today}) {
  return showModalBottomSheet<DateTime>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => FractionallySizedBox(
      heightFactor: 0.8,
      // useSafeArea altı korumaz; liste telefonun alt tuşlarının altında kalmasın
      child: SafeArea(top: false, child: _MonthDays(selected: selected, today: today)),
    ),
  );
}

class _MonthDays extends StatefulWidget {
  const _MonthDays({required this.selected, required this.today});

  final DateTime selected;
  final DateTime today;

  @override
  State<_MonthDays> createState() => _MonthDaysState();
}

class _MonthDaysState extends State<_MonthDays> {
  final _service = ReportService();

  late DateTime _month = DateTime(widget.selected.year, widget.selected.month);
  MonthSummary? _summary;
  String? _error;

  /// Son isteğin numarası: ay hızlı değişince geç gelen eski cevap yok sayılır.
  int _request = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final request = ++_request;
    try {
      final summary = await _service.fetchMonth(_month);
      if (!mounted || request != _request) return;
      setState(() => _summary = summary);
    } on UnauthorizedException catch (e) {
      if (mounted && request == _request) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted && request == _request) setState(() => _error = e.message);
    }
  }

  void _show(DateTime month) {
    setState(() {
      _month = month;
      _summary = null;
      _error = null;
    });
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final summary = _summary;
    final isLast = !_month.isBefore(DateTime(widget.today.year, widget.today.month));
    return Column(children: [
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8),
        child: Row(children: [
          IconButton(
            tooltip: 'Önceki ay',
            onPressed: () => _show(DateTime(_month.year, _month.month - 1)),
            icon: const Icon(Icons.chevron_left),
          ),
          Expanded(
            child: Column(children: [
              Text(
                MaterialLocalizations.of(context).formatMonthYear(_month),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
              ),
              Text(
                summary == null ? ' ' : 'Toplam satış ${formatMoney(summary.totalSales)}',
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.muted, fontSize: 13),
              ),
            ]),
          ),
          IconButton(
            tooltip: 'Sonraki ay',
            onPressed: isLast ? null : () => _show(DateTime(_month.year, _month.month + 1)),
            icon: const Icon(Icons.chevron_right),
          ),
        ]),
      ),
      const SizedBox(height: 8),
      Expanded(child: _list(summary)),
    ]);
  }

  Widget _list(MonthSummary? summary) {
    if (summary == null) {
      if (_error == null) return const Center(child: CircularProgressIndicator());
      return ListView(padding: const EdgeInsets.all(16), children: [
        EmptyCard(
          icon: Icons.cloud_off,
          title: _error!,
          action: OutlinedButton(onPressed: () => _show(_month), child: const Text('Tekrar Dene')),
        ),
      ]);
    }
    // Satışı da kapanışı da olmayan geçmiş günler listeyi uzatmasın (web'deki gibi)
    final days = summary.days.where((d) => d.orderCount > 0 || d.closed || d.isOpen).toList();
    if (days.isEmpty) {
      return ListView(padding: const EdgeInsets.all(16), children: const [
        EmptyCard(icon: Icons.event_busy_outlined, title: 'Bu ayda satış yok.'),
      ]);
    }
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(8, 0, 8, 16),
      itemCount: days.length,
      separatorBuilder: (_, _) => const Divider(height: 1, indent: 16, endIndent: 16),
      itemBuilder: (_, i) => _dayTile(days[i]),
    );
  }

  Widget _dayTile(MonthDay day) {
    final difference = cashDifference(day.difference);
    final (color, icon, text) = day.closed
        ? (difference.color, difference.icon, difference.text)
        : day.isOpen
            ? (AppColors.accent, Icons.lock_open, 'Gün açık')
            : (AppColors.kitchen, Icons.lock_open, 'Kapatılmadı');
    final selected = day.date == widget.selected;
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? AppColors.tint(AppColors.accent) : Colors.transparent,
        borderRadius: BorderRadius.circular(14),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => Navigator.of(context).pop(day.date),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${day.date.day} ${formatWeekday(day.date)}', style: const TextStyle(fontWeight: FontWeight.w600)),
                  Row(children: [
                    Icon(icon, size: 16, color: color),
                    const SizedBox(width: 6),
                    Expanded(child: Text(text, style: TextStyle(color: color, fontSize: 13))),
                  ]),
                ]),
              ),
              const SizedBox(width: 12),
              Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Text(formatMoney(day.grossSales), style: const TextStyle(fontWeight: FontWeight.w700)),
                Text('${day.orderCount} sipariş', style: const TextStyle(color: AppColors.muted, fontSize: 13)),
              ]),
            ]),
          ),
        ),
      ),
    );
  }
}
