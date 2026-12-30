// P-1.5 – Başlangıç ve role göre ana ekran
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
