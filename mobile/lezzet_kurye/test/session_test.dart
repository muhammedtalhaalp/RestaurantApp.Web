// P-13.2 – AC-1.4, AC-1.5, AC-1.8, AC-4.1, AC-4.2, AC-7.7
// Giriş ve oturum (modules/kimlik-profil.md, 06-kimlik-yetki.md): roller, geçici şifre, saklanan oturum.
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lezzet_kurye/core/api_client.dart';
import 'package:lezzet_kurye/core/session.dart';

import 'fake_server.dart';

void main() {
  final session = AppSession.instance;
  const storage = FlutterSecureStorage();
  late FakeServer server;

  setUp(() => server = useFakeServer());

  Map<String, Object?> loginAnswer(String role, {bool mustChange = false}) => {
        'success': true,
        'token': 'jwt-$role',
        'fullName': 'Yağız Garson',
        'role': role,
        'avatar': 'a07',
        'mustChangePassword': mustChange,
      };

  test('AC-1.4 OT-12 (KP-01) garson girişi: token, rol ve ad telefona kaydedilir, yeniden açılınca oturum durur', () async {
    server.on('/Auth/ApiLogin', loginAnswer('Garson'));
    await session.login('  garson@ornek.com ', 'sifre');

    expect(server.last('/Auth/ApiLogin').bodyFields, {'Username': 'garson@ornek.com', 'Password': 'sifre'});
    expect(session.isLoggedIn, isTrue);
    expect(session.isWaiter, isTrue);
    expect(session.avatar.value, 'a07');
    expect(await storage.read(key: 'jwt_token'), 'jwt-Garson');

    // Uygulama kapatılıp açılmış gibi: bellekteki oturum silinir, telefondaki depodan okunur
    session.api.clearSession();
    session.role = null;
    await session.init();
    expect(session.isLoggedIn, isTrue);
    expect(session.role, 'Garson');
    expect(session.fullName, 'Yağız Garson');
  });

  test('AC-4.1 OT-13 (KP-02) yanlış şifrede sunucunun mesajı gösterilir, oturum açılmaz', () async {
    server.on('/Auth/ApiLogin', {'success': false, 'message': 'E-posta veya şifre hatalı!'});
    await expectLater(
      session.login('garson@ornek.com', 'yanlis'),
      throwsA(isA<ApiException>().having((e) => e.message, 'message', 'E-posta veya şifre hatalı!')),
    );
    expect(session.isLoggedIn, isFalse);
  });

  test('AC-1.5 OT-14 (KP-03) kasiyer ve mutfak hesapları mobilde reddedilir, oturum saklanmaz', () async {
    for (final role in ['Kasiyer', 'Mutfak', 'Mutfak Şefi']) {
      server.on('/Auth/ApiLogin', loginAnswer(role));
      await expectLater(
        session.login('kasa@ornek.com', 'sifre'),
        throwsA(isA<ApiException>().having((e) => e.message, 'message', contains('web panelini'))),
      );
      expect(session.isLoggedIn, isFalse);
      expect(session.api.token, isNull);
      expect(await storage.read(key: 'jwt_token'), isNull);
    }
  });

  test('AC-4.2 OT-15 (KP-04) geçici şifreyle girişte oturum şifre belirlenene kadar telefona yazılmaz', () async {
    server.on('/Auth/ApiLogin', loginAnswer('Garson', mustChange: true));
    server.on('/Auth/SetInitialPassword', {'success': true});

    await session.login('yeni@ornek.com', 'gecici');
    expect(session.mustChangePassword, isTrue);
    expect(await storage.read(key: 'jwt_token'), isNull);

    await session.setInitialPassword('gecici', 'yeni-sifre');
    expect(session.mustChangePassword, isFalse);
    expect(await storage.read(key: 'jwt_token'), 'jwt-Garson');
  });

  test('AC-1.8 OT-16 eski sürümden kalan rolsüz oturum kurye oturumu sayılır', () async {
    useFakeServer(storage: {'jwt_token': 'eski-token'});
    await session.init();
    expect(session.role, AppSession.courierRole);
    expect(await storage.read(key: 'role'), 'Kurye');
  });

  test('AC-7.7 OT-17 sunucu adresi telefonda saklanır, boşlukları atılır', () async {
    await session.setBaseUrl(' http://192.168.1.20:50693 ');
    session.api.baseUrl = 'baska';
    await session.init();
    expect(session.api.baseUrl, 'http://192.168.1.20:50693');
  });
}
