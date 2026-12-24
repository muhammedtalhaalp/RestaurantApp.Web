// PDD kaydı: 2026-12-20-01 (docs/prompts)
import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../models/report_models.dart';
import '../../services/report_service.dart';
import '../../widgets/feedback.dart';
import '../../widgets/report_widgets.dart';

/// Satış tahmini: beklenen porsiyon ve ciro, ürünler, güvenilirlik ve malzeme ihtiyacı.
/// Web karşılığı: "Satış Tahmini". Tahmin sunucudaki araçla hazırlanır; ekran yalnız son tahmini gösterir.
class ForecastScreen extends StatefulWidget {
  const ForecastScreen({super.key});

  @override
  State<ForecastScreen> createState() => _ForecastScreenState();
}

class _ForecastScreenState extends State<ForecastScreen> {
  final _service = ReportService();

  SalesForecast? _forecast;
  bool _loaded = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final forecast = await _service.fetchForecast();
      if (!mounted) return;
      setState(() {
        _forecast = forecast;
        _loaded = true;
        _error = null;
      });
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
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
          title: const Text('Satış Tahmini', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 19)),
        ),
        body: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            children: _content(),
          ),
        ),
      ),
    );
  }

  List<Widget> _content() {
    if (!_loaded) {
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
    final forecast = _forecast;
    return [
      if (_error != null) ...[ConnectionWarning(message: _error!), gap],
      if (forecast == null)
        const EmptyCard(
          icon: Icons.trending_up,
          title: 'Henüz tahmin yok.',
          subtitle: 'Tahmin programı her gün geçmiş satışlarınıza bakıp ertesi günü hesaplar. '
              'İlk tahmin hazırlanınca burada görünecek.',
        )
      else if (forecast.products.isEmpty)
        EmptyCard(
          icon: Icons.hourglass_bottom,
          title: 'Tahmin için biraz daha satış gerekiyor.',
          subtitle: forecast.historyDays < 7
              ? 'Şu an ${forecast.historyDays} günlük satış var. En az bir haftalık satış olunca ilk tahminler görünür.'
              : '${forecast.historyDays} günlük satış var ama son günlerde satış olmadığı için '
                  '${formatDate(forecast.date)} günü tahmin edilemedi.',
        )
      else
        ..._report(forecast, gap),
    ];
  }

  List<Widget> _report(SalesForecast forecast, Widget gap) {
    final expected = forecast.products.where((p) => p.quantity > 0);
    final food = expected.where((p) => !p.byPiece).toList();
    final pieces = expected.where((p) => p.byPiece).toList();
    final none = forecast.products.length - expected.length;

    return [
      if (forecast.isStale) ...[
        _Notice('Bu tahmin eski: en son ${formatDate(forecast.date)} için hesaplandı. Yenisi hazırlanınca burada görünecek.'),
        gap,
      ],
      StatTile(
        label: _dayLabel(forecast),
        value: 'Yaklaşık ${forecast.portions} porsiyon',
        note: forecast.pieces > 0 ? 'Ayrıca yaklaşık ${forecast.pieces} adet içecek ve paketli ürün' : null,
        large: true,
      ),
      gap,
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          child: StatTile(label: 'Tahmini ciro', value: formatMoney(forecast.revenue), note: 'İçecekler dahil'),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: StatTile(
            label: 'Geçen hafta aynı gün',
            value: '${forecast.lastWeekPortions} porsiyon',
            note: 'Gerçekleşen satış',
          ),
        ),
      ]),
      const SizedBox(height: 8),
      const Text('Geçmiş satışlarınıza bakılarak hesaplandı. Kesin değildir, hazırlık yaparken yol gösterir.',
          style: TextStyle(color: AppColors.muted, fontSize: 12)),
      if (food.isNotEmpty) ...[
        gap,
        _products('Yemekler', Icons.restaurant, food, 'porsiyon', 10),
      ],
      if (pieces.isNotEmpty) ...[
        gap,
        _products('İçecek ve paketli ürünler', Icons.local_drink_outlined, pieces, 'adet', 5),
      ],
      if (none > 0) ...[
        const SizedBox(height: 8),
        Text('$none üründen satış beklenmiyor.', style: const TextStyle(color: AppColors.muted, fontSize: 12)),
      ],
      gap,
      _TrustSection(forecast),
      gap,
      _ingredients(forecast),
    ];
  }

  /// "Yarın · 21.12.2026 Pazartesi"; bugün ya da yarın değilse yalnız tarih.
  String _dayLabel(SalesForecast forecast) {
    final date = forecast.date, today = forecast.today;
    final word = date == today
        ? 'Bugün · '
        : date == DateTime(today.year, today.month, today.day + 1)
            ? 'Yarın · '
            : '';
    return '$word${formatDate(date)} ${formatWeekday(date)}';
  }

  Widget _products(String title, IconData icon, List<ForecastProduct> products, String unit, int limit) {
    return ReportSection(
      icon: icon,
      title: title,
      subtitle: 'Beklenen satış, çoktan aza',
      child: LimitedList(limit: limit, children: [
        for (final p in products)
          ReportLine(
            label: p.name,
            detail: 'Geçen hafta ${p.lastWeek}${p.isAvailable ? '' : ' · şu an satışta değil'}',
            value: '${p.quantity} $unit',
          ),
      ]),
    );
  }

  Widget _ingredients(SalesForecast forecast) {
    return ReportSection(
      icon: Icons.shopping_basket_outlined,
      title: 'Malzeme ihtiyacı',
      subtitle: forecast.ingredients.isEmpty
          ? null
          : forecast.recipeProductCount >= forecast.products.length
              ? 'Bütün ürünler için, fire dahil'
              : 'Fire dahil; ${forecast.products.length} üründen yalnız maliyet kartı olan '
                  '${forecast.recipeProductCount} ürün için',
      child: forecast.ingredients.isEmpty
          ? const Text(
              'Malzemeler maliyet kartlarından hesaplanır. Webdeki Maliyet Hesaplama sayfasında ürünlere kart ekleyince '
              'burada listelenir.',
              style: TextStyle(color: AppColors.muted),
            )
          : LimitedList(limit: 8, children: [
              for (final n in forecast.ingredients)
                ReportLine(
                  label: n.name,
                  detail: 'Yaklaşık ${formatMoney(n.cost)}',
                  value: formatAmount(n.quantity, n.unit),
                ),
            ]),
    );
  }
}

