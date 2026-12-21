import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../core/theme.dart';
import '../screens/login_screen.dart';

/// Bütün rollerin ekranlarında ortak geri bildirim parçaları (docs/05-arayuz-kurallari.md, bölüm 4 ve 5).

/// Oturum düştüğünde (401) ya da çıkışta: oturum silinir, giriş ekranı açılır, geri dönülemez.
Future<void> goToLogin(BuildContext context, String? message) async {
  await AppSession.instance.logout();
  if (!context.mounted) return;
  Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute(builder: (_) => LoginScreen(message: message)),
    (_) => false,
  );
}

/// Ana ekranlarda geri tuşu: ilk basışta "Çıkmak için tekrar geri tuşuna basın." yazar, 2 saniye içinde ikinci
/// basışta uygulama kapanır. [onBack] true dönerse geri tuşunu ekran kendisi kullanmıştır (ör. ilk sekmeye dönmek).
class ExitGuard extends StatefulWidget {
  const ExitGuard({super.key, required this.child, this.onBack});

  final Widget child;
  final bool Function()? onBack;

  @override
  State<ExitGuard> createState() => _ExitGuardState();
}

class _ExitGuardState extends State<ExitGuard> {
  static const _window = Duration(seconds: 2);
  DateTime? _lastPress;

  void _handleBack() {
    if (widget.onBack?.call() == true) return;
    final now = DateTime.now();
    if (_lastPress != null && now.difference(_lastPress!) < _window) {
      ScaffoldMessenger.of(context).hideCurrentSnackBar();
      SystemNavigator.pop();
      return;
    }
    _lastPress = now;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(const SnackBar(
        content: Text('Çıkmak için tekrar geri tuşuna basın.'),
        backgroundColor: AppColors.surfaceHigh,
        duration: _window,
      ));
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _handleBack();
      },
      child: widget.child,
    );
  }
}

/// İşlem sonucu şeridi: başarı yeşil, hata kırmızı.
void showMessage(BuildContext context, String message, {bool success = false}) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      // Canlı yeşil ve kırmızı üstünde beyaz yazı okunmuyor
      content: Text(message, style: const TextStyle(color: AppColors.background, fontWeight: FontWeight.w600)),
      backgroundColor: success ? AppColors.ready : AppColors.danger,
    ),
  );
}

/// Liste boşken ya da veri hiç yüklenemediğinde gösterilen kart.
class EmptyCard extends StatelessWidget {
  const EmptyCard({super.key, required this.icon, required this.title, this.subtitle, this.action});

  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
        child: Column(children: [
          Icon(icon, size: 40, color: AppColors.subtle),
          const SizedBox(height: 10),
          Text(title, textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.muted)),
          if (subtitle != null) ...[
            const SizedBox(height: 2),
            Text(subtitle!, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.subtle, fontSize: 13)),
          ],
          if (action != null) ...[const SizedBox(height: 14), action!],
        ]),
      ),
    );
  }
}

/// Eski veri gösterilirken yenileme başarısız olduysa listenin üstündeki uyarı şeridi:
/// kullanıcı ekrandaki bilginin güncel olmayabileceğini görür.
class ConnectionWarning extends StatelessWidget {
  const ConnectionWarning({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: AppColors.tint(AppColors.kitchen, 0.12), borderRadius: BorderRadius.circular(12)),
      child: Row(
        children: [
          const Icon(Icons.wifi_off, color: AppColors.kitchen, size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Text('$message Gösterilen bilgi güncel olmayabilir.',
                style: const TextStyle(color: AppColors.kitchen, fontSize: 13)),
          ),
        ],
      ),
    );
  }
}

/// Sağ üstteki profil düğmesi: baş harfler, "Profil" yazısı ve ayar simgesi; ayarların açıldığı bakınca anlaşılır.
class ProfileButton extends StatelessWidget {
  const ProfileButton({super.key, required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, right: 16),
      child: Center(
        child: Tooltip(
          message: 'Profil ayarları',
          child: Material(
            color: AppColors.surfaceHigh,
            shape: const StadiumBorder(side: BorderSide(color: AppColors.border)),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: onPressed,
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 48),
                child: Padding(
                  padding: const EdgeInsets.only(left: 7, right: 14),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    CircleAvatar(
                      radius: 17,
                      backgroundColor: AppColors.brandBright,
                      child: Text(
                        initials(AppSession.instance.fullName),
                        textScaler: TextScaler.noScaling,
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13),
                      ),
                    ),
                    const SizedBox(width: 9),
                    const Text('Profil', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                    const SizedBox(width: 7),
                    const Icon(Icons.settings_outlined, size: 18, color: AppColors.accent),
                  ]),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
