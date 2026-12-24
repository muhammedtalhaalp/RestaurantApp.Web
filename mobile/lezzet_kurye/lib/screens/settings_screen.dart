// PDD kaydı: 2026-12-21-02 (docs/prompts)
import 'package:flutter/material.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../core/api_client.dart';
import '../core/session.dart';
import '../core/theme.dart';
import '../services/push_service.dart';
import '../widgets/feedback.dart';
import '../widgets/report_widgets.dart';
import '../widgets/server_address_dialog.dart';

/// Ayarlar (PROF-03): telefona bildirim gelsin mi, sunucu adresi, uygulama sürümü. Değerler telefonda saklanır;
/// yalnız bildirimi kapatmak sunucudaki cihaz kaydını siler (`/Device/UnregisterToken`, logout=false).
class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _session = AppSession.instance;
  final _push = PushService.instance;

  bool _savingPush = false;
  String? _version;

  @override
  void initState() {
    super.initState();
    PackageInfo.fromPlatform().then((info) {
      if (mounted) setState(() => _version = '${info.version} (${info.buildNumber})');
    }).catchError((_) {
      if (mounted) setState(() => _version = '—');
    });
  }

  Future<void> _togglePush(bool value) async {
    setState(() => _savingPush = true);
    try {
      await _push.setEnabled(value);
      if (mounted) {
        showMessage(context, value ? 'Bildirimler açıldı.' : 'Bildirimler kapatıldı. Bu telefona bildirim gelmeyecek.',
            success: true);
      }
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message);
    } finally {
      if (mounted) setState(() => _savingPush = false);
    }
  }

  Future<void> _changeServer() async {
    final url = await showServerAddressDialog(context, _session.api.baseUrl);
    if (url == null || url == _session.api.baseUrl || !mounted) return;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Sunucu değişsin mi?'),
        content: Text('Yeni adres: $url\n\nOturumunuz kapanır; yeni sunucuda tekrar giriş yapmanız gerekir.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Değiştir')),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    // Önce eski sunucudan çıkılır (bildirim kaydı orada silinsin), sonra adres değişir
    await _session.logout();
    await _session.setBaseUrl(url);
    if (mounted) goToLogin(context, 'Sunucu adresi değişti. Lütfen tekrar giriş yapın.');
  }

  @override
  Widget build(BuildContext context) {
    // Admin'e bildirim gönderilmez; bildirim altyapısı başlatılamadıysa da ayarın anlamı yok
    final showPush = !_session.isAdmin && _push.isAvailable;
    return AppBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: const Text('Ayarlar', style: TextStyle(fontWeight: FontWeight.w700))),
        body: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (showPush) ...[
              ReportSection(
                icon: Icons.notifications_outlined,
                title: 'Bildirimler',
                child: SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Telefona bildirim gelsin', style: TextStyle(fontWeight: FontWeight.w600)),
                  subtitle: Text(
                    _session.isWaiter
                        ? 'Masa siparişi hazır olunca. Kapalıyken bildirimler yine zildeki listede görünür.'
                        : 'Teslimat atanınca, hazır olunca ya da iptal edilince. Kapalıyken bildirimler yine zildeki listede görünür.',
                    style: const TextStyle(fontSize: 13, color: AppColors.muted),
                  ),
                  // Temadaki kırmızı "Acil sipariş" içindir; burada açık hâli marka rengi
                  activeTrackColor: AppColors.accent,
                  activeThumbColor: Colors.white,
                  value: _push.enabled,
                  onChanged: _savingPush ? null : _togglePush,
                ),
              ),
              const SizedBox(height: 12),
            ],
            ReportSection(
              icon: Icons.dns_outlined,
              title: 'Sunucu',
              subtitle: 'Uygulamanın bağlandığı LezzetPOS adresi.',
              child: Row(children: [
                Expanded(
                  child: Text(_session.api.baseUrl,
                      style: const TextStyle(fontWeight: FontWeight.w600), overflow: TextOverflow.ellipsis, maxLines: 2),
                ),
                const SizedBox(width: 8),
                OutlinedButton(
                  // Temadaki düğme tam genişliktir; satırın içinde kendi boyunda kalsın
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48)),
                  onPressed: _changeServer,
                  child: const Text('Değiştir'),
                ),
              ]),
            ),
            const SizedBox(height: 12),
            ReportSection(
              icon: Icons.info_outline,
              title: 'Uygulama',
              child: Column(children: [
                const ReportLine(label: 'Ad', value: 'LezzetPOS Personel'),
                ReportLine(label: 'Sürüm', value: _version ?? '…'),
              ]),
            ),
          ],
        ),
      ),
    );
  }
}
