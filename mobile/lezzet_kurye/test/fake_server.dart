// PDD kaydı: 2026-12-24-01 (docs/prompts)
// Testlerde gerçek sunucunun yerine geçen sahte sunucu: istenen yola hazır JSON cevabı verir.
import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:lezzet_kurye/core/session.dart';

/// Bir uç noktanın cevabı: durum kodu ve JSON gövdesi.
class FakeResponse {
  const FakeResponse(this.body, {this.status = 200, this.headers = const {}});
  final Map<String, Object?> body;
  final int status;
  final Map<String, String> headers;
}

class FakeServer {
  /// Yol (sorgu dizesi olmadan) → cevap. Tanımsız yol 404 döner.
  final routes = <String, FakeResponse>{};

  /// Gelen istekler (sıra korunur).
  final requests = <http.Request>[];

  /// true ise her istek bağlantı hatası verir (internet yok).
  bool offline = false;

  late final client = MockClient((request) async {
    requests.add(request);
    if (offline) throw http.ClientException('bağlantı yok');
    final route = routes[request.url.path] ?? const FakeResponse({'success': false}, status: 404);
    return http.Response.bytes(
      utf8.encode(jsonEncode(route.body)),
      route.status,
      headers: {'content-type': 'application/json; charset=utf-8', ...route.headers},
    );
  });

  void on(String path, Map<String, Object?> body, {int status = 200, Map<String, String> headers = const {}}) =>
      routes[path] = FakeResponse(body, status: status, headers: headers);

  http.Request last(String path) => requests.lastWhere((r) => r.url.path == path);
}

/// Oturumu sıfırlar ve uygulamanın sunucu istemcisini sahte sunucuya bağlar. Telefon deposu bellekte tutulur.
FakeServer useFakeServer({Map<String, String> storage = const {}}) {
  FlutterSecureStorage.setMockInitialValues(Map.of(storage));
  final server = FakeServer();
  final session = AppSession.instance;
  session.api
    ..httpClient = server.client
    ..baseUrl = 'http://test'
    ..clearSession();
  session
    ..role = null
    ..fullName = ''
    ..mustChangePassword = false;
  session.avatar.value = null;
  return server;
}

/// Testi belirli bir rolle giriş yapılmış olarak başlatır.
void signInAs(String role, {String name = 'Deneme Kullanıcı'}) {
  final session = AppSession.instance;
  session.api.token = 'test-token';
  session.role = role;
  session.fullName = name;
}
