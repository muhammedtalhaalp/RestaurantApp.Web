// PDD kaydı: geriye-donuk-2026-10-28-01 (docs/prompts, geriye dönük)
// Değiştiren kayıtlar: geriye-donuk-2026-10-31-02, 2026-12-09-02, 2026-12-17-02, 2026-12-17-03, 2026-12-19-01
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Web paneliyle aynı yazı tipi.
const _fontFamily = 'PlusJakartaSans';

/// Uygulamanın koyu, premium tasarım dili. Marka rengi web paneliyle aynı (#4A154B); koyu zeminde okunması
/// için yazı ve simgelerde onun açık tonu [accent] kullanılır. Ekranlar renkleri buradan alır, elle yazmaz.
class AppColors {
  // Zemin ve yüzeyler (koyudan açığa)
  static const background = Color(0xFF0E0911);
  static const surface = Color(0xFF19111D);
  static const surfaceHigh = Color(0xFF241829);
  static const border = Color(0x1FFFFFFF);

  // Yazılar
  static const text = Color(0xFFF6F1F8);
  static const muted = Color(0xFFA99DB0);
  static const subtle = Color(0xFF6E6375);

  // Marka
  static const brand = Color(0xFF4A154B);
  static const brandBright = Color(0xFF7B2D7E);
  static const accent = Color(0xFFD9A6E3);

  // Durumlar (koyu zeminde canlı)
  static const kitchen = Color(0xFFF5A524);
  static const ready = Color(0xFF2FD67B);
  static const onTheWay = Color(0xFF4C9BFF);
  static const danger = Color(0xFFFF6B6B);
  static const cash = Color(0xFFF27A1A);   // kuryenin elindeki nakit

  /// Tamamlama eylemlerinin (servis ettim, teslim ettim) yeşil geçişi.
  static const readyGradient = [Color(0xFF34E089), Color(0xFF13A456)];

  /// Bir rengin yüzey üzerindeki saydam tonu (rozet, ikon kutusu, vurgulu kart zemini).
  static Color tint(Color color, [double alpha = 0.14]) => color.withValues(alpha: alpha);

  /// Marka geçişi: düğmeler ve vurgu alanları.
  static const brandGradient = LinearGradient(
    colors: [brandBright, brand],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  /// Öne çıkan kartın ([HeroCard]) koyu geçişi; üstündeki yeşil ve kırmızı değerler okunur kalır.
  static const heroGradient = LinearGradient(
    colors: [Color(0xFF64246A), Color(0xFF2B1030)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
}

/// Sayfa zemini: üstten hafif mor ışık. İçerik telefonun alt tuşlarının (geri, ana ekran) üstünde biter,
/// zemin altlarında devam eder.
class AppBackground extends StatelessWidget {
  const AppBackground({super.key, required this.child, this.avoidSystemBar = true});

  final Widget child;

  /// Alt gezinme çubuğu olan ekranlarda false: tuşların boşluğunu çubuk kendisi bırakır.
  final bool avoidSystemBar;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        gradient: RadialGradient(
          center: Alignment(-0.6, -1.1),
          radius: 1.4,
          colors: [Color(0xFF3A1240), AppColors.background],
          stops: [0, 0.65],
        ),
      ),
      child: SafeArea(top: false, bottom: avoidSystemBar, child: child),
    );
  }
}

