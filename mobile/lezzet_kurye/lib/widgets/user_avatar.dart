// PDD kaydı: 2026-12-23-01 (docs/prompts)
import 'package:flutter/material.dart';

import '../core/format.dart';
import '../core/session.dart';
import '../core/theme.dart';

/// Uygulamadaki hazır profil avatarları (`assets/avatars/a01.png` … `a30.png`).
/// 30 yemek karakteri bu proje için çizildi (`tools/avatars/yemek-avatarlari.mjs`); lisans ya da atıf gerekmez.
/// Seçim sunucuda saklanır (`AppUsers.AvatarKey`, `/Auth/SetAvatar`); sunucu da aynı 30 anahtarı kabul eder.
class Avatars {
  static const count = 30;
  static final keys = List.generate(count, (i) => 'a${(i + 1).toString().padLeft(2, '0')}');

  static bool isValid(String? key) => key != null && keys.contains(key);
  static String asset(String key) => 'assets/avatars/$key.png';
}

/// Kişinin avatarı; seçilmemişse adının baş harfleri (eski görünüm).
class UserAvatar extends StatelessWidget {
  const UserAvatar({super.key, required this.name, this.avatar, this.radius = 20, this.dimmed = false});

  final String name;
  final String? avatar;
  final double radius;

  /// İşten ayrılan personel: soluk gösterilir.
  final bool dimmed;

  @override
  Widget build(BuildContext context) {
    final Widget circle;
    if (Avatars.isValid(avatar)) {
      circle = CircleAvatar(
        radius: radius,
        backgroundColor: AppColors.surfaceHigh,
        backgroundImage: AssetImage(Avatars.asset(avatar!)),
      );
    } else {
      circle = CircleAvatar(
        radius: radius,
        backgroundColor: dimmed ? AppColors.surfaceHigh : AppColors.brandBright,
        child: Text(
          initials(name),
          textScaler: TextScaler.noScaling,
          style: TextStyle(
            color: dimmed ? AppColors.muted : Colors.white,
            fontWeight: FontWeight.w700,
            fontSize: radius * 0.72,
          ),
        ),
      );
    }
    return dimmed && Avatars.isValid(avatar) ? Opacity(opacity: 0.45, child: circle) : circle;
  }
}

/// Giriş yapan kullanıcının avatarı; profilde değiştirilince her ekranda hemen yenilenir.
class MyAvatar extends StatelessWidget {
  const MyAvatar({super.key, this.radius = 20});

  final double radius;

  @override
  Widget build(BuildContext context) {
    final session = AppSession.instance;
    return ValueListenableBuilder<String?>(
      valueListenable: session.avatar,
      builder: (context, avatar, _) => UserAvatar(name: session.fullName, avatar: avatar, radius: radius),
    );
  }
}

/// Avatar seçme penceresi: 30 avatar ve "Baş harflerim". Seçilen anahtar döner (baş harfler için boş metin);
/// pencere kapatılırsa null.
Future<String?> showAvatarPicker(BuildContext context, {String? current, required String name}) {
  return showModalBottomSheet<String>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    backgroundColor: AppColors.surface,
    builder: (context) => _AvatarPicker(current: current, name: name),
  );
}

class _AvatarPicker extends StatelessWidget {
  const _AvatarPicker({required this.current, required this.name});

  final String? current;
  final String name;

  @override
  Widget build(BuildContext context) {
    final selected = Avatars.isValid(current) ? current! : '';
    return SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.8),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 0, 20, 4),
              child: Text('Avatarını seç', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
            ),
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 0, 20, 12),
              child: Text('Profilinde ve personel listesinde görünür.',
                  style: TextStyle(fontSize: 13, color: AppColors.muted)),
            ),
            Flexible(
              child: GridView.count(
                shrinkWrap: true,
                crossAxisCount: 5,
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                children: [
                  _option(context, '', selected, UserAvatar(name: name, radius: 40), 'Baş harflerim'),
                  for (final key in Avatars.keys)
                    _option(context, key, selected, UserAvatar(name: name, avatar: key, radius: 40), 'Avatar ${key.substring(1)}'),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _option(BuildContext context, String key, String selected, Widget avatar, String label) {
    final isSelected = key == selected;
    return Semantics(
      button: true,
      selected: isSelected,
      label: label,
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: () => Navigator.of(context).pop(key),
        child: Container(
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(color: isSelected ? AppColors.accent : Colors.transparent, width: 3),
          ),
          child: FittedBox(child: ExcludeSemantics(child: avatar)),
        ),
      ),
    );
  }
}
