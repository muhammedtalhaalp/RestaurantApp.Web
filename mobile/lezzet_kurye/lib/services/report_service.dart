// PDD kaydı: 2026-12-16-01 (docs/prompts)
// Değiştiren kayıtlar: 2026-12-17-01, 2026-12-19-01, 2026-12-20-01
import '../core/session.dart';
import '../models/report_models.dart';

/// Admin raporlarının uç noktaları. Web'deki "Ciro ve Grafikler" ve "Gün Sonu" sayfalarının kullandığı action'ların
/// aynısıdır; bütün hesaplar sunucudadır (AdminController, DailyReportController, KitchenController, ForecastController).
class ReportService {
  final _api = AppSession.instance.api;

  Future<FinancialSummary> fetchFinancial(ReportPeriod period) async {
    final res = await _api.get('/Admin/GetFinancialData?period=${period.financialKey}');
    return FinancialSummary.fromJson(res['data'] as Map<String, dynamic>);
  }

  Future<ChannelReport> fetchChannels(ReportPeriod period) async {
    final res = await _api.get('/Admin/GetChannelReport?period=${period.rangeKey}');
    return ChannelReport.fromJson(res['data'] as Map<String, dynamic>);
  }

  Future<RevenueReport> fetchRevenue(ReportPeriod period) async {
    final results = await Future.wait([fetchFinancial(period), fetchChannels(period)]);
    return RevenueReport(
      period: period,
      summary: results[0] as FinancialSummary,
      channels: results[1] as ChannelReport,
    );
  }

  /// [day] null ise sunucu restoranın bugünkü iş gününü seçer.
  Future<DayReport> fetchDay(DateTime? day) async {
    final res = await _api.get('/DailyReport/GetReport${day == null ? '' : '?date=${_isoDate(day)}'}');
    return DayReport.fromJson(res['data'] as Map<String, dynamic>);
  }

  Future<MonthSummary> fetchMonth(DateTime month) async {
    final res = await _api.get('/DailyReport/GetMonth?month=${_isoDate(month).substring(0, 7)}');
    return MonthSummary.fromJson(res['data'] as Map<String, dynamic>);
  }

  Future<KitchenPerformance> fetchKitchenPerformance(ReportPeriod period) async {
    final res = await _api.get('/Kitchen/GetKitchenPerformanceData?filter=${period.rangeKey}');
    return KitchenPerformance.fromJson(res['data'] as Map<String, dynamic>);
  }

  /// [day] null ise sunucunun bugünü.
  Future<KitchenDayReport> fetchKitchenDay(DateTime? day) async {
    final query = day == null ? '' : '?reportDate=${_isoDate(day)}';
    return KitchenDayReport.fromJson(await _api.get('/Admin/GetKitchenReportByDate$query'));
  }

  /// Son tahmin; restoran için hiç tahmin hazırlanmadıysa null.
  Future<SalesForecast?> fetchForecast() async {
    final data = (await _api.get('/Forecast/GetLatest'))['data'] as Map<String, dynamic>?;
    return data == null ? null : SalesForecast.fromJson(data);
  }

  String _isoDate(DateTime value) => value.toIso8601String().substring(0, 10);
}
