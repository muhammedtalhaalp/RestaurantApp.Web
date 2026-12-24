// PDD kaydı: 2026-12-17-02 (docs/prompts)
import 'package:flutter/material.dart';

import '../core/theme.dart';

/// Ekranın en önemli bilgisini taşıyan mor geçişli kart (ör. toplam ciro, masanın kalan tutarı, profil başlığı).
/// Bir ekranda en fazla bir tane bulunur.
class HeroCard extends StatelessWidget {
  const HeroCard({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        gradient: AppColors.heroGradient,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.accent.withValues(alpha: 0.22)),
        boxShadow: [
          BoxShadow(color: AppColors.brandBright.withValues(alpha: 0.28), blurRadius: 24, offset: const Offset(0, 10)),
        ],
      ),
      child: child,
    );
  }
}
