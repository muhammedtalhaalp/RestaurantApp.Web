// PDD kaydı: 2026-12-24-02 (docs/prompts)
// README'deki ekran görüntülerini üretir: uygulamanın gerçek ekranları, sahte sunucudan gelen kurgusal verilerle
// 360×780 telefon ekranında çizilir ve docs/ekran-goruntuleri/ klasörüne PNG olarak yazılır.
// Normal testlere girmez (test/ dışında). Çalıştırma: flutter test tool/ekran_goruntuleri
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lezzet_kurye/core/session.dart';
import 'package:lezzet_kurye/core/theme.dart';
import 'package:lezzet_kurye/main.dart';
import 'package:lezzet_kurye/models/waiter_models.dart';
import 'package:lezzet_kurye/screens/notifications/notifications_screen.dart';
import 'package:lezzet_kurye/screens/profile_screen.dart';
import 'package:lezzet_kurye/screens/waiter/menu_screen.dart';
import 'package:lezzet_kurye/screens/waiter/table_detail_screen.dart';

import '../../test/fake_server.dart';

const _outDir = 'docs/ekran-goruntuleri';
final _boundary = GlobalKey();

/// Uygulamanın yazı tiplerini (Plus Jakarta Sans, Material simgeleri) yükler; yoksa test yazı tipi kutu çizer.
Future<void> _loadFonts() async {
  final manifest = jsonDecode(await rootBundle.loadString('FontManifest.json')) as List;
  for (final family in manifest.cast<Map<String, dynamic>>()) {
    final loader = FontLoader(family['family'] as String);
    for (final font in (family['fonts'] as List).cast<Map<String, dynamic>>()) {
      loader.addFont(rootBundle.load(font['asset'] as String));
    }
    await loader.load();
  }
}

Future<void> _shoot(WidgetTester tester, String name) async {
  await tester.pumpAndSettle();
  // Asset resimleri (logo, avatar) test ortamında ayrıca çözülmeli
  await tester.runAsync(() async {
    for (final element in find.byType(Image).evaluate()) {
      await precacheImage((element.widget as Image).image, element);
    }
    for (final element in find.byType(CircleAvatar).evaluate()) {
      final image = (element.widget as CircleAvatar).backgroundImage;
      if (image != null) await precacheImage(image, element);
    }
  });
  await tester.pumpAndSettle();
  await tester.runAsync(() async {
    final boundary = _boundary.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final image = await boundary.toImage(pixelRatio: 2);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    File('$_outDir/$name.png').writeAsBytesSync(bytes!.buffer.asUint8List());
  });
}

/// Ekranı uygulamanın teması ve Türkçe ayarlarıyla, görüntü alınabilecek şekilde açar.
Widget _frame(Widget child) => RepaintBoundary(key: _boundary, child: child);

Widget _screen(Widget home) => _frame(MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: buildAppTheme(),
      locale: const Locale('tr', 'TR'),
      home: home,
    ));

Map<String, Object?> _table(int id, String name, String section, {double amount = 0, bool priority = false}) => {
      'tableId': id,
      'tableName': name,
      'section': section,
      'status': amount > 0 ? 'Dolu' : 'Bos',
      'currentAmount': amount,
      'isPriority': priority,
    };

