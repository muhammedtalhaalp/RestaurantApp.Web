# 01 – Mimari ve Kurulum

**Amaç:** LezzetPOS sunucusuna bağlanan, role göre ana ekran açan Flutter uygulamasının iskeletini kurmak.

**Bağlam:** Sunucu hazır (ASP.NET MVC 5, JWT, `/Auth/ApiLogin`). Mobil yalnız sunucunun web için kullandığı
action'ları çağırır; iş kuralı mobilde tekrar yazılmaz.

## Promptlar

### P‑1.1 – Proje ve paketler
```text
Flutter projesi: lezzet_kurye, uygulama adı "LezzetPOS", Android hedefli, Dart 3.
Paketler: http, flutter_secure_storage, firebase_core, firebase_messaging,
flutter_local_notifications, url_launcher, package_info_plus, flutter_localizations.
Klasörler: lib/core, lib/models, lib/services, lib/screens, lib/widgets.
AndroidManifest: INTERNET izni, uygulama adı "LezzetPOS",
firebase_messaging_installation_id_enabled=true. Düz HTTP yalnız
src/debug/AndroidManifest.xml'de açık (usesCleartextTraffic).
Yazı tipi: assets/fonts altında Plus Jakarta Sans (Regular, Medium, SemiBold, Bold).
```

### P‑1.2 – Sunucu istemcisi
```text
lib/core/api_client.dart: ApiClient({required baseUrl}).
- get(path), post(path, form) (form gövdesi), postJson(path, body).
- Her istekte başlıklar: Accept: application/json, X-Client-App: lezzet-kurye,
  token varsa Authorization: Bearer <token>, sunucunun ASP.NET_SessionId çerezi.
- Zaman aşımı 15 sn.
- Hatalar ApiException(message) olarak fırlatılır:
  zaman aşımı → "Sunucu cevap vermedi…", bağlantı yok → "Sunucuya ulaşılamadı…",
  401 → UnauthorizedException (sunucunun mesajı ya da "Oturumunuzun süresi doldu…"),
  403 → sunucunun mesajı ya da "Bu işlem için yetkiniz yok.",
  200 dışı ya da JSON değil → "Sunucu hatası (kod)…", success:false → sunucunun mesajı.
- clearSession(): token ve çerezi siler.
- Testler için @visibleForTesting httpClient ayarlayıcısı.
```

### P‑1.3 – Oturum
```text
lib/core/session.dart: AppSession (tek örnek: AppSession.instance).
- Roller: Admin, Garson, Kurye (mobileRoles). Varsayılan sunucu http://localhost:50693.
- flutter_secure_storage anahtarları: jwt_token, full_name, role, avatar, base_url.
- init(): kayıtlı adres, token, ad, rol, avatar okunur. Token var ama rol yoksa (eski kurye
  sürümü) rol Kurye kabul edilir.
- login(email, password): POST /Auth/ApiLogin {Username, Password}. Rol mobileRoles içinde
  değilse oturum saklanmaz ve "Bu uygulama yönetici, garson ve kurye hesapları içindir…" hatası.
  Cevaptaki mustChangePassword true ise token yalnız bellekte tutulur.
- logout(): cihaz kaydını sunucudan siler, saklanan bilgileri temizler.
- isLoggedIn, isAdmin, isWaiter; avatar bir ValueNotifier<String?>.
```

### P‑1.4 – Tema ve biçimler
```text
lib/core/theme.dart: AppColors (koyu tema).
background #0E0911, surface #19111D, surfaceHigh #241829, text #F6F1F8, muted #A99DB0,
brand #4A154B, brandBright #7B2D7E, accent #D9A6E3, kitchen #F5A524, ready #2FD67B,
onTheWay #4C9BFF, danger #FF6B6B, cash #F27A1A; brandGradient, heroGradient, readyGradient,
tint(color). buildAppTheme(): Material 3, PlusJakartaSans. AppBackground: üstten mor ışıklı
zemin, içerik telefonun alt tuşlarının üstünde biter.
lib/core/format.dart: formatMoney (1.234,50 ₺), formatDateTime (bugünse "14:05", değilse
"09.12.2026 14:05"), formatDate, formatWeekday, formatMinutes ("2 sa 15 dk"), initials,
searchKey (Türkçe harf ve büyük/küçük harf ayrımı yok), formatChange ("+%12,5"),
formatAmount (1 kg altı gram, 1 lt altı ml).
```

### P‑1.5 – Başlangıç ve role göre ana ekran
```text
lib/main.dart: PushService.instance.init(), AppSession.instance.init(), sonra MaterialApp
(tr-TR, buildAppTheme). Oturum varsa homeForRole(), yoksa LoginScreen.
lib/screens/home_for_role.dart: homeForRole(): Garson → WaiterHomeScreen, Admin →
AdminHomeScreen, Kurye → DeliveriesScreen (son ikisi ExitGuard içinde).
```

## Kabul Kriterleri
- **AC‑1.1** Her istekte `X-Client-App` ve `Bearer` token gider (OT‑06).
- **AC‑1.2** Form ve JSON gövdeleri doğru gider (OT‑07).
- **AC‑1.3** 401'de oturum düşer, 403/500/bağlantı yok anlaşılır mesaj verir (OT‑08…OT‑10).
- **AC‑1.4** Garson girişi saklanır, uygulama yeniden açılınca ana ekran (Masalar) gelir (OT‑12, OT‑30, KP‑01).
- **AC‑1.5** Kasiyer ve mutfak hesapları reddedilir (OT‑14, KP‑03).
- **AC‑1.6** Para `1.234,50 ₺`; tarih bugünse yalnız saat; arama Türkçe harf ve büyük/küçük harf ayırmaz; baş harfler ad ve soyaddan (OT‑01, OT‑02, OT‑03, OT‑05).
- **AC‑1.7** Sunucunun oturum çerezi saklanır, sonraki isteklerde gider, çıkışta silinir (OT‑11).
- **AC‑1.8** Eski sürümden kalan rolsüz oturum Kurye oturumu sayılır (OT‑16).

## Kapsam Dışı
- Veri telefonda saklanmaz (çevrimdışı çalışma yok).
- Kasiyer ve mutfak rolleri mobilde yok; web panelini kullanır.

## Çıktılar
`lib/main.dart`, `lib/core/api_client.dart`, `lib/core/session.dart`, `lib/core/theme.dart`,
`lib/core/format.dart`, `lib/screens/home_for_role.dart`, `pubspec.yaml`, `android/app/src/*/AndroidManifest.xml`
