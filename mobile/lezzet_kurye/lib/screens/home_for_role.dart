import 'package:flutter/widgets.dart';

import '../core/session.dart';
import 'admin/admin_home_screen.dart';
import 'deliveries_screen.dart';
import 'waiter/waiter_home_screen.dart';

/// Girişten sonra açılan ana ekran: Admin yönetici ekranını, garson masaları, kurye teslimatları görür.
Widget homeForRole() {
  final session = AppSession.instance;
  if (session.isAdmin) return const AdminHomeScreen();
  return session.isWaiter ? const WaiterHomeScreen() : const DeliveriesScreen();
}
