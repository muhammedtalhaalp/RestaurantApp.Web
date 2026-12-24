// PDD kaydı: 2026-12-15-01 (docs/prompts)
import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../core/session.dart';
import '../widgets/auth_form.dart';
import '../widgets/gradient_button.dart';
import 'home_for_role.dart';
import 'login_screen.dart';

/// Yeni restoran kaydı (AUTH-07): form → e-postaya gelen 6 haneli kod. Kod doğrulanınca restoran ve Admin hesabı
/// açılır, aynı bilgilerle giriş yapılır. Web karşılığı: giriş sayfasındaki kayıt formu (aynı uç noktalar).
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _codeFormKey = GlobalKey<FormState>();
  final _company = TextEditingController();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _repeat = TextEditingController();
  final _code = TextEditingController();
  final _session = AppSession.instance;

  bool _codeStep = false;
  bool _loading = false;
  String? _error;
  String? _info;

  @override
  void dispose() {
    for (final c in [_company, _name, _email, _password, _repeat, _code]) {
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

  Future<void> _register() async {
    if (_loading || !_formKey.currentState!.validate()) return;
    _start();
    try {
      final message = await _session.register(
        companyName: _company.text,
        fullName: _name.text,
        email: _email.text,
        password: _password.text,
      );
      if (!mounted) return;
      setState(() {
        _code.clear();
        _codeStep = true;
        _info = message;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _verify() async {
    if (_loading || !_codeFormKey.currentState!.validate()) return;
    _start();
    try {
      await _session.verifyRegistration(_code.text);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.message;
        _code.clear();
      });
      return;
    }

    // Hesap açıldı; buradan sonraki bir hata kaydı geri almaz, kullanıcı giriş ekranından devam eder
    Widget next;
    try {
      await _session.login(_email.text, _password.text);
      next = homeForRole();
    } on ApiException {
      next = const LoginScreen(notice: 'Kaydınız tamamlandı. E-posta ve şifrenizle giriş yapabilirsiniz.');
    }
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute(builder: (_) => next), (_) => false);
  }

  Future<bool> _resend() async {
    try {
      final message = await _session.resendRegistrationCode();
      if (mounted) {
        setState(() {
          _error = null;
          _info = message;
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

  void _backToForm() {
    if (_loading) return;
    setState(() {
      _codeStep = false;
      _error = _info = null;
    });
  }

  @override
  Widget build(BuildContext context) => _codeStep ? _codePage() : _formPage();

  Widget _formPage() {
    return AuthFormPage(
      appBarTitle: 'Kayıt ol',
      icon: Icons.storefront_outlined,
      title: 'Restoranınızı kaydedin',
      subtitle: '14 gün ücretsiz deneyin. Yönetici hesabı sizin adınıza açılır.',
      formKey: _formKey,
      error: _error,
      info: _info,
      children: [
        TextFormField(
          controller: _company,
          textCapitalization: TextCapitalization.words,
          textInputAction: TextInputAction.next,
          decoration: const InputDecoration(labelText: 'Restoran adı', prefixIcon: Icon(Icons.storefront_outlined)),
          validator: (v) => _required(v, 'Restoran adını girin.', 150),
        ),
        const SizedBox(height: 14),
        TextFormField(
          controller: _name,
          textCapitalization: TextCapitalization.words,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.name],
          decoration: const InputDecoration(labelText: 'Ad soyad', prefixIcon: Icon(Icons.badge_outlined)),
          validator: (v) => _required(v, 'Adınızı ve soyadınızı girin.', 100),
        ),
        const SizedBox(height: 14),
        TextFormField(
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          autocorrect: false,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.email],
          decoration: const InputDecoration(
            labelText: 'E-posta',
            helperText: 'Doğrulama kodu bu adrese gönderilir.',
            prefixIcon: Icon(Icons.alternate_email),
          ),
          validator: validateEmail,
        ),
        const SizedBox(height: 14),
        NewPasswordFields(password: _password, repeat: _repeat, onSubmitted: _register, label: 'Şifre'),
        const SizedBox(height: 24),
        GradientButton(
          onPressed: _loading ? null : _register,
          loading: _loading,
          label: 'Kod gönder',
          icon: Icons.arrow_forward_rounded,
          trailingIcon: true,
        ),
      ],
    );
  }

  Widget _codePage() {
    return AuthFormPage(
      appBarTitle: 'E-postanızı doğrulayın',
      icon: Icons.mark_email_unread_outlined,
      title: 'Kodu girin',
      subtitle: '${_email.text.trim()} adresine gelen 6 haneli kodu yazın. Kod 10 dakika geçerlidir.',
      formKey: _codeFormKey,
      error: _error,
      info: _info,
      onBack: _backToForm,
      children: [
        EmailCodeField(controller: _code, onSubmitted: _verify),
        const SizedBox(height: 24),
        GradientButton(
          onPressed: _loading ? null : _verify,
          loading: _loading,
          label: 'Kaydı tamamla',
          icon: Icons.check_rounded,
        ),
        const SizedBox(height: 8),
        ResendCodeButton(onResend: _loading ? null : _resend),
        // Kod iptal olduğunda (5 yanlış, süre doldu) da buradan forma dönülür; yazılanlar durur
        TextButton(onPressed: _loading ? null : _backToForm, child: const Text('Forma dön')),
      ],
    );
  }

  String? _required(String? v, String message, int max) {
    final value = v?.trim() ?? '';
    if (value.isEmpty) return message;
    return value.length > max ? 'En fazla $max karakter olabilir.' : null;
  }
}
