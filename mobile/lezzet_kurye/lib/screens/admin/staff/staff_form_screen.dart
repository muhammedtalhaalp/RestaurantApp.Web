// PDD kaydı: 2026-12-17-03 (docs/prompts)
import 'package:flutter/material.dart';

import '../../../core/api_client.dart';
import '../../../core/theme.dart';
import '../../../models/staff_models.dart';
import '../../../services/staff_service.dart';
import '../../../widgets/auth_form.dart';
import '../../../widgets/feedback.dart';
import '../../../widgets/gradient_button.dart';

/// Personel ekleme ([member] null) ve düzenleme. İşlem başarılıysa sunucunun mesajıyla listeye döner.
class StaffFormScreen extends StatefulWidget {
  const StaffFormScreen({super.key, this.member});

  final StaffMember? member;

  @override
  State<StaffFormScreen> createState() => _StaffFormScreenState();
}

class _StaffFormScreenState extends State<StaffFormScreen> {
  static const _maxNameLength = 100; // sunucudaki sınır

  final _service = StaffService();
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.member?.fullName);
  late final _email = TextEditingController(text: widget.member?.email);
  late String? _role = widget.member?.role;

  /// İlk başarısız denemeden sonra hatalar yazdıkça güncellenir.
  bool _showErrors = false;
  bool _saving = false;
  bool _changingAccount = false;
  String? _error;

  StaffMember? get _member => widget.member;
  bool get _busy => _saving || _changingAccount;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) {
      setState(() => _showErrors = true);
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _saving = true;
      _error = null;
    });
    final member = _member;
    await _run(() async {
      if (member == null) {
        final message = await _service.add(fullName: _name.text, email: _email.text, role: _role!);
        // E-posta gitmediyse geçici şifre bu mesajdadır: okunmadan kaybolmasın
        if (mounted) await _showAdded(message);
        return null;
      }
      return _service.update(member.id, fullName: _name.text, email: _email.text, role: _role!);
    });
  }

  Future<void> _remove() async {
    final confirmed = await _confirm(
      title: '${_member!.fullName} işten çıkarılsın mı?',
      content: 'Bu kişi artık giriş yapamaz.\n\nSiparişlerde kaydı varsa adı raporlarda kalır ve isterseniz '
          'hesabını yeniden açabilirsiniz. Hiç kaydı yoksa tamamen silinir.',
      action: 'İşten Çıkar',
      danger: true,
    );
    if (confirmed) await _changeAccount(() => _service.remove(_member!.id));
  }

  Future<void> _activate() async {
    final confirmed = await _confirm(
      title: 'Hesap yeniden açılsın mı?',
      content: '${_member!.fullName} eski şifresiyle tekrar giriş yapabilecek.',
      action: 'Hesabı Aç',
    );
    if (confirmed) await _changeAccount(() => _service.activate(_member!.id));
  }

  Future<void> _changeAccount(Future<String> Function() action) async {
    setState(() {
      _changingAccount = true;
      _error = null;
    });
    await _run(action);
  }

  /// İşlem bitince [action]'ın mesajıyla listeye döner; hatada form olduğu gibi kalır.
  Future<void> _run(Future<String?> Function() action) async {
    try {
      final message = await action();
      if (mounted) Navigator.of(context).pop(message);
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _changingAccount = false;
          _error = e.message;
        });
      }
    }
  }

  Future<void> _showAdded(String message) {
    return showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (context) => AlertDialog(
        title: const Text('Personel eklendi'),
        content: SelectableText(message),
        actions: [
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(100, 48)),
            onPressed: () => Navigator.pop(context),
            child: const Text('Tamam'),
          ),
        ],
      ),
    );
  }

  Future<bool> _confirm({
    required String title,
    required String content,
    required String action,
    bool danger = false,
  }) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(content),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Vazgeç')),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: danger ? AppColors.danger : null,
              minimumSize: const Size(100, 48),
            ),
            onPressed: () => Navigator.pop(context, true),
            child: Text(action),
          ),
        ],
      ),
    );
    return confirmed == true && mounted;
  }

  @override
  Widget build(BuildContext context) {
    final member = _member;
    return AppBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(
          title: Text(member == null ? 'Personel Ekle' : 'Personeli Düzenle',
              style: const TextStyle(fontWeight: FontWeight.w700)),
        ),
        body: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Form(
            key: _form,
            autovalidateMode: _showErrors ? AutovalidateMode.always : AutovalidateMode.disabled,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              if (_error != null) ...[FormMessage(_error!), const SizedBox(height: 16)],
              if (member != null && !member.isActive) ...[_leftNotice(), const SizedBox(height: 16)],
              TextFormField(
                controller: _name,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(labelText: 'Ad soyad', prefixIcon: Icon(Icons.badge_outlined)),
                validator: (v) {
                  final length = v?.trim().length ?? 0;
                  if (length == 0) return 'Ad soyadı girin.';
                  return length > _maxNameLength ? 'Ad soyad en fazla $_maxNameLength karakter olabilir.' : null;
                },
              ),
              const SizedBox(height: 14),
              TextFormField(
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                autocorrect: false,
                decoration: InputDecoration(
                  labelText: 'E-posta',
                  prefixIcon: const Icon(Icons.mail_outline),
                  helperText: member == null
                      ? 'Giriş şifresi bu adrese gider.'
                      : 'Değişirse yeni e-postasıyla giriş yapar.',
                  helperMaxLines: 3,
                ),
                validator: validateEmail,
              ),
              const SizedBox(height: 20),
              _rolePicker(),
              const SizedBox(height: 24),
              GradientButton(
                onPressed: _busy ? null : _save,
                loading: _saving,
                label: member == null ? 'Personeli Ekle' : 'Kaydet',
              ),
              if (member != null) ...[
                const SizedBox(height: 12),
                member.isActive
                    ? _accountButton(_remove, Icons.person_remove_outlined, 'İşten Çıkar', AppColors.danger)
                    : _accountButton(_activate, Icons.person_add_alt_1, 'Hesabını Yeniden Aç', AppColors.ready),
              ],
            ]),
          ),
        ),
      ),
    );
  }

  Widget _leftNotice() {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.tint(AppColors.kitchen, 0.12),
        borderRadius: BorderRadius.circular(14),
      ),
      child: const Row(children: [
        Icon(Icons.person_off_outlined, color: AppColors.kitchen, size: 20),
        SizedBox(width: 10),
        Expanded(child: Text('Bu kişi işten ayrıldı, giriş yapamaz.')),
      ]),
    );
  }

  Widget _rolePicker() {
    return FormField<String>(
      validator: (_) => _role == null ? 'Rol seçin.' : null,
      builder: (field) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Rol', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
        const SizedBox(height: 6),
        Wrap(spacing: 8, children: [
          for (final role in StaffRole.values)
            ChoiceChip(
              label: Text(role.key),
              selected: _role == role.key,
              showCheckmark: false,
              selectedColor: AppColors.brandBright,
              labelStyle: TextStyle(
                color: _role == role.key ? Colors.white : AppColors.text,
                fontWeight: FontWeight.w600,
              ),
              onSelected: _busy
                  ? null
                  : (_) {
                      setState(() => _role = role.key);
                      field.didChange(role.key);
                    },
            ),
        ]),
        for (final role in StaffRole.values)
          if (_role == role.key) ...[
            const SizedBox(height: 4),
            Text(role.description, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
          ],
        if (_member?.isActive == true && _role != _member!.role) ...[
          const SizedBox(height: 8),
          const Text('Rolü değişince uygulamadan çıkış yapılır; yeni rolüyle tekrar giriş yapmalı.',
              style: TextStyle(color: AppColors.kitchen, fontSize: 13, fontWeight: FontWeight.w600)),
        ],
        if (field.hasError) ...[
          const SizedBox(height: 6),
          Text(field.errorText!, style: const TextStyle(color: AppColors.danger, fontSize: 13)),
        ],
      ]),
    );
  }

  Widget _accountButton(VoidCallback onPressed, IconData icon, String label, Color color) {
    return OutlinedButton.icon(
      onPressed: _busy ? null : onPressed,
      style: OutlinedButton.styleFrom(
        foregroundColor: color,
        side: BorderSide(color: AppColors.tint(color, 0.35)),
        backgroundColor: AppColors.surface,
      ),
      icon: _changingAccount
          ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
          : Icon(icon),
      label: Text(label),
    );
  }
}
