// P-13.2 – AC-2.1…2.3, AC-2.7, AC-5.2, AC-5.5, AC-5.6, AC-5.8
// Garson modülü (modules/garson.md): sepet, sipariş gönderme ve sunucu cevaplarının okunması.
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:lezzet_kurye/core/api_client.dart';
import 'package:lezzet_kurye/models/waiter_models.dart';
import 'package:lezzet_kurye/services/waiter_service.dart';

import 'fake_server.dart';

MenuProduct product(int id, double price, {String name = 'Ürün'}) =>
    MenuProduct(productId: id, name: name, price: price, categoryId: 1, imageUrl: null, isAvailable: true);

void main() {
  test('AC-2.1 OT-18 sepet: aynı ürün tek satırda toplanır, adet ve tutar doğru, 0 olunca satır silinir', () {
    final cart = Cart();
    final kofte = product(1, 250, name: 'Köfte');
    final ayran = product(2, 40.5, name: 'Ayran');

    cart.change(kofte, 1);
    cart.change(kofte, 1);
    cart.change(ayran, 3);
    expect(cart.lines.length, 2);
    expect(cart.count, 5);
    expect(cart.total, 621.5);
    expect(cart.quantityOf(1), 2);

    cart.change(kofte, -2);
    expect(cart.quantityOf(1), 0);
    expect(cart.lines.map((l) => l.product.name), ['Ayran']);

    cart.change(ayran, -3);
    expect(cart.isEmpty, isTrue);
    expect(cart.total, 0);
  });

  test('AC-5.2 OT-19 (GA-02) mutfağa gönder: masa siparişi, ürün ve adetler gider, fiyat gönderilmez', () async {
    final server = useFakeServer();
    signInAs('Garson');
    server.on('/Order/CreateOrder', {'success': true, 'message': 'Sipariş mutfağa iletildi.'});

    final cart = Cart()
      ..change(product(5, 250), 2)
      ..change(product(9, 40), 1);
    final message = await WaiterService().sendOrder(tableId: 3, lines: cart.lines, note: '  acısız olsun ');

    expect(message, 'Sipariş mutfağa iletildi.');
    final body = jsonDecode(server.last('/Order/CreateOrder').body) as Map<String, dynamic>;
    expect(body, {
      'OrderType': 'Masa',
      'TableId': 3,
      'OrderNote': 'acısız olsun',
      'IsPriority': false,
      'Items': [
        {'ProductId': 5, 'Quantity': 2},
        {'ProductId': 9, 'Quantity': 1},
      ],
    });
  });

  test('AC-5.6 OT-20 (GA-06) satışa kapalı ürün: sunucunun mesajı hata olarak gelir', () async {
    final server = useFakeServer();
    signInAs('Garson');
    server.on('/Order/CreateOrder', {'success': false, 'message': 'Köfte şu an satışta değil.'});
    await expectLater(
      WaiterService().sendOrder(tableId: 3, lines: (Cart()..change(product(5, 250), 1)).lines),
      throwsA(isA<ApiException>().having((e) => e.message, 'message', 'Köfte şu an satışta değil.')),
    );
  });

  test('AC-2.2 OT-21 boş masa: "Aktif sipariş bulunamadı" hata değil, boş siparişdir', () async {
    final server = useFakeServer();
    signInAs('Garson');
    server.on('/Admin/GetActiveOrderByTableId', {'success': false, 'message': 'Aktif sipariş bulunamadı.'});
    final order = await WaiterService().fetchTableOrder(4);
    expect(order.items, isEmpty);
    expect(order.remainingTotal, 0);
  });

  test('AC-5.8 OT-22 menü: pasif kategori ve pasif kategorinin ürünleri gelmez', () async {
    final server = useFakeServer();
    signInAs('Garson');
    server.on('/Category/GetCategories', {
      'success': true,
      'data': [
        {'CategoryId': 1, 'CategoryName': 'Ana Yemek', 'IsActive': true},
        {'CategoryId': 2, 'CategoryName': 'Kapalı', 'IsActive': false},
      ],
    });
    server.on('/Order/GetProducts', {
      'success': true,
      'data': [
        {'ProductId': 1, 'ProductName': 'Köfte', 'Price': 250, 'CategoryId': 1, 'IsAvailable': true},
        {'ProductId': 2, 'ProductName': 'Eski', 'Price': 10, 'CategoryId': 2, 'IsCategoryActive': false},
        {'ProductId': 3, 'ProductName': 'Tükenen', 'Price': 90.5, 'CategoryId': 1, 'IsAvailable': false},
      ],
    });
    final (categories, products) = await WaiterService().fetchMenu();
    expect(categories.map((c) => c.name), ['Ana Yemek']);
    expect(products.map((p) => p.name), ['Köfte', 'Tükenen']);
    expect(products.last.isAvailable, isFalse);
    expect(products.last.price, 90.5);
  });

  test('AC-2.3/5.5 OT-23 mutfak durumu ReturnReason alanından okunur; "Servis ettim" hazır kalemi olan siparişlere gider', () {
    expect(ItemStatus.parse(null), ItemStatus.preparing);
    expect(ItemStatus.parse('Hazır'), ItemStatus.ready);
    expect(ItemStatus.parse('Servis Edildi'), ItemStatus.served);

    final order = TableOrder(remainingTotal: 500, items: [
      for (final (orderId, status) in [(10, 'Hazır'), (10, null), (11, 'Servis Edildi'), (12, 'Hazır')])
        TableOrderItem.fromJson({
          'orderId': orderId,
          'productName': 'Ürün',
          'quantity': 2,
          'unitPrice': 60,
          'returnReason': status,
        }),
    ]);
    expect(order.ordersWithReadyItems, {10, 12});
    expect(order.items.first.total, 120);
  });

  test('AC-2.7 OT-24 masa listesi: durum "Dolu" dolu sayılır, bölümsüz masa Salon\'dadır', () {
    final dolu = TableInfo.fromJson({'tableId': 1, 'tableName': 'Masa 1', 'status': 'Dolu', 'currentAmount': 320.5});
    final bos = TableInfo.fromJson({'tableId': 2, 'tableName': 'Masa 2', 'status': 'Bos', 'section': 'Bahçe'});
    expect(dolu.isOccupied, isTrue);
    expect(dolu.section, 'Salon');
    expect(dolu.remainingAmount, 320.5);
    expect(bos.isOccupied, isFalse);
    expect(bos.section, 'Bahçe');
  });
}
