import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/feedback.dart';
import '../profile_screen.dart';

/// Admin'in ana ekranı. Şimdilik karşılama ve restoran adı; özet kutuları ve rapor kartları
/// docs/modules/admin-raporlar.md'deki ekranlarla eklenecek. Admin'e giden bildirim olmadığı için telefon
/// bildirime kaydedilmez.
class AdminHomeScreen extends StatefulWidget {
  const AdminHomeScreen({super.key});

  @override
  State<AdminHomeScreen> createState() => _AdminHomeScreenState();
}

class _AdminHomeScreenState extends State<AdminHomeScreen> {
  final _session = AppSession.instance;

  UserProfile? _profile;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final profile = await _session.fetchProfile();
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _error = null;
      });
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _openProfile() async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ProfileScreen()));
    if (mounted) _load();
  }

  @override
  Widget build(BuildContext context) {
    return AppBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          titleSpacing: 16,
          title: const Text('Yönetici', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 19)),
          actions: [ProfileButton(onPressed: _openProfile)],
        ),
        body: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            children: _content(),
          ),
        ),
      ),
    );
  }

  List<Widget> _content() {
    final profile = _profile;
    if (profile == null) {
      return [
        if (_error == null)
          const Padding(padding: EdgeInsets.only(top: 120), child: Center(child: CircularProgressIndicator()))
        else
          EmptyCard(
            icon: Icons.wifi_off,
            title: _error!,
            action: OutlinedButton(onPressed: _load, child: const Text('Tekrar Dene')),
          ),
      ];
    }
    return [
      if (_error != null) ...[ConnectionWarning(message: _error!), const SizedBox(height: 12)],
      Card(
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Merhaba ${profile.fullName}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
              if (profile.companyName?.isNotEmpty == true) ...[
                const SizedBox(height: 8),
                Row(children: [
                  const Icon(Icons.storefront_outlined, size: 18, color: AppColors.accent),
                  const SizedBox(width: 8),
                  Expanded(child: Text(profile.companyName!, style: const TextStyle(color: AppColors.muted))),
                ]),
              ],
            ],
          ),
        ),
      ),
      const SizedBox(height: 12),
      const EmptyCard(
        icon: Icons.insights_outlined,
        title: 'Raporlar henüz telefonda değil',
        subtitle: 'Ciro, gün sonu ve personel için şimdilik web panelini kullanın.',
      ),
    ];
  }
}
