// PDD kaydı: geriye-donuk-2026-10-28-01 (docs/prompts, geriye dönük)
// Değiştiren kayıtlar: geriye-donuk-2026-10-31-01, geriye-donuk-2026-12-03-01, 2026-12-15-01, 2026-12-23-01
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../services/push_service.dart';
import 'api_client.dart';

/// Giriş yapan kullanıcının profil bilgileri (`/Auth/GetUserProfile`).
class UserProfile {
  UserProfile({required this.fullName, required this.email, required this.role, this.companyName, this.avatar});

  factory UserProfile.fromJson(Map<String, dynamic> json) => UserProfile(
        fullName: json['fullName'] as String? ?? '',
        email: json['email'] as String? ?? '',
        role: json['role'] as String? ?? '',
        companyName: json['companyName'] as String?,
        avatar: json['avatar'] as String?,
      );

  final String fullName;
  final String email;
  final String role;
  final String? companyName;

  /// Seçilen hazır avatar (`a01` … `a30`); null = baş harfler.
  final String? avatar;
}

/// Uygulama genelindeki oturum: sunucu adresi, token ve giriş yapan kullanıcı (Admin, garson ya da kurye).
/// Token ve sunucu adresi telefonun şifreli deposunda saklanır.
class AppSession {
  AppSession._();
  static final AppSession instance = AppSession._();

  static const adminRole = 'Admin';
  static const courierRole = 'Kurye';
  static const waiterRole = 'Garson';

  /// Mobil uygulamayı kullanabilen roller; giriş sonrası açılan ekran role göre seçilir (bkz. home_for_role.dart).
  static const mobileRoles = {adminRole, courierRole, waiterRole};

  /// Geliştirme: telefon USB ile bağlıyken `adb reverse tcp:50693 tcp:50693` komutu, telefondaki
  /// localhost:50693'ü bilgisayardaki IIS Express'e (Visual Studio) yönlendirir.
  static const defaultBaseUrl = 'http://localhost:50693';

  static const _tokenKey = 'jwt_token';
  static const _nameKey = 'full_name';
  static const _roleKey = 'role';
  static const _avatarKey = 'avatar';
  static const _baseUrlKey = 'base_url';

  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  final ApiClient api = ApiClient(baseUrl: defaultBaseUrl);

  String fullName = '';
  String? role;

  /// Kullanıcının avatarı; değişince profil düğmeleri kendiliğinden yenilenir (bkz. `MyAvatar`).
  final ValueNotifier<String?> avatar = ValueNotifier(null);

  /// Yöneticinin verdiği geçici şifreyle girildi: kullanıcı kendi şifresini belirleyene kadar oturum
  /// telefona kaydedilmez ve ana ekrana geçilmez (sunucu da diğer istekleri 403 ile reddeder).
  bool mustChangePassword = false;

  bool get isLoggedIn => api.token != null && role != null;
  bool get isAdmin => role == adminRole;
  bool get isWaiter => role == waiterRole;

  Future<void> init() async {
    api.baseUrl = await _storage.read(key: _baseUrlKey) ?? defaultBaseUrl;
    api.token = await _storage.read(key: _tokenKey);
    fullName = await _storage.read(key: _nameKey) ?? '';
    role = await _storage.read(key: _roleKey);
    avatar.value = await _storage.read(key: _avatarKey);
    // Eski sürümde (yalnızca kurye) rol saklanmıyordu: kayıtlı oturum kurye oturumudur
    if (api.token != null && role == null) {
      role = courierRole;
      await _storage.write(key: _roleKey, value: role);
    }
  }

  Future<void> setBaseUrl(String url) async {
    api.baseUrl = url.trim();
    await _storage.write(key: _baseUrlKey, value: api.baseUrl);
  }

  Future<void> login(String email, String password) async {
    api.clearSession();
    final res = await api.post('/Auth/ApiLogin', {'Username': email.trim(), 'Password': password});

    if (!mobileRoles.contains(res['role'])) {
      api.clearSession();
      throw ApiException('Bu uygulama yönetici, garson ve kurye hesapları içindir. Diğer roller web panelini kullanır.');
    }

    api.token = res['token'] as String;
    fullName = res['fullName'] as String? ?? '';
    role = res['role'] as String;
    avatar.value = res['avatar'] as String?;
    mustChangePassword = res['mustChangePassword'] == true;
    if (mustChangePassword) return;
    await _persist();
  }

