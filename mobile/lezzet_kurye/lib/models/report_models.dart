// PDD kaydı: 2026-12-16-01 (docs/prompts)
// Değiştiren kayıtlar: 2026-12-17-01, 2026-12-19-01, 2026-12-20-01
// Admin rapor ekranlarının modelleri. Sunucu karşılıkları: Admin/GetFinancialData, Admin/GetChannelReport,
// DailyReport/GetReport, DailyReport/GetMonth, Kitchen/GetKitchenPerformanceData, Admin/GetKitchenReportByDate,
// Forecast/GetLatest.
// Toplamlar ve ortalamalar sunucudan gelir; burada yalnız tipli nesneye çevrilir (FIN-06).

double _toDouble(Object? value) => value == null ? 0 : (value as num).toDouble();
int _toInt(Object? value) => value == null ? 0 : (value as num).toInt();

/// Ciro ve mutfak performansındaki dönem seçimi. GetFinancialData dönemi diğer action'lardan farklı adlarla bekler.
enum ReportPeriod {
  today('Bugün', financialKey: 'daily', rangeKey: 'today'),
  week('Son 7 gün', financialKey: 'weekly', rangeKey: 'week'),
  month('Son 30 gün', financialKey: 'monthly', rangeKey: 'month');

  const ReportPeriod(this.label, {required this.financialKey, required this.rangeKey});

  final String label;
  final String financialKey;
  final String rangeKey;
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

/// Gün sonu raporunun kapsadığı aralığın türü (sunucudaki DailyReportController.Period.Kind).
enum DayPeriodKind {
  /// Kapanışta saklanan aralık.
  closed,

  /// Her gün aynı saatte biten gün.
  fixed,

  /// Son kapanıştan şu ana kadar süren açık gün.
  open,

  /// Kasası kapatılmamış geçmiş gün: takvim günü gösterilir.
  calendar;

  static DayPeriodKind parse(String? value) => switch (value) {
        'kapanis' => closed,
        'sabit' => fixed,
        'acik' => open,
        _ => calendar,
      };
}

/// Kasa kapanış kaydı. Tarihler sunucudan "16.12.2026 23:04" biçiminde hazır gelir.
class DayClosing {
  DayClosing({
    required this.openingCash,
    required this.expectedCash,
    required this.countedCash,
    required this.difference,
    required this.note,
    required this.closedBy,
    required this.closedAt,
    required this.updatedAt,
    required this.liveExpectedCash,
    required this.changedSinceClose,
  });

  factory DayClosing.fromJson(Map<String, dynamic> json) => DayClosing(
        openingCash: _toDouble(json['openingCash']),
        expectedCash: _toDouble(json['expectedCash']),
        countedCash: _toDouble(json['countedCash']),
        difference: _toDouble(json['difference']),
        note: json['note'] as String?,
        closedBy: json['closedBy'] as String? ?? '-',
        closedAt: json['closedAt'] as String? ?? '',
        updatedAt: json['updatedAt'] as String?,
        liveExpectedCash: _toDouble(json['liveExpectedCash']),
        changedSinceClose: json['changedSinceClose'] == true,
      );

  final double openingCash;

  /// Kapanış anında olması gereken nakit; [difference] buna göredir.
  final double expectedCash;
  final double countedCash;
  final double difference;
  final String? note;
  final String closedBy;
  final String closedAt;

  /// Kapanış sonradan düzeltildiyse zamanı.
  final String? updatedAt;

  /// Siparişlerin şimdiki hâline göre olması gereken nakit.
  final double liveExpectedCash;
  final bool changedSinceClose;
}

/// İade edilen ürün ya da iptal edilen sipariş.
class DayLossItem {
  DayLossItem({required this.orderId, required this.title, required this.reason, required this.amount});

