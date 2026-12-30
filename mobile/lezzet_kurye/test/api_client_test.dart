// P-13.2 – AC-1.1, AC-1.2, AC-1.3, AC-1.7
// İletişim sözleşmesi (03-teknik-mimari.md, bölüm 4): başlıklar ve sunucu cevaplarının hataya dönüşmesi.
import 'package:flutter_test/flutter_test.dart';
import 'package:lezzet_kurye/core/api_client.dart';

import 'fake_server.dart';

void main() {
  late FakeServer server;
  late ApiClient api;

  setUp(() {
    server = FakeServer();
    api = ApiClient(baseUrl: 'http://test/')..httpClient = server.client;
  });

  test('AC-1.1 OT-06 her istek uygulama başlığını ve token\'ı taşır', () async {
    server.on('/Order/GetTables', {'success': true, 'data': []});
    api.token = 'abc';
    await api.get('/Order/GetTables');
    final request = server.last('/Order/GetTables');
    expect(request.url.toString(), 'http://test/Order/GetTables');
    expect(request.headers['X-Client-App'], 'lezzet-kurye');
    expect(request.headers['Authorization'], 'Bearer abc');
  });

  test('AC-1.2 OT-07 POST gövdesi form, CreateOrder gibi iç içe veri JSON gider', () async {
    server.on('/Order/ApproveOrderDelivery', {'success': true});
    server.on('/Order/CreateOrder', {'success': true});
    await api.post('/Order/ApproveOrderDelivery', {'orderId': '7'});
    await api.postJson('/Order/CreateOrder', {'TableId': 3});
    expect(server.last('/Order/ApproveOrderDelivery').bodyFields, {'orderId': '7'});
    final json = server.last('/Order/CreateOrder');
    expect(json.headers['Content-Type'], startsWith('application/json'));
    expect(json.body, '{"TableId":3}');
  });

  test('AC-1.3 OT-08 401 oturum düşmesidir: UnauthorizedException ve sunucunun mesajı', () async {
    server.on('/Auth/GetUserProfile', {'success': false, 'message': 'Hesabınız artık etkin değil.'}, status: 401);
    await expectLater(
      api.get('/Auth/GetUserProfile'),
      throwsA(isA<UnauthorizedException>().having((e) => e.message, 'message', 'Hesabınız artık etkin değil.')),
    );
  });

  test('AC-1.3 OT-09 403, success:false ve sunucu hatası kullanıcıya gösterilecek mesaja döner', () async {
    server.on('/Admin/GetFinancialData', {'success': false, 'message': 'Bu işlem için yetkiniz yok.'}, status: 403);
    server.on('/Order/CreateOrder', {'success': false, 'message': 'Köfte şu an satışta değil.'});
    server.on('/Courier/GetMyOrders', {}, status: 500);

    Future<String> messageOf(Future<Object?> call) async {
      try {
        await call;
      } on ApiException catch (e) {
        expect(e, isNot(isA<UnauthorizedException>()));
        return e.message;
      }
      fail('hata bekleniyordu');
    }

    expect(await messageOf(api.get('/Admin/GetFinancialData')), 'Bu işlem için yetkiniz yok.');
    expect(await messageOf(api.postJson('/Order/CreateOrder', {})), 'Köfte şu an satışta değil.');
    expect(await messageOf(api.get('/Courier/GetMyOrders')), contains('Sunucu hatası (500)'));
  });

  test('AC-1.3 OT-10 sunucuya ulaşılamazsa anlaşılır mesaj', () async {
    server.offline = true;
    await expectLater(
      api.get('/Order/GetTables'),
      throwsA(isA<ApiException>().having((e) => e.message, 'message', startsWith('Sunucuya ulaşılamadı'))),
    );
  });

  test('AC-1.7 OT-11 sunucu oturum çerezi saklanır, sonraki isteklerde gönderilir, oturum kapanınca silinir', () async {
    server.on('/Auth/SendPasswordResetCode', {'success': true},
        headers: {'set-cookie': 'ASP.NET_SessionId=xyz123; path=/; HttpOnly'});
    server.on('/Auth/VerifyOtpCode', {'success': true});
    await api.post('/Auth/SendPasswordResetCode');
    await api.post('/Auth/VerifyOtpCode', {'code': '1234'});
    expect(server.last('/Auth/VerifyOtpCode').headers['Cookie'], 'ASP.NET_SessionId=xyz123');

    api.clearSession();
    await api.post('/Auth/VerifyOtpCode', {'code': '1234'});
    expect(server.last('/Auth/VerifyOtpCode').headers.containsKey('Cookie'), isFalse);
  });
}
