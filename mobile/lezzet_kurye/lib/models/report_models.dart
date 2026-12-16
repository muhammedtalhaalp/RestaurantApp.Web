// Admin rapor ekranlarının modelleri. Sunucu karşılıkları: Admin/GetFinancialData, Admin/GetChannelReport.
// Toplamlar ve ortalamalar sunucudan gelir; burada yalnız tipli nesneye çevrilir (FIN-06).

double _toDouble(Object? value) => value == null ? 0 : (value as num).toDouble();
int _toInt(Object? value) => value == null ? 0 : (value as num).toInt();

/// Ciro ekranındaki dönem seçimi. Sunucunun iki action'ı dönemi farklı adlarla bekler.
enum ReportPeriod {
  today('Bugün', financialKey: 'daily', channelKey: 'today'),
  week('Son 7 gün', financialKey: 'weekly', channelKey: 'week'),
  month('Son 30 gün', financialKey: 'monthly', channelKey: 'month');

  const ReportPeriod(this.label, {required this.financialKey, required this.channelKey});

  final String label;
  final String financialKey;
  final String channelKey;
}

/// Bir değer ve dünün aynı saatine kadarki karşılığı.
class ComparedValue {
  const ComparedValue(this.current, this.previous);

  final double current;
  final double previous;

  /// Yüzde değişim; dün bu saatte veri yoksa null (web'deki LzCharts.delta ile aynı gösterim kuralı).
  double? get changePercent => previous == 0 ? null : (current - previous) / previous * 100;
}

/// Grafikteki bir çubuk. [value] null ise o dilim henüz başlamamıştır.
class ChartPoint {
  const ChartPoint(this.label, this.value);

  final String label;
  final double? value;
}

class TopProduct {
  const TopProduct(this.name, this.portions);

  final String name;
  final int portions;
}

/// Admin/GetFinancialData: bugünün özeti (döneme bağlı değildir), dönemin grafiği ve son 30 günün en çok satanları.
class FinancialSummary {
  FinancialSummary({
    required this.revenue,
    required this.orderCount,
    required this.averageTicket,
    required this.chart,
    required this.topProducts,
  });

  factory FinancialSummary.fromJson(Map<String, dynamic> json) {
    final before = json['comparison'] as Map<String, dynamic>? ?? const {};
    return FinancialSummary(
      revenue: ComparedValue(_toDouble(json['todayRevenue']), _toDouble(before['revenue'])),
      orderCount: ComparedValue(_toDouble(json['todayOrderCount']), _toDouble(before['orderCount'])),
      averageTicket: ComparedValue(_toDouble(json['avgOrderAmount']), _toDouble(before['avgOrderAmount'])),
      chart: _points(json['revenueChart'], (label, value) => ChartPoint(label, (value as num?)?.toDouble())),
      topProducts: _points(json['topProductsChart'], (label, value) => TopProduct(label, _toInt(value))),
    );
  }

  final ComparedValue revenue;
  final ComparedValue orderCount;
  final ComparedValue averageTicket;
  final List<ChartPoint> chart;
  final List<TopProduct> topProducts;

  /// Sunucu grafikleri iki ayrı dizi olarak döner: { labels: [...], data: [...] }
  static List<T> _points<T>(Object? chart, T Function(String label, Object? value) build) {
    final map = chart as Map<String, dynamic>? ?? const {};
    final labels = map['labels'] as List? ?? const [];
    final data = map['data'] as List? ?? const [];
    return [for (var i = 0; i < labels.length && i < data.length; i++) build('${labels[i]}', data[i])];
  }
}

class ChannelRow {
  ChannelRow({
    required this.channel,
    required this.label,
    required this.isPlatform,
    required this.orderCount,
    required this.gross,
    required this.commission,
    required this.net,
  });

  factory ChannelRow.fromJson(Map<String, dynamic> json) => ChannelRow(
        channel: json['channel'] as String? ?? '',
        label: json['label'] as String? ?? '',
        isPlatform: json['isPlatform'] == true,
        orderCount: _toInt(json['orderCount']),
        gross: _toDouble(json['gross']),
        commission: _toDouble(json['commission']),
        net: _toDouble(json['net']),
      );

  final String channel;
  final String label;
  final bool isPlatform;
  final int orderCount;
  final double gross;
  final double commission;
  final double net;

  bool get isDineIn => channel == 'Masa';
}

/// Siparişlerin ödeme türlerine dağılımı; toplamı dönemin cirosuna eşittir.
class PaymentBreakdown {
  PaymentBreakdown({
    required this.cash,
    required this.card,
    required this.mealCard,
    required this.online,
    required this.unpaid,
  });

  factory PaymentBreakdown.fromJson(Map<String, dynamic> json) => PaymentBreakdown(
        cash: _toDouble(json['cash']),
        card: _toDouble(json['card']),
        mealCard: _toDouble(json['mealCard']),
        online: _toDouble(json['online']),
        unpaid: _toDouble(json['unpaid']),
      );

  final double cash;
  final double card;
  final double mealCard;

  /// Platformun tahsil ettiği, kasaya girmeyen tutar.
  final double online;

  /// Açık hesaplarda kalan tutar.
  final double unpaid;
}

/// Admin/GetChannelReport: seçilen dönemin toplamı, ödeme türleri ve kanalları.
class ChannelReport {
  ChannelReport({
    required this.orderCount,
    required this.gross,
    required this.commission,
    required this.net,
    required this.averageTicket,
    required this.payments,
    required this.rows,
  });

  factory ChannelReport.fromJson(Map<String, dynamic> json) {
    final totals = json['totals'] as Map<String, dynamic>;
    return ChannelReport(
      orderCount: _toInt(totals['orderCount']),
      gross: _toDouble(totals['gross']),
      commission: _toDouble(totals['commission']),
      net: _toDouble(totals['net']),
      averageTicket: _toDouble(totals['averageTicket']),
      payments: PaymentBreakdown.fromJson(json['payments'] as Map<String, dynamic>),
      rows: (json['rows'] as List).map((e) => ChannelRow.fromJson(e as Map<String, dynamic>)).toList(),
    );
  }

  final int orderCount;
  final double gross;
  final double commission;
  final double net;
  final double averageTicket;
  final PaymentBreakdown payments;
  final List<ChannelRow> rows;
}

/// Ciro ekranının bir dönem için gösterdiği her şey.
class RevenueReport {
  RevenueReport({required this.period, required this.summary, required this.channels});

  final ReportPeriod period;
  final FinancialSummary summary;
  final ChannelReport channels;
}
