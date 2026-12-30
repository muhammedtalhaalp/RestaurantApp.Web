// P-13.2 – AC-2.4…2.6, AC-6.4, AC-6.6, AC-7.2
// Kurye ve bildirim modülleri (modules/kurye.md, modules/bildirimler-ayarlar.md): sunucu cevaplarının okunması.
import 'package:flutter_test/flutter_test.dart';
import 'package:lezzet_kurye/models/courier_models.dart';
import 'package:lezzet_kurye/models/notification_models.dart';

void main() {
  test('AC-2.4/6.4 OT-25 (KU-04) online ödenmiş siparişte tahsilat yok, kapıda ödemede tutar sorulur', () {
    Map<String, Object?> order(String plan, num due) => {
          'orderId': 41,
          'stage': 'onTheWay',
          'paymentPlan': plan,
          'paymentPlanLabel': plan,
          'orderValue': 450,
          'dueAmount': due,
          'items': [
            {'name': 'Lahmacun', 'quantity': 3},
          ],
        };
    final online = CourierOrder.fromJson(order('Online', 0));
    final kapida = CourierOrder.fromJson(order('KapidaNakit', 450));
    expect(online.hasPaymentToCollect, isFalse);
    expect(kapida.hasPaymentToCollect, isTrue);
    expect(kapida.stage, DeliveryStage.onTheWay);
    expect(kapida.items.single.quantity, 3);
    expect(DeliveryStage.parse('ready'), DeliveryStage.ready);
    expect(DeliveryStage.parse(null), DeliveryStage.kitchen);
  });

  test('AC-2.5/6.6 OT-26 (KU-06, KU-07) geçmiş: toplamlar ve kasaya teslim edilmemiş nakit sunucudan okunur', () {
    final history = DeliveryHistory.fromJson({
      'date': '2026-12-23',
      'today': '2026-12-24',
      'summary': {
        'count': 2,
        'cash': 800,
        'card': 0,
        'online': 150,
        'total': 950,
        'unsettledCash': 0,
        'cashOnHand': 0,
      },
      'orders': [
        {'orderId': 1, 'completedTime': '13:05', 'paymentLabel': 'Nakit', 'orderValue': 800, 'cash': 800, 'settled': true},
        {'orderId': 2, 'completedTime': '14:10', 'paymentLabel': 'Online', 'orderValue': 150, 'cash': 0},
      ],
    });
    expect(history.date, DateTime(2026, 12, 23));
    expect(history.total, 950);
    expect(history.unsettledCash, 0);
    expect(history.orders.first.settled, isTrue);
    expect(history.orders.last.settled, isFalse);
  });

  test('AC-2.6/7.2 OT-27 (BA-04, BA-08) bildirim: okunma, açık sipariş ve masa bilgisi okunur', () {
    final list = NotificationList.fromJson({
      'today': '2026-12-24T00:00:00',
      'unreadCount': 1,
      'items': [
        {
          'id': 5,
          'type': 'itemsReady',
          'title': 'Masa-1: sipariş hazır',
          'body': 'Köfte x2',
          'orderId': 77,
          'isRead': false,
          'createdDate': '2026-12-24T13:40:00',
          'orderOpen': true,
          'tableId': 1,
          'tableName': 'Masa-1',
        },
        {'id': 4, 'type': 'cancelled', 'title': 'İptal', 'body': '', 'isRead': true, 'createdDate': '2026-12-23T20:00:00'},
      ],
    });
    expect(list.keepDays, 30);
    expect(list.unreadCount, 1);
    expect(list.items.first.orderOpen, isTrue);
    expect(list.items.first.tableId, 1);
    expect(list.items.last.orderOpen, isFalse);
    expect(list.items.last.orderId, isNull);
  });
}
