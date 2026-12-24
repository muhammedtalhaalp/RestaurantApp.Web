// PDD kaydı: geriye-donuk-2026-10-31-01 (docs/prompts, geriye dönük)
// Değiştiren kayıtlar: 2026-12-15-01, 2026-12-21-01
import 'package:flutter/widgets.dart';

import '../widgets/feedback.dart';

import '../core/session.dart';
import 'admin/admin_home_screen.dart';
import 'deliveries_screen.dart';
import 'waiter/waiter_home_screen.dart';

/// Girişten sonra açılan ana ekran: Admin yönetici ekranını, garson masaları, kurye teslimatları görür.
Widget homeForRole() {
  final session = AppSession.instance;
  // Garson ekranı sekmeleri yüzünden çıkış onayını kendisi yönetir
  if (session.isWaiter) return const WaiterHomeScreen();
  return ExitGuard(child: session.isAdmin ? const AdminHomeScreen() : const DeliveriesScreen());
}
