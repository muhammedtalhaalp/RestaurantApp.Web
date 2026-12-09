import 'package:flutter/material.dart';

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

/// İşlem sonucu şeridi: başarı yeşil, hata kırmızı.
void showMessage(BuildContext context, String message, {bool success = false}) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text(message), backgroundColor: success ? AppColors.ready : AppColors.danger),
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

/// Sağ üstteki profil düğmesi: baş harfli yuvarlak, 48 px dokunma alanı, ekran okuyucu için "Profil".
class ProfileButton extends StatelessWidget {
  const ProfileButton({super.key, required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: 4),
      child: IconButton(
        tooltip: 'Profil',
        onPressed: onPressed,
        icon: CircleAvatar(
          radius: 18,
          backgroundColor: AppColors.brandBright,
          child: Text(
            initials(AppSession.instance.fullName),
            style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13),
          ),
        ),
      ),
    );
  }
}