ThemeData buildAppTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: AppColors.brand,
    brightness: Brightness.dark,
  ).copyWith(
    primary: AppColors.accent,
    onPrimary: AppColors.background,
    secondary: AppColors.accent,
    surface: AppColors.surface,
    onSurface: AppColors.text,
    error: AppColors.danger,
  );

  final inputBorder = OutlineInputBorder(
    borderRadius: BorderRadius.circular(14),
    borderSide: const BorderSide(color: AppColors.border),
  );

  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    fontFamily: _fontFamily,
    colorScheme: scheme,
    scaffoldBackgroundColor: AppColors.background,
    canvasColor: AppColors.surface,
    dividerColor: AppColors.border,
    textTheme: ThemeData.dark().textTheme.apply(fontFamily: _fontFamily, bodyColor: AppColors.text, displayColor: AppColors.text),
    appBarTheme: const AppBarTheme(
      backgroundColor: Colors.transparent,
      foregroundColor: AppColors.text,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      // Telefonun alt tuşlarının arkasında uygulamanın zemini görünür
      systemOverlayStyle: SystemUiOverlayStyle(
        statusBarColor: Colors.transparent,
        statusBarIconBrightness: Brightness.light,
        statusBarBrightness: Brightness.dark,
        systemNavigationBarColor: Colors.transparent,
        systemNavigationBarIconBrightness: Brightness.light,
        systemNavigationBarContrastEnforced: false,
      ),
    ),
    cardTheme: CardThemeData(
      color: AppColors.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: const BorderSide(color: AppColors.border),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: AppColors.surfaceHigh,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      labelStyle: const TextStyle(color: AppColors.muted),
      hintStyle: const TextStyle(color: AppColors.subtle),
      prefixIconColor: AppColors.muted,
      suffixIconColor: AppColors.muted,
      border: inputBorder,
      enabledBorder: inputBorder,
      focusedBorder: inputBorder.copyWith(borderSide: const BorderSide(color: AppColors.accent, width: 1.4)),
      errorBorder: inputBorder.copyWith(borderSide: const BorderSide(color: AppColors.danger)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: AppColors.brandBright,
        foregroundColor: Colors.white,
        disabledBackgroundColor: AppColors.surfaceHigh,
        disabledForegroundColor: AppColors.subtle,
        minimumSize: const Size.fromHeight(54),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        textStyle: const TextStyle(fontFamily: _fontFamily, fontSize: 16, fontWeight: FontWeight.w700, letterSpacing: 0.2),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.text,
        side: const BorderSide(color: AppColors.border),
        minimumSize: const Size.fromHeight(48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        textStyle: const TextStyle(fontFamily: _fontFamily, fontWeight: FontWeight.w600),
      ),
    ),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: AppColors.accent)),
    chipTheme: ChipThemeData(
      backgroundColor: AppColors.surfaceHigh,
      side: const BorderSide(color: AppColors.border),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
      labelStyle: const TextStyle(fontFamily: _fontFamily, color: AppColors.text, fontWeight: FontWeight.w600),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: AppColors.surface,
      indicatorColor: AppColors.tint(AppColors.accent, 0.18),
      surfaceTintColor: Colors.transparent,
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontFamily: _fontFamily,
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: states.contains(WidgetState.selected) ? AppColors.accent : AppColors.muted,
        ),
      ),
      iconTheme: WidgetStateProperty.resolveWith(
        (states) => IconThemeData(color: states.contains(WidgetState.selected) ? AppColors.accent : AppColors.muted),
      ),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: AppColors.surface,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      dragHandleColor: AppColors.subtle,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    ),
    datePickerTheme: const DatePickerThemeData(backgroundColor: AppColors.surfaceHigh),
    dialogTheme: DialogThemeData(
      backgroundColor: AppColors.surfaceHigh,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      titleTextStyle: const TextStyle(
          fontFamily: _fontFamily, color: AppColors.text, fontSize: 19, fontWeight: FontWeight.w700, height: 1.3),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: AppColors.surfaceHigh,
      contentTextStyle: const TextStyle(fontFamily: _fontFamily, color: AppColors.text, fontWeight: FontWeight.w500),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
    switchTheme: SwitchThemeData(
      trackColor: WidgetStateProperty.resolveWith(
        (states) => states.contains(WidgetState.selected) ? AppColors.danger : AppColors.surfaceHigh,
      ),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: AppColors.accent),
    listTileTheme: const ListTileThemeData(textColor: AppColors.text, iconColor: AppColors.muted),
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {TargetPlatform.android: FadeForwardsPageTransitionsBuilder()},
    ),
  );
}