  /// İlk girişte geçici şifre yerine kullanıcının kendi şifresi (`/Auth/SetInitialPassword`).
  Future<void> setInitialPassword(String currentPassword, String newPassword) async {
    await api.post('/Auth/SetInitialPassword', {'currentPassword': currentPassword, 'newPassword': newPassword});
    mustChangePassword = false;
    await _persist();
  }

  /// Yeni restoran kaydı (`/Auth/ApiRegister`): hesap hemen açılmaz, e-postaya 6 haneli kod gider. Bilgiler kod
  /// doğrulanana kadar sunucu oturumunda bekler. Kullanıcı adı web'deki gibi e-postanın kendisidir.
  Future<String> register({
    required String companyName,
    required String fullName,
    required String email,
    required String password,
  }) async {
    final res = await api.post('/Auth/ApiRegister', {
      'CompanyName': companyName.trim(),
      'FullName': fullName.trim(),
      'Username': email.trim(),
      'Email': email.trim(),
      'Password': password,
    });
    return res['message'] as String? ?? 'Doğrulama kodu gönderildi.';
  }

  Future<String> resendRegistrationCode() async {
    final res = await api.post('/Auth/RegisterResendCode');
    return res['message'] as String? ?? 'Yeni kod gönderildi.';
  }

  /// Kod doğruysa restoran ve Admin hesabı açılır. Oturum açmaz; ardından [login] çağrılır.
  Future<void> verifyRegistration(String code) => api.post('/Auth/RegisterVerify', {'code': code.trim()});

  /// Şifremi unuttum: kayıtlı olmayan adrese de aynı cevap gelir.
  Future<String> sendResetCode(String email) async {
    final res = await api.post('/Auth/ForgotPasswordSendCode', {'email': email.trim()});
    return res['message'] as String? ?? 'Doğrulama kodu gönderildi.';
  }

  Future<String> resetPassword(String email, String code, String newPassword) async {
    final res = await api.post('/Auth/ForgotPasswordReset', {
      'email': email.trim(),
      'code': code.trim(),
      'newPassword': newPassword,
    });
    return res['message'] as String? ?? 'Şifreniz değiştirildi.';
  }

  Future<void> _persist() async {
    await _storage.write(key: _tokenKey, value: api.token);
    await _storage.write(key: _nameKey, value: fullName);
    await _storage.write(key: _roleKey, value: role);
    await _storage.write(key: _avatarKey, value: avatar.value);
  }

  Future<void> logout() async {
    // Token hâlâ geçerliyken sunucudaki bildirim kaydı silinsin
    await PushService.instance.unregisterDevice();
    api.clearSession();
    fullName = '';
    role = null;
    avatar.value = null;
    mustChangePassword = false;
    await _storage.delete(key: _tokenKey);
    await _storage.delete(key: _nameKey);
    await _storage.delete(key: _roleKey);
    await _storage.delete(key: _avatarKey);
  }

  Future<UserProfile> fetchProfile() async {
    final res = await api.get('/Auth/GetUserProfile');
    final profile = UserProfile.fromJson(res['data'] as Map<String, dynamic>);
    await _rememberName(profile.fullName);
    await _rememberAvatar(profile.avatar);
    return profile;
  }

  Future<String> updateProfile(String fullName, String email) async {
    final res = await api.post('/Auth/UpdateUserProfile', {'FullName': fullName.trim(), 'Email': email.trim()});
    await _rememberName(res['fullName'] as String? ?? fullName.trim());
    return res['message'] as String? ?? 'Profil güncellendi.';
  }

  /// Şifre değişikliği üç adımdır: kod e-postaya gider, kod doğrulanır, yeni şifre kaydedilir.
  Future<String> sendPasswordCode() async {
    final res = await api.post('/Auth/SendPasswordResetCode');
    return res['message'] as String? ?? 'Doğrulama kodu gönderildi.';
  }

  Future<String> changePassword(String code, String newPassword) async {
    await api.post('/Auth/VerifyOtpCode', {'code': code.trim()});
    final res = await api.post('/Auth/ConfirmNewPassword', {'newPassword': newPassword});
    return res['message'] as String? ?? 'Şifreniz güncellendi.';
  }

  /// Hazır avatarlardan birini seçer; boş metin baş harflere döner (`/Auth/SetAvatar`).
  Future<void> setAvatar(String key) async {
    final res = await api.post('/Auth/SetAvatar', {'avatar': key});
    await _rememberAvatar(res['avatar'] as String?);
  }

  Future<void> _rememberAvatar(String? key) async {
    avatar.value = key;
    await _storage.write(key: _avatarKey, value: key);
  }

  Future<void> _rememberName(String name) async {
    fullName = name;
    await _storage.write(key: _nameKey, value: name);
  }
}
