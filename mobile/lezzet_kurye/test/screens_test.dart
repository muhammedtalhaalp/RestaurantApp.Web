// P-13.3 – AC-1.4, AC-3.1…3.3, AC-4.1, AC-4.8, AC-5.1
// Ekranların açılışı (02-fonksiyonel-gereksinimler.md, bölüm 12; modules/*): sahte sunucuyla, telefon gerekmeden.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lezzet_kurye/main.dart';
import 'package:lezzet_kurye/screens/login_screen.dart';
import 'package:lezzet_kurye/screens/waiter/waiter_home_screen.dart';

import 'fake_server.dart';

Map<String, Object?> table(int id, String name, String section, {bool full = false}) =>
    {'tableId': id, 'tableName': name, 'section': section, 'status': full ? 'Dolu' : 'Bos', 'currentAmount': full ? 300 : 0};

void waiterRoutes(FakeServer server) {
  server.on('/Order/GetTables', {
    'success': true,
    'data': [
      table(1, 'Masa 1', 'Salon', full: true),
      table(2, 'Masa 2', 'Salon'),
      table(3, 'Bahçe 1', 'Bahçe'),
    ],
  });
  server.on('/Admin/GetPendingDeliveryOrders', {'success': true, 'data': []});
  server.on('/Notification/GetUnreadCount', {'success': true, 'data': {'unreadCount': 0}});
}

/// Testi 360×780 boyutunda bir telefon ekranında çalıştırır (varsayılan test ekranı 800×600).
void usePhoneScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(1080, 2340);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

void main() {
  late FakeServer server;

  setUp(() => server = useFakeServer());

  testWidgets('AC-4.8 OT-28 oturum yoksa giriş ekranı açılır, boş alanlar uyarı verir', (tester) async {
    usePhoneScreen(tester);
    await tester.pumpWidget(const LezzetKuryeApp());
    expect(find.text('Hoş geldiniz'), findsOneWidget);

    await tester.tap(find.text('Giriş Yap'));
    await tester.pump();
    expect(find.text('E-posta adresinizi girin.'), findsOneWidget);
    expect(find.text('Şifrenizi girin.'), findsOneWidget);
    expect(server.requests, isEmpty);
  });

  testWidgets('AC-4.1 OT-29 (KP-02) yanlış şifrede mesaj giriş ekranında görünür', (tester) async {
    usePhoneScreen(tester);
    server.on('/Auth/ApiLogin', {'success': false, 'message': 'E-posta veya şifre hatalı!'});
    await tester.pumpWidget(const LezzetKuryeApp());
    await tester.enterText(find.byType(TextFormField).at(0), 'garson@ornek.com');
    await tester.enterText(find.byType(TextFormField).at(1), 'yanlis');
    await tester.tap(find.text('Giriş Yap'));
    await tester.pumpAndSettle();
    expect(find.text('E-posta veya şifre hatalı!'), findsOneWidget);
    expect(find.byType(LoginScreen), findsOneWidget);
  });

  testWidgets('AC-1.4 OT-30 (KP-01) garson girişinden sonra Masalar açılır', (tester) async {
    usePhoneScreen(tester);
    server.on('/Auth/ApiLogin', {'success': true, 'token': 't', 'fullName': 'Yağız', 'role': 'Garson'});
    waiterRoutes(server);
    await tester.pumpWidget(const LezzetKuryeApp());
    await tester.enterText(find.byType(TextFormField).at(0), 'garson@ornek.com');
    await tester.enterText(find.byType(TextFormField).at(1), 'sifre');
    await tester.tap(find.text('Giriş Yap'));
    await tester.pumpAndSettle();
    expect(find.byType(WaiterHomeScreen), findsOneWidget);
    expect(find.text('Masa 1'), findsOneWidget);
  });

  testWidgets('AC-5.1 OT-31 (GA-01) bölüm çipine dokununca yalnız o bölümün masaları kalır', (tester) async {
    usePhoneScreen(tester);
    signInAs('Garson');
    waiterRoutes(server);
    await tester.pumpWidget(const LezzetKuryeApp());
    await tester.pumpAndSettle();
    expect(find.text('Masa 2'), findsOneWidget);
    expect(find.text('Bahçe 1'), findsOneWidget);

    await tester.tap(find.widgetWithText(ChoiceChip, 'Bahçe'));
    await tester.pumpAndSettle();
    expect(find.text('Masa 2'), findsNothing);
    expect(find.text('Bahçe 1'), findsOneWidget);
  });

  testWidgets('AC-3.3 OT-32 kurye ana ekranı: atanmış teslimat yoksa boş durum', (tester) async {
    usePhoneScreen(tester);
    signInAs('Kurye');
    server.on('/Courier/GetMyOrders', {
      'success': true,
      'data': {'active': [], 'recent': [], 'summary': {'deliveredTodayCount': 0, 'cashOnHand': 0, 'cardToday': 0}},
    });
    server.on('/Notification/GetUnreadCount', {'success': true, 'data': {'unreadCount': 0}});
    await tester.pumpWidget(const LezzetKuryeApp());
    await tester.pumpAndSettle();
    expect(find.text('Teslimatlarım'), findsOneWidget);
    expect(find.text('Şu an size atanmış teslimat yok.'), findsOneWidget);
  });

  testWidgets('AC-3.1 OT-33 (GA-07) sunucuya ulaşılamazsa hata ve "Tekrar Dene"; bağlantı gelince ekran dolar', (tester) async {
    usePhoneScreen(tester);
    signInAs('Garson');
    waiterRoutes(server);
    server.offline = true;
    await tester.pumpWidget(const LezzetKuryeApp());
    await tester.pumpAndSettle();
    expect(find.textContaining('Sunucuya ulaşılamadı'), findsOneWidget);

    server.offline = false;
    await tester.tap(find.text('Tekrar Dene'));
    await tester.pumpAndSettle();
    expect(find.text('Masa 1'), findsOneWidget);
    expect(find.textContaining('Sunucuya ulaşılamadı'), findsNothing);
  });

  testWidgets('AC-3.2 OT-34 (KP-13) oturum sunucuda düşerse giriş ekranına dönülür ve sebep yazılır', (tester) async {
    usePhoneScreen(tester);
    signInAs('Kurye');
    server.on('/Courier/GetMyOrders', {'success': false, 'message': 'Hesabınız artık etkin değil.'}, status: 401);
    server.on('/Notification/GetUnreadCount', {'success': true, 'data': {'unreadCount': 0}});
    await tester.pumpWidget(const LezzetKuryeApp());
    await tester.pumpAndSettle();
    expect(find.byType(LoginScreen), findsOneWidget);
    expect(find.text('Hesabınız artık etkin değil.'), findsOneWidget);
  });
}
