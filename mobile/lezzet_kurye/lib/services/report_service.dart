import '../core/session.dart';
import '../models/report_models.dart';

/// Admin raporlarının uç noktaları. Web'deki "Ciro ve Grafikler" ve "Gün Sonu" sayfalarının kullandığı action'ların
/// aynısıdır; bütün hesaplar sunucudadır (AdminController, DailyReportController).
class ReportService {
  final _api = AppSession.instance.api;

  Future<FinancialSummary> fetchFinancial(ReportPeriod period) async {
    final res = await _api.get('/Admin/GetFinancialData?period=${period.financialKey}');
    return FinancialSummary.fromJson(res['data'] as Map<String, dynamic>);
  }

  Future<ChannelReport> fetchChannels(ReportPeriod period) async {
    final res = await _api.get('/Admin/GetChannelReport?period=${period.channelKey}');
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

  String _isoDate(DateTime value) => value.toIso8601String().substring(0, 10);
}
