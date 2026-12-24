// PDD kaydı: 2026-12-21-02 (docs/prompts)
import 'package:flutter/material.dart';

import '../core/session.dart';
import '../core/theme.dart';

/// Sunucu adresi penceresi (giriş ekranı ve Ayarlar). Geçerli adresi (sonundaki "/" atılmış) ya da vazgeçilirse
/// null döner. Adres http:// ya da https:// ile başlamalıdır; yayın sürümü yalnız https ile konuşur.
Future<String?> showServerAddressDialog(BuildContext context, String current) {
  return showDialog<String>(context: context, builder: (_) => _ServerAddressDialog(current: current));
}

class _ServerAddressDialog extends StatefulWidget {
  const _ServerAddressDialog({required this.current});

  final String current;

  @override
  State<_ServerAddressDialog> createState() => _ServerAddressDialogState();
}

class _ServerAddressDialogState extends State<_ServerAddressDialog> {
  late final _controller = TextEditingController(text: widget.current);
  String? _error;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _save() {
    var url = _controller.text.trim();
    while (url.endsWith('/')) {
      url = url.substring(0, url.length - 1);
    }
    final uri = Uri.tryParse(url);
    if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https') || uri.host.isEmpty) {
      setState(() => _error = 'Adres http:// ya da https:// ile başlamalı. Örnek: https://lezzetpos.com');
      return;
    }
    Navigator.pop(context, url);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Sunucu Adresi'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'LezzetPOS sunucusunun adresi. Telefon USB ile bilgisayara bağlıysa varsayılan adres kullanılır.',
            style: TextStyle(fontSize: 13, color: AppColors.muted),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _controller,
            keyboardType: TextInputType.url,
            autocorrect: false,
            onSubmitted: (_) => _save(),
            decoration: InputDecoration(errorText: _error, errorMaxLines: 3),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context, AppSession.defaultBaseUrl),
          child: const Text('Varsayılan'),
        ),
        FilledButton(
          style: FilledButton.styleFrom(minimumSize: const Size(90, 44)),
          onPressed: _save,
          child: const Text('Kaydet'),
        ),
      ],
    );
  }
}
