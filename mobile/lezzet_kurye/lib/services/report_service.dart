import '../core/session.dart';
import '../models/report_models.dart';

/// Admin raporlarının uç noktaları. Web'deki "Ciro ve Grafikler" sayfasının kullandığı action'ların aynısıdır;
/// bütün hesaplar sunucudadır (AdminController).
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
}
