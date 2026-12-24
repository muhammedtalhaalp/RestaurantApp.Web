// PDD kaydı: 2026-12-15-01 (docs/prompts)
import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../core/session.dart';
import '../widgets/auth_form.dart';
import '../widgets/gradient_button.dart';
import 'login_screen.dart';

/// Şifremi unuttum (AUTH-08): e-posta → 6 haneli kod ve yeni şifre. Sunucu, adres kayıtlı olmasa da aynı cevabı
/// verir; ekran da hesabın var olup olmadığını belli etmez.
class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key, this.email = ''});

  /// Giriş ekranında yazılmış e-posta (tekrar yazılmasın diye).
  final String email;

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _emailFormKey = GlobalKey<FormState>();
  final _resetFormKey = GlobalKey<FormState>();
  late final _email = TextEditingController(text: widget.email);
  final _code = TextEditingController();
  final _password = TextEditingController();
  final _repeat = TextEditingController();
  final _session = AppSession.instance;

  bool _codeStep = false;
  bool _loading = false;
  String? _error;
  String? _info;

  @override
  void dispose() {
    for (final c in [_email, _code, _password, _repeat]) {
      c.dispose();
    }
    super.dispose();
  }

  void _start() {
    FocusScope.of(context).unfocus();
    setState(() {
      _loading = true;
      _error = _info = null;
    });
  }

  Future<bool> _sendCode() async {
    try {
      final message = await _session.sendResetCode(_email.text);
      if (mounted) {
        setState(() {
          _error = null;
          _info = message;
          _codeStep = true;
        });
      }
      return true;
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _info = null;
          _error = e.message;
        });
      }
      return false;
    }
  }

  Future<void> _submitEmail() async {
    if (_loading || !_emailFormKey.currentState!.validate()) return;
    _start();
    await _sendCode();
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _reset() async {
    if (_loading || !_resetFormKey.currentState!.validate()) return;
    _start();
    try {
      final message = await _session.resetPassword(_email.text, _code.text, _password.text);
      if (!mounted) return;
      Navigator.of(context)
          .pushAndRemoveUntil(MaterialPageRoute(builder: (_) => LoginScreen(notice: message)), (_) => false);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _backToEmail() {
    if (_loading) return;
    setState(() {
      _codeStep = false;
      _error = _info = null;
      _code.clear();
    });
  }

  @override
  Widget build(BuildContext context) => _codeStep ? _resetPage() : _emailPage();

  Widget _emailPage() {
    return AuthFormPage(
      appBarTitle: 'Şifremi unuttum',
      icon: Icons.lock_reset_rounded,
      title: 'Şifrenizi yenileyin',
      subtitle: 'Hesabınızın e-posta adresini yazın; size 6 haneli bir kod gönderelim.',
      formKey: _emailFormKey,
      error: _error,
      info: _info,
      children: [
        TextFormField(
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          autocorrect: false,
          textInputAction: TextInputAction.done,
          onFieldSubmitted: (_) => _submitEmail(),
          autofillHints: const [AutofillHints.email],
          decoration: const InputDecoration(labelText: 'E-posta', prefixIcon: Icon(Icons.alternate_email)),
          validator: validateEmail,
        ),
        const SizedBox(height: 24),
        GradientButton(
          onPressed: _loading ? null : _submitEmail,
          loading: _loading,
          label: 'Kod gönder',
          icon: Icons.arrow_forward_rounded,
          trailingIcon: true,
        ),
      ],
    );
  }

  Widget _resetPage() {
    return AuthFormPage(
      appBarTitle: 'Şifremi unuttum',
      icon: Icons.key_rounded,
      title: 'Yeni şifrenizi belirleyin',
      subtitle: _email.text.trim(),
      formKey: _resetFormKey,
      error: _error,
      info: _info,
      onBack: _backToEmail,
      children: [
        EmailCodeField(controller: _code),
        const SizedBox(height: 14),
        NewPasswordFields(password: _password, repeat: _repeat, onSubmitted: _reset),
        const SizedBox(height: 24),
        GradientButton(
          onPressed: _loading ? null : _reset,
          loading: _loading,
          label: 'Şifremi değiştir',
          icon: Icons.check_rounded,
        ),
        const SizedBox(height: 8),
        ResendCodeButton(onResend: _loading ? null : _sendCode),
      ],
    );
  }
}