  final int orderId;
  final String title;
  final String? reason;
  final double amount;
}

/// DailyReport/GetReport: bir günün raporu. Kasa hesabı ve günün sınırları sunucudadır.
class DayReport {
  DayReport({
    required this.date,
    required this.today,
    required this.periodKind,
    required this.periodStart,
    required this.periodEnd,
    required this.isOpen,
    required this.grossSales,
    required this.orderCount,
    required this.averageTicket,
    required this.tableOrders,
    required this.deliveryOrders,
    required this.openOrders,
    required this.payments,
    required this.counterCash,
    required this.courierSettledCash,
    required this.courierPendingCash,
    required this.courierPendingCount,
    required this.expectedWithoutOpening,
    required this.returnAmount,
    required this.returns,
    required this.cancellationAmount,
    required this.cancellations,
    required this.discountTotal,
    required this.complimentaryTotal,
    required this.closing,
  });

  factory DayReport.fromJson(Map<String, dynamic> json) {
    Map<String, dynamic> part(String key) => json[key] as Map<String, dynamic>;
    List<DayLossItem> items(String key, String Function(Map<String, dynamic>) title) => [
          for (final item in (part(key)['items'] as List).cast<Map<String, dynamic>>())
            DayLossItem(
              orderId: _toInt(item['orderId']),
              title: title(item),
              reason: item['reason'] as String?,
              amount: _toDouble(item['amount']),
            ),
        ];

    final period = part('period'), summary = part('summary'), drawer = part('cashDrawer'), actions = part('actions');
    final end = period['end'] as String?;
    final closing = json['closing'] as Map<String, dynamic>?;
    return DayReport(
      date: DateTime.parse(json['date'] as String),
      today: DateTime.parse(json['today'] as String),
      periodKind: DayPeriodKind.parse(period['kind'] as String?),
      periodStart: DateTime.parse(period['start'] as String),
      periodEnd: end == null ? null : DateTime.parse(end),
      isOpen: period['isOpen'] == true,
      grossSales: _toDouble(summary['grossSales']),
      orderCount: _toInt(summary['orderCount']),
      averageTicket: _toDouble(summary['averageTicket']),
      tableOrders: _toInt(summary['tableOrders']),
      deliveryOrders: _toInt(summary['deliveryOrders']),
      openOrders: _toInt(summary['openOrders']),
      payments: PaymentBreakdown.fromJson(part('payments')),
      counterCash: _toDouble(drawer['counterCash']),
      courierSettledCash: _toDouble(drawer['courierSettledCash']),
      courierPendingCash: _toDouble(drawer['courierPendingCash']),
      courierPendingCount: _toInt(drawer['courierPendingCount']),
      expectedWithoutOpening: _toDouble(drawer['expectedWithoutOpening']),
      returnAmount: _toDouble(part('returns')['amount']),
      returns: items('returns', (item) => '${_toInt(item['quantity'])}× ${item['product'] ?? 'Ürün'}'),
      cancellationAmount: _toDouble(part('cancellations')['amount']),
      cancellations: items('cancellations', (item) => '${item['type']} · ${item['time']}'),
      discountTotal: _toDouble(actions['discountTotal']),
      complimentaryTotal: _toDouble(actions['complimentaryTotal']),
      closing: closing == null ? null : DayClosing.fromJson(closing),
    );
  }

  final DateTime date;

  /// Restoranın şu anki iş günü: gün sonu ayarına göre telefonun tarihinden farklı olabilir.
  final DateTime today;
  final DayPeriodKind periodKind;
  final DateTime periodStart;

  /// Açık günde null (şu ana kadar).
  final DateTime? periodEnd;
  final bool isOpen;
  final double grossSales;
  final int orderCount;
  final double averageTicket;
  final int tableOrders;
  final int deliveryOrders;
  final int openOrders;
  final PaymentBreakdown payments;
  final double counterCash;
  final double courierSettledCash;

  /// Kuryenin henüz teslim etmediği nakit; kasada değildir.
  final double courierPendingCash;
  final int courierPendingCount;
  final double expectedWithoutOpening;
  final double returnAmount;
  final List<DayLossItem> returns;
  final double cancellationAmount;
  final List<DayLossItem> cancellations;
  final double discountTotal;
  final double complimentaryTotal;
  final DayClosing? closing;

  bool get hasOrders => orderCount > 0 || cancellations.isNotEmpty;
}

/// Ay listesindeki bir gün.
class MonthDay {
  MonthDay({
    required this.date,
    required this.orderCount,
    required this.grossSales,
    required this.closed,
    required this.isOpen,
    required this.difference,
  });