/// Tahminin geçmişte ne kadar tuttuğu, sade cümlelerle.
class _TrustSection extends StatelessWidget {
  const _TrustSection(this.forecast);

  final SalesForecast forecast;

  @override
  Widget build(BuildContext context) {
    final trust = forecast.trust;
    const muted = TextStyle(color: AppColors.muted, fontSize: 13);
    if (trust == null) {
      return ReportSection(
        icon: Icons.verified_outlined,
        title: 'Tahmin ne kadar güvenilir?',
        child: Text(
          'Henüz ölçülemedi. Bunun için en az 21 günlük satış gerekiyor; şu an ${forecast.historyDays} gün var. '
          'O zamana kadar sayıları kabaca bir fikir olarak kullanın.',
          style: muted,
        ),
      );
    }

    final (color, icon) = switch (trust.key) {
      'high' => (AppColors.ready, Icons.check_circle_outline),
      'mid' => (AppColors.kitchen, Icons.info_outline),
      _ => (AppColors.danger, Icons.error_outline),
    };
    final dayError = trust.dayError, dayAverage = trust.dayAverage;
    final pieceError = trust.pieceError, pieceAverage = trust.pieceAverage;
    return ReportSection(
      icon: Icons.verified_outlined,
      title: 'Tahmin ne kadar güvenilir?',
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Icon(icon, color: color, size: 20),
          const SizedBox(width: 8),
          Text(trust.label, style: TextStyle(color: color, fontSize: 18, fontWeight: FontWeight.w700)),
        ]),
        if (dayError != null && dayAverage != null) ...[
          const SizedBox(height: 8),
          Text(
            'Son ${trust.testDays} günde denendiğinde günün toplamı ortalama ${dayError.round()} porsiyon şaştı. '
            'Bu günlerde ortalama ${dayAverage.round()} porsiyon satıldı, yani sapma yaklaşık '
            '%${(trust.ratio * 100).round()}.',
          ),
        ],
        if (pieceError != null && pieceAverage != null) ...[
          const SizedBox(height: 8),
          Text(
            'İçecek ve paketli ürünlerde sapma ${pieceError.round()} adet (günde ortalama ${pieceAverage.round()} adet satıldı).',
            style: muted,
          ),
        ],
        const SizedBox(height: 8),
        const Text('Tek tek ürünlerde sapma oranı daha yüksektir. Satış geçmişi uzadıkça tahmin iyileşir.', style: muted),
      ]),
    );
  }
}

class _Notice extends StatelessWidget {
  const _Notice(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: AppColors.tint(AppColors.kitchen, 0.12), borderRadius: BorderRadius.circular(12)),
      child: Row(children: [
        const Icon(Icons.history, color: AppColors.kitchen, size: 20),
        const SizedBox(width: 10),
        Expanded(child: Text(text, style: const TextStyle(color: AppColors.kitchen, fontSize: 13))),
      ]),
    );
  }
}
