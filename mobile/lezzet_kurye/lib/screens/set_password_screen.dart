// PDD kaydı: geriye-donuk-2026-12-03-01 (docs/prompts, geriye dönük)
import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../core/session.dart';
import '../core/theme.dart';
import '../widgets/gradient_button.dart';
import 'home_for_role.dart';
import 'login_screen.dart';

/// Yöneticinin açtığı hesapla ilk giriş: e-postayla gelen geçici şifre yerine kendi şifresini belirler.
/// Geçici şifre giriş ekranında yazıldığı için tekrar sorulmaz. Vazgeçerse oturum kapanır.
class SetPasswordScreen extends StatefulWidget {
  const SetPasswordScreen({super.key, required this.temporaryPassword});

  final String temporaryPassword;

  @override
  State<SetPasswordScreen> createState() => _SetPasswordScreenState();
}

class _SetPasswordScreenState extends State<SetPasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _password = TextEditingController();
  final _password2 = TextEditingController();
  final _session = AppSession.instance;

  bool _obscure = true;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    _password2.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await _session.setInitialPassword(widget.temporaryPassword, _password.text);
      if (!mounted) return;
      Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => homeForRole()));
    } on UnauthorizedException catch (e) {
      await _backToLogin(e.message);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _backToLogin([String? message]) async {
    await _session.logout();
    if (!mounted) return;
    Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => LoginScreen(message: message)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Şifrenizi belirleyin'),
        leading: IconButton(
          tooltip: 'Vazgeç ve çıkış yap',
          icon: const Icon(Icons.close_rounded),
          onPressed: _loading ? null : () => _backToLogin(),
        ),
      ),
      body: AppBackground(
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Icon(Icons.key_rounded, size: 44, color: AppColors.accent),
                      const SizedBox(height: 14),
                      Text('Merhaba ${_session.fullName}',
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
                      const SizedBox(height: 6),
                      const Text(
                        'Hesabınız yöneticiniz tarafından geçici bir şifreyle açıldı. Devam etmeden önce yalnızca sizin bildiğiniz bir şifre belirleyin.',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: AppColors.muted, height: 1.4),
                      ),
                      const SizedBox(height: 24),
                      if (_error != null) ...[
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AppColors.tint(AppColors.danger, 0.12),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: AppColors.tint(AppColors.danger, 0.35)),
                          ),
                          child: Text(_error!, style: const TextStyle(color: AppColors.text)),
                        ),
                        const SizedBox(height: 16),
                      ],
                      TextFormField(
                        controller: _password,
                        obscureText: _obscure,
                        textInputAction: TextInputAction.next,
                        decoration: InputDecoration(
                          labelText: 'Yeni şifre',
                          helperText: 'En az 6 karakter',
                          prefixIcon: const Icon(Icons.lock_outline_rounded),
                          suffixIcon: IconButton(
                            tooltip: _obscure ? 'Şifreyi göster' : 'Şifreyi gizle',
                            icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                            onPressed: () => setState(() => _obscure = !_obscure),
                          ),
                        ),
                        validator: (v) {
                          if (v == null || v.length < 6) return 'Şifre en az 6 karakter olmalıdır.';
                          if (v == widget.temporaryPassword) return 'Geçici şifreden farklı bir şifre seçin.';
                          return null;
                        },
                      ),
                      const SizedBox(height: 14),
                      TextFormField(
                        controller: _password2,
                        obscureText: _obscure,
                        textInputAction: TextInputAction.done,
                        onFieldSubmitted: (_) => _save(),
                        decoration: const InputDecoration(
                          labelText: 'Yeni şifre (tekrar)',
                          prefixIcon: Icon(Icons.lock_outline_rounded),
                        ),
                        validator: (v) => v != _password.text ? 'Şifreler aynı değil.' : null,
                      ),
                      const SizedBox(height: 24),
                      GradientButton(
                        onPressed: _loading ? null : _save,
                        loading: _loading,
                        label: 'Şifremi kaydet',
                        icon: Icons.check_rounded,
                      ),
                    ],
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