  factory MonthDay.fromJson(Map<String, dynamic> json) => MonthDay(
        date: DateTime.parse(json['date'] as String),
        orderCount: _toInt(json['orderCount']),
        grossSales: _toDouble(json['grossSales']),
        closed: json['closed'] == true,
        isOpen: json['isOpen'] == true,
        difference: _toDouble(json['difference']),
      );

  final DateTime date;
  final int orderCount;
  final double grossSales;
  final bool closed;
  final bool isOpen;
  final double difference;
}

/// DailyReport/GetMonth: ayın günleri (yeniden eskiye) ve toplam satışı.
class MonthSummary {
  MonthSummary({required this.days, required this.totalSales});

  factory MonthSummary.fromJson(Map<String, dynamic> json) => MonthSummary(
        days: (json['days'] as List).map((e) => MonthDay.fromJson(e as Map<String, dynamic>)).toList(),
        totalSales: _toDouble(json['totalSales']),
      );

  final List<MonthDay> days;
  final double totalSales;
}

/// Kitchen/GetKitchenPerformanceData: dönemin hazırlık süreleri. Süre siparişin açılışından mutfakta tamamen hazır
/// olmasına kadardır; ürün bazında süre tutulmaz.
class KitchenPerformance {
  KitchenPerformance({
    required this.orderCount,
    required this.portions,
    required this.averageMinutes,
    required this.delayedOrders,
    required this.onTimeRate,
    required this.hourly,
    required this.topProducts,
  });

  factory KitchenPerformance.fromJson(Map<String, dynamic> json) {
    final labels = json['chartLabels'] as List, times = json['chartAvgTimes'] as List;
    // Sunucu sipariş olmayan saati 0 döner: "0 dakikada hazırlandı" gibi görünmesin
    final hours = [
      for (var i = 0; i < labels.length; i++)
        ChartPoint('${labels[i]}', _toDouble(times[i]) > 0 ? _toDouble(times[i]) : null),
    ];
    final first = hours.indexWhere((h) => h.value != null);
    return KitchenPerformance(
      orderCount: _toInt(json['totalOrders']),
      portions: _toInt(json['totalPortions']),
      averageMinutes: _toDouble(json['avgPrepTimeMinutes']),
      delayedOrders: _toInt(json['delayedOrdersCount']),
      onTimeRate: _toDouble(json['onTimeSuccessRate']),
      hourly: first < 0 ? const [] : hours.sublist(first, hours.lastIndexWhere((h) => h.value != null) + 1),
      topProducts: [
        for (final p in (json['topProducts'] as List).cast<Map<String, dynamic>>())
          TopProduct(p['productName'] as String? ?? 'Ürün', _toInt(p['totalCount'])),
      ],
    );
  }

  final int orderCount;

  /// İçecek gibi adetle satılan ürünler sayılmaz.
  final int portions;
  final double averageMinutes;

  /// Hazırlanması 15 dakikayı geçen siparişler.
  final int delayedOrders;
  final double onTimeRate;

  /// İlk ve son siparişli saat arası; arada sipariş olmayan saatin değeri null.
  final List<ChartPoint> hourly;
  final List<TopProduct> topProducts;
}

class KitchenOrderItem {
  KitchenOrderItem({
    required this.name,
    required this.quantity,
    required this.unitPrice,
    required this.lineTotal,
    required this.isReturned,
    required this.returnReason,
  });

  factory KitchenOrderItem.fromJson(Map<String, dynamic> json) {
    final returned = json['isReturned'] == true;
    return KitchenOrderItem(
      name: json['productName'] as String? ?? 'Ürün',
      quantity: _toInt(json['quantity']),
      unitPrice: _toDouble(json['unitPrice']),
      lineTotal: _toDouble(json['totalLinePrice']),
      isReturned: returned,
      returnReason: returned ? json['returnReason'] as String? : null, // iade değilse alan mutfak durumunu tutar
    );
  }