void _restaurantData(FakeServer server) {
  server.on('/Order/GetTables', {
    'success': true,
    'data': [
      _table(1, 'Masa-1', 'Salon', amount: 860),
      _table(2, 'Masa-2', 'Salon'),
      _table(3, 'Masa-3', 'Salon', amount: 1245.5, priority: true),
      _table(4, 'Masa-4', 'Salon'),
      _table(5, 'Masa-5', 'Salon', amount: 420),
      _table(6, 'Masa-6', 'Salon'),
      _table(7, 'Bahçe-1', 'Bahçe', amount: 315),
      _table(8, 'Bahçe-2', 'Bahçe'),
    ],
  });
  server.on('/Admin/GetPendingDeliveryOrders', {
    'success': true,
    'data': [
      {'orderId': 412, 'tableName': 'Masa-3', 'status': 'Hazır', 'orderDate': '13:42'},
    ],
  });
  server.on('/Notification/GetUnreadCount', {'success': true, 'data': {'unreadCount': 2}});
  server.on('/Category/GetCategories', {
    'success': true,
    'data': [
      for (final (id, name) in [(1, 'Izgaralar'), (2, 'Pideler'), (3, 'Tatlılar'), (4, 'İçecekler')])
        {'CategoryId': id, 'CategoryName': name, 'IsActive': true},
    ],
  });
  server.on('/Order/GetProducts', {
    'success': true,
    'data': [
      for (final (id, name, price, cat, available) in [
        (1, 'Adana Kebap', 320, 1, true),
        (2, 'Izgara Köfte', 290, 1, true),
        (3, 'Tavuk Şiş', 260, 1, true),
        (4, 'Kuzu Pirzola', 540, 1, false),
        (5, 'Kıymalı Pide', 230, 2, true),
        (6, 'Kaşarlı Pide', 210, 2, true),
        (7, 'Künefe', 180, 3, true),
        (8, 'Ayran', 45, 4, true),
      ])
        {
          'ProductId': id,
          'ProductName': name,
          'Price': price,
          'CategoryId': cat,
          'IsAvailable': available,
          'IsCategoryActive': true,
        },
    ],
  });
  server.on('/Admin/GetActiveOrderByTableId', {
    'success': true,
    'remainingTotal': 1245.5,
    'data': [
      for (final (name, qty, price, status) in [
        ('Adana Kebap', 2, 320.0, 'Hazır'),
        ('Izgara Köfte', 1, 290.0, 'Hazır'),
        ('Kaşarlı Pide', 1, 210.0, null),
        ('Ayran', 3, 45.0, 'Servis Edildi'),
        ('Künefe', 1, 180.0, null),
      ])
        {'orderId': 412, 'productName': name, 'quantity': qty, 'unitPrice': price, 'returnReason': status},
    ],
  });
  server.on('/Courier/GetMyOrders', {
    'success': true,
    'data': {
      'active': [
        {
          'orderId': 418,
          'stage': 'ready',
          'channel': 'Yemeksepeti',
          'externalOrderNo': 'YS-58213',
          'customerName': 'Deniz Y.',
          'customerPhone': '0555 000 00 00',
          'address': 'Atatürk Cad. No: 12 D: 4, Merkez',
          'paymentPlan': 'KapidaNakit',
          'paymentPlanLabel': 'Kapıda nakit',
          'orderValue': 640,
          'dueAmount': 640,
          'minutesSinceCreated': 18,
          'itemCount': 3,
          'items': [
            {'name': 'Adana Kebap', 'quantity': 1},
            {'name': 'Kıymalı Pide', 'quantity': 1},
            {'name': 'Ayran', 'quantity': 2},
          ],
        },
      ],
      'recent': [
        {'orderId': 409, 'channel': 'Telefon', 'customerName': 'Ali K.', 'paymentType': 'Kart', 'orderValue': 455, 'completedTime': '13:05'},
        {'orderId': 401, 'channel': 'Getir', 'customerName': 'Zeynep A.', 'paymentType': 'Online', 'orderValue': 380, 'completedTime': '12:20'},
      ],
      'summary': {'deliveredTodayCount': 2, 'cashOnHand': 0, 'cardToday': 455},
    },
  });
  server.on('/Auth/GetUserProfile', {
    'success': true,
    'data': {'fullName': 'Selin Aydın', 'email': 'selin@lezzetduragi.test', 'role': 'Admin', 'companyName': 'Lezzet Durağı', 'avatar': 'a09'},
  });
  server.on('/Admin/GetFinancialData', {
    'success': true,
    'data': {
      'todayRevenue': 18420.5,
      'todayOrderCount': 31,
      'avgOrderAmount': 594.2,
      'comparison': {'revenue': 16210, 'orderCount': 28, 'avgOrderAmount': 578.9},
      'revenueChart': {
        'labels': ['10', '11', '12', '13', '14', '15', '16'],
        'data': [650, 1820, 3940, 4210, 2380, 2690, 2730.5],
      },
      'topProductsChart': {'labels': ['Adana Kebap', 'Izgara Köfte', 'Kıymalı Pide'], 'data': [24, 19, 15]},
    },
  });
  server.on('/Notification/GetMine', {
    'success': true,
    'data': {
      'today': '2026-12-24T00:00:00',
      'keepDays': 30,
      'unreadCount': 2,
      'items': [
        {'id': 9, 'type': 'itemsReady', 'title': 'Masa-3: sipariş hazır', 'body': 'Adana Kebap ×2, Izgara Köfte', 'orderId': 412, 'isRead': false, 'createdDate': '2026-12-24T13:42:00', 'orderOpen': true, 'tableId': 3, 'tableName': 'Masa-3'},
        {'id': 8, 'type': 'itemsReady', 'title': 'Bahçe-1: sipariş hazır', 'body': 'Kıymalı Pide', 'orderId': 410, 'isRead': false, 'createdDate': '2026-12-24T13:15:00', 'orderOpen': true, 'tableId': 7, 'tableName': 'Bahçe-1'},
        {'id': 7, 'type': 'itemsReady', 'title': 'Masa-1: sipariş hazır', 'body': 'Tavuk Şiş, Ayran ×2', 'orderId': 405, 'isRead': true, 'createdDate': '2026-12-24T12:31:00', 'orderOpen': true, 'tableId': 1, 'tableName': 'Masa-1'},
        {'id': 6, 'type': 'itemsReady', 'title': 'Masa-5: sipariş hazır', 'body': 'Künefe', 'orderId': 398, 'isRead': true, 'createdDate': '2026-12-23T20:48:00', 'orderOpen': false, 'tableId': 5, 'tableName': 'Masa-5'},
      ],
    },
  });
}

