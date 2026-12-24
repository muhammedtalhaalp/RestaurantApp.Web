// PDD kaydı: geriye-donuk-2026-10-28-01 (docs/prompts, geriye dönük)
// Değiştiren kayıtlar: 2026-12-21-02
import '../core/session.dart';
import '../models/courier_models.dart';

/// Kurye uç noktaları (sunucu: CourierController). Kurallar sunucuda (DeliveryWorkflow) uygulanır;
/// burada yalnızca istek gönderilir, sunucunun hata mesajı ApiException olarak gelir.
class CourierService {
  final _api = AppSession.instance.api;

  Future<CourierDashboard> fetchDashboard() async {
    final res = await _api.get('/Courier/GetMyOrders');
    return CourierDashboard.fromJson(res['data'] as Map<String, dynamic>);
  }

  /// [day] null ise sunucu bugünü seçer.
  Future<DeliveryHistory> fetchHistory(DateTime? day) async {
    String two(int n) => n.toString().padLeft(2, '0');
    final query = day == null ? '' : '?date=${day.year}-${two(day.month)}-${two(day.day)}';
    final res = await _api.get('/Courier/GetMyHistory$query');
    return DeliveryHistory.fromJson(res['data'] as Map<String, dynamic>);
  }

  Future<String> markOutForDelivery(int orderId) async {
    final res = await _api.post('/Courier/MarkOutForDelivery', {'orderId': '$orderId'});
    return res['message'] as String? ?? 'Yola çıktınız.';
  }

  /// [paymentMethod]: "Nakit" veya "Kart"; tahsilat yoksa null.
  Future<String> completeDelivery(int orderId, String? paymentMethod) async {
    final res = await _api.post('/Courier/CompleteDelivery', {
      'orderId': '$orderId',
      'paymentMethod': ?paymentMethod,
    });
    return res['message'] as String? ?? 'Teslimat tamamlandı.';
  }
}