  final String name;
  final int quantity;
  final double unitPrice;
  final double lineTotal;
  final bool isReturned;
  final String? returnReason;
}

/// Mutfak raporundaki bir sipariş. Saatler "14:05" biçimindedir; olmamış adım null.
class KitchenOrder {
  KitchenOrder({
    required this.orderId,
    required this.title,
    required this.isDelivery,
    required this.isCancelled,
    required this.cancelReason,
    required this.orderTime,
    required this.readyTime,
    required this.deliveredTime,
    required this.closedTime,
    required this.note,
    required this.amount,
    required this.items,
  });

  factory KitchenOrder.fromJson(Map<String, dynamic> json) {
    String? time(String key) => json[key] == '--:--' ? null : json[key] as String?;
    String? text(String key) {
      final value = (json[key] as String?)?.trim();
      return value == null || value.isEmpty ? null : value;
    }

    return KitchenOrder(
      orderId: _toInt(json['orderId']),
      title: text('title') ?? 'Sipariş',
      isDelivery: json['orderType'] == 'PaketServis',
      isCancelled: json['status'] == 'İptal',
      cancelReason: text('cancelReason'),
      orderTime: json['orderTime'] as String? ?? '',
      readyTime: time('readyTime'),
      deliveredTime: time('lastDeliveryTime'),
      closedTime: time('tableClosedTime'),
      note: text('orderNote'),
      amount: _toDouble(json['totalAmount']),
      items: [for (final i in json['items'] as List) KitchenOrderItem.fromJson(i as Map<String, dynamic>)],
    );
  }

  final int orderId;
  final String title;
  final bool isDelivery;
  final bool isCancelled;
  final String? cancelReason;
  final String orderTime;
  final String? readyTime;
  final String? deliveredTime;
  final String? closedTime;
  final String? note;
  final double amount;
  final List<KitchenOrderItem> items;

  bool get hasReturn => items.any((i) => i.isReturned);
}

/// Admin/GetKitchenReportByDate: takvim gününün siparişleri (yeniden eskiye). Özet iptalleri saymaz.
class KitchenDayReport {
  KitchenDayReport({
    required this.date,
    required this.today,
    required this.orderCount,
    required this.tableOrders,
    required this.deliveryOrders,
    required this.cancelledOrders,
    required this.totalAmount,
    required this.orders,
  });

  factory KitchenDayReport.fromJson(Map<String, dynamic> json) {
    final summary = json['summary'] as Map<String, dynamic>;
    return KitchenDayReport(
      date: DateTime.parse(json['date'] as String),
      today: DateTime.parse(json['today'] as String),
      orderCount: _toInt(summary['orderCount']),
      tableOrders: _toInt(summary['tableOrders']),
      deliveryOrders: _toInt(summary['deliveryOrders']),
      cancelledOrders: _toInt(summary['cancelledOrders']),
      totalAmount: _toDouble(summary['totalAmount']),
      orders: [for (final o in json['data'] as List) KitchenOrder.fromJson(o as Map<String, dynamic>)],
    );
  }

  final DateTime date;
  final DateTime today;
  final int orderCount;
  final int tableOrders;
  final int deliveryOrders;
  final int cancelledOrders;
  final double totalAmount;
  final List<KitchenOrder> orders;
}

/// Tahmindeki bir ürün. [byPiece] içecek ve paketli ürünlerdir: porsiyonla değil adetle sayılır.
class ForecastProduct {
  ForecastProduct({
    required this.name,
    required this.byPiece,
    required this.isAvailable,
    required this.quantity,
    required this.lastWeek,
  });

  factory ForecastProduct.fromJson(Map<String, dynamic> json) => ForecastProduct(
        name: json['name'] as String? ?? 'Ürün',
        byPiece: json['byPiece'] == true,
        isAvailable: json['isAvailable'] == true,
        quantity: _toInt(json['quantity']),
        lastWeek: _toInt(json['lastWeekActual']),
      );

  final String name;
  final bool byPiece;
  final bool isAvailable;
  final int quantity;

  /// Geçen haftanın aynı günü gerçekten satılan.
  final int lastWeek;
}

/// Tahminin geçmişte ne kadar tuttuğu.
class ForecastTrust {
  ForecastTrust({
    required this.key,
    required this.label,
    required this.ratio,
    required this.testDays,
    required this.dayError,
    required this.dayAverage,
    required this.pieceError,
    required this.pieceAverage,
  });