void main() {
  late FakeServer server;
  final table3 = TableInfo(tableId: 3, name: 'Masa-3', section: 'Salon', isOccupied: true, remainingAmount: 1245.5, isPriority: true);

  setUpAll(() async {
    await _loadFonts();
    Directory(_outDir).createSync(recursive: true);
  });

  setUp(() {
    server = useFakeServer();
    AppSession.instance.api.baseUrl = AppSession.defaultBaseUrl;
    _restaurantData(server);
  });

  Future<void> phone(WidgetTester tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
  }

  void signIn(String role, String name, String avatar) {
    signInAs(role, name: name);
    AppSession.instance.avatar.value = avatar;
  }

  testWidgets('01 giriş', (tester) async {
    await phone(tester);
    await tester.pumpWidget(_frame(const LezzetKuryeApp()));
    await _shoot(tester, '01-giris');
  });

  testWidgets('02 garson: masalar', (tester) async {
    await phone(tester);
    signIn('Garson', 'Ece Kaya', 'a03');
    await tester.pumpWidget(_frame(const LezzetKuryeApp()));
    await _shoot(tester, '02-garson-masalar');
  });

  testWidgets('03 garson: masa detayı', (tester) async {
    await phone(tester);
    signIn('Garson', 'Ece Kaya', 'a03');
    await tester.pumpWidget(_screen(TableDetailScreen(table: table3)));
    await _shoot(tester, '03-garson-masa-detayi');
  });

  testWidgets('04 garson: menü ve sepet', (tester) async {
    await phone(tester);
    signIn('Garson', 'Ece Kaya', 'a03');
    await tester.pumpWidget(_screen(MenuScreen(table: table3)));
    await tester.pumpAndSettle();
    for (final i in [0, 0, 1, 4]) {
      await tester.tap(find.byIcon(Icons.add).at(i));
      await tester.pump();
    }
    await _shoot(tester, '04-garson-menu');
  });

  testWidgets('05 kurye: teslimatlarım', (tester) async {
    await phone(tester);
    signIn('Kurye', 'Can Arslan', 'a12');
    await tester.pumpWidget(_frame(const LezzetKuryeApp()));
    await _shoot(tester, '05-kurye-teslimatlar');
  });

  testWidgets('06 admin: ana ekran', (tester) async {
    await phone(tester);
    signIn('Admin', 'Selin Aydın', 'a09');
    await tester.pumpWidget(_frame(const LezzetKuryeApp()));
    await _shoot(tester, '06-admin-ana-ekran');
  });

  testWidgets('07 bildirimler', (tester) async {
    await phone(tester);
    signIn('Garson', 'Ece Kaya', 'a03');
    await tester.pumpWidget(_screen(const NotificationsScreen()));
    await _shoot(tester, '07-bildirimler');
  });

  testWidgets('08 profil', (tester) async {
    await phone(tester);
    signIn('Admin', 'Selin Aydın', 'a09');
    await tester.pumpWidget(_screen(const ProfileScreen()));
    await _shoot(tester, '08-profil');
  });
}
