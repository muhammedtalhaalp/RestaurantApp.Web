// P-4.4 – Kayıt ve şifre formlarının ortak parçaları
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/theme.dart';

/// Giriş, kayıt ve şifremi unuttum ekranlarının ortak form parçaları.

/// Sunucudaki en kısa şifre (`RegisterViewModel`, `AuthController`).
const minPasswordLength = 6;

String? validateEmail(String? v) {
  final value = v?.trim() ?? '';
  if (value.isEmpty) return 'E-posta adresinizi girin.';
  if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value)) return 'Geçerli bir e-posta girin.';
  return null;
}

/// Formun üstünde kalan mesaj kutusu: hata kırmızı, bilgi yeşil.
class FormMessage extends StatelessWidget {
  const FormMessage(this.message, {super.key, this.success = false});

  final String message;
  final bool success;

  @override
  Widget build(BuildContext context) {
    final color = success ? AppColors.ready : AppColors.danger;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.tint(color, 0.12),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.tint(color, 0.35)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(success ? Icons.check_circle_outline_rounded : Icons.error_outline_rounded, color: color, size: 20),
          const SizedBox(width: 10),
          Expanded(child: Text(message, style: const TextStyle(color: AppColors.text, height: 1.35))),
        ],
      ),
    );
  }
}

/// Ortalanmış, kaydırılabilir form sayfası: simge, başlık, açıklama, mesajlar ve alanlar.
class AuthFormPage extends StatelessWidget {
  const AuthFormPage({
    super.key,
    required this.appBarTitle,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.formKey,
    required this.children,
    this.error,
    this.info,
    this.onBack,
  });

  final String appBarTitle;
  final IconData icon;
  final String title;
  final String subtitle;
  final GlobalKey<FormState> formKey;
  final List<Widget> children;
  final String? error;
  final String? info;

  /// Verilirse geri düğmesi sayfadan çıkmak yerine bunu çağırır (kod adımından önceki adıma dönmek için).
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: onBack == null,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) onBack?.call();
      },
      child: AppBackground(
        child: Scaffold(
          backgroundColor: Colors.transparent,
          appBar: AppBar(title: Text(appBarTitle, style: const TextStyle(fontWeight: FontWeight.w700))),
          body: SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(24),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: Form(
                    key: formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Icon(icon, size: 44, color: AppColors.accent),
                        const SizedBox(height: 14),
                        Text(title,
                            textAlign: TextAlign.center,
                            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
                        const SizedBox(height: 6),
                        Text(subtitle,
                            textAlign: TextAlign.center, style: const TextStyle(color: AppColors.muted, height: 1.4)),
                        const SizedBox(height: 24),
                        if (error != null) ...[FormMessage(error!), const SizedBox(height: 16)],
                        if (info != null) ...[FormMessage(info!, success: true), const SizedBox(height: 16)],
                        ...children,
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Yeni şifre ve tekrarı; "göster" düğmesi ikisini birlikte açar.
class NewPasswordFields extends StatefulWidget {
  const NewPasswordFields({
    super.key,
    required this.password,
    required this.repeat,
    required this.onSubmitted,
    this.label = 'Yeni şifre',
  });

  final TextEditingController password;
  final TextEditingController repeat;
  final VoidCallback onSubmitted;
  final String label;

  @override
  State<NewPasswordFields> createState() => _NewPasswordFieldsState();
}

class _NewPasswordFieldsState extends State<NewPasswordFields> {
  bool _obscure = true;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextFormField(
          controller: widget.password,
          obscureText: _obscure,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.newPassword],
          decoration: InputDecoration(
            labelText: widget.label,
            helperText: 'En az $minPasswordLength karakter',
            prefixIcon: const Icon(Icons.lock_outline_rounded),
            suffixIcon: IconButton(
              tooltip: _obscure ? 'Şifreyi göster' : 'Şifreyi gizle',
              icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
              onPressed: () => setState(() => _obscure = !_obscure),
            ),
          ),
          validator: (v) =>
              (v ?? '').length < minPasswordLength ? 'Şifre en az $minPasswordLength karakter olmalıdır.' : null,
        ),
        const SizedBox(height: 14),
        TextFormField(
          controller: widget.repeat,
          obscureText: _obscure,
          textInputAction: TextInputAction.done,
          onFieldSubmitted: (_) => widget.onSubmitted(),
          decoration: InputDecoration(
            labelText: '${widget.label} (tekrar)',
            prefixIcon: const Icon(Icons.lock_outline_rounded),
          ),
          validator: (v) => v != widget.password.text ? 'Şifreler aynı değil.' : null,
        ),
      ],
    );
  }
}

/// E-postayla gelen 6 haneli kod.
class EmailCodeField extends StatelessWidget {
  const EmailCodeField({super.key, required this.controller, this.onSubmitted});

  static const length = 6;

  final TextEditingController controller;
  final VoidCallback? onSubmitted;

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: controller,
      keyboardType: TextInputType.number,
      textInputAction: onSubmitted == null ? TextInputAction.next : TextInputAction.done,
      onFieldSubmitted: (_) => onSubmitted?.call(),
      autofillHints: const [AutofillHints.oneTimeCode],
      inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(length)],
      decoration: const InputDecoration(labelText: 'Doğrulama kodu', prefixIcon: Icon(Icons.pin_outlined)),
      validator: (v) => (v ?? '').length != length ? 'E-postanıza gelen $length haneli kodu girin.' : null,
    );
  }
}

/// "Kodu tekrar gönder": sunucu dakikada bir kod verdiği için geri sayım bitene kadar pasif.
/// [onResend] başarılıysa true döner ve geri sayım yeniden başlar.
class ResendCodeButton extends StatefulWidget {
  const ResendCodeButton({super.key, required this.onResend});

  final Future<bool> Function()? onResend;

  @override
  State<ResendCodeButton> createState() => _ResendCodeButtonState();
}

class _ResendCodeButtonState extends State<ResendCodeButton> {
  static const _waitSeconds = 60;

  Timer? _timer;
  int _left = 0;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _startCountdown();
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _startCountdown() {
    _timer?.cancel();
    _left = _waitSeconds;
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      setState(() => _left--);
      if (_left <= 0) timer.cancel();
    });
  }

  Future<void> _resend() async {
    setState(() => _sending = true);
    final sent = await widget.onResend!();
    if (!mounted) return;
    setState(() {
      _sending = false;
      if (sent) _startCountdown();
    });
  }

  @override
  Widget build(BuildContext context) {
    final enabled = _left <= 0 && !_sending && widget.onResend != null;
    return TextButton(
      onPressed: enabled ? _resend : null,
      child: Text(_left > 0 ? 'Kodu tekrar gönder ($_left sn)' : 'Kod gelmedi mi? Tekrar gönder'),
    );
  }
}