  factory ForecastTrust.fromJson(Map<String, dynamic> json) {
    double? optional(String name) => json[name] == null ? null : _toDouble(json[name]);
    return ForecastTrust(
      key: json['key'] as String? ?? 'low',
      label: json['label'] as String? ?? '',
      ratio: _toDouble(json['ratio']),
      testDays: _toInt(json['testDays']),
      dayError: optional('dayError'),
      dayAverage: optional('dayAverage'),
      pieceError: optional('pieceError'),
      pieceAverage: optional('pieceAverage'),
    );
  }

  /// `high`, `mid` ya da `low`.
  final String key;
  final String label;

  /// Günlük ortalama sapmanın günlük ortalama satışa oranı (0,12 = %12).
  final double ratio;
  final int testDays;

  /// Günün toplam porsiyonunda ortalama sapma ve ortalama satış; eski raporlarda yoktur.
  final double? dayError;
  final double? dayAverage;
  final double? pieceError;
  final double? pieceAverage;
}

/// Tahmin edilen satış için gereken malzeme; fire dahil, alış biriminde (kg, lt, adet).
class IngredientNeed {
  IngredientNeed({required this.name, required this.unit, required this.quantity, required this.cost});

  factory IngredientNeed.fromJson(Map<String, dynamic> json) => IngredientNeed(
        name: json['name'] as String? ?? 'Malzeme',
        unit: json['unit'] as String? ?? '',
        quantity: _toDouble(json['quantity']),
        cost: _toDouble(json['cost']),
      );

  final String name;
  final String unit;
  final double quantity;
  final double cost;
}

/// Forecast/GetLatest: sunucudaki son tahmin.
class SalesForecast {
  SalesForecast({
    required this.date,
    required this.today,
    required this.isStale,
    required this.historyDays,
    required this.portions,
    required this.pieces,
    required this.revenue,
    required this.lastWeekPortions,
    required this.products,
    required this.trust,
    required this.ingredients,
    required this.recipeProductCount,
  });

  factory SalesForecast.fromJson(Map<String, dynamic> json) {
    final summary = json['summary'] as Map<String, dynamic>;
    final trust = json['trust'] as Map<String, dynamic>?;
    return SalesForecast(
      date: DateTime.parse(json['forecastDate'] as String),
      today: DateTime.parse(json['today'] as String),
      isStale: json['isStale'] == true,
      historyDays: _toInt(json['historyDays']),
      portions: _toInt(summary['portions']),
      pieces: _toInt(summary['pieces']),
      revenue: _toDouble(summary['revenue']),
      lastWeekPortions: _toInt(summary['lastWeekPortions']),
      products: [
        for (final p in (json['forecasts'] as List).cast<Map<String, dynamic>>())
          if (p['quantity'] != null) ForecastProduct.fromJson(p), // hiçbir yöntemin tahmini yoksa null gelir
      ],
      trust: trust == null ? null : ForecastTrust.fromJson(trust),
      ingredients: [
        for (final n in (json['ingredientNeeds'] as List).cast<Map<String, dynamic>>()) IngredientNeed.fromJson(n),
      ],
      recipeProductCount: _toInt(json['recipeProductCount']),
    );
  }

  final DateTime date;

  /// Sunucunun bugünü: "Bugün" / "Yarın" telefonun saatine göre değil buna göre yazılır.
  final DateTime today;

  /// Tahmin günü geçmiş: yeni tahmin hazırlanmamış.
  final bool isStale;

  /// Satış olan gün sayısı.
  final int historyDays;
  final int portions;
  final int pieces;
  final double revenue;
  final int lastWeekPortions;

  /// Sunucunun sırasıyla: çoktan aza.
  final List<ForecastProduct> products;

  /// Henüz ölçülemediyse null.
  final ForecastTrust? trust;
  final List<IngredientNeed> ingredients;

  /// Malzeme listesine giren, maliyet kartı olan ürün sayısı.
  final int recipeProductCount;
}
