import 'package:flutter/material.dart';

import '../../../core/api_client.dart';
import '../../../core/format.dart';
import '../../../core/theme.dart';
import '../../../models/staff_models.dart';
import '../../../services/staff_service.dart';
import '../../../widgets/feedback.dart';
import '../../../widgets/gradient_button.dart';
import 'staff_form_screen.dart';

/// Personel listesi: ada göre arama, rol çipleri, işten ayrılanlar. Kişiye dokununca düzenleme formu açılır.
/// Web karşılığı: Views/Admin/StaffManagement.cshtml.
class StaffListScreen extends StatefulWidget {
  const StaffListScreen({super.key});

  @override
  State<StaffListScreen> createState() => _StaffListScreenState();
}

class _StaffListScreenState extends State<StaffListScreen> {
  /// Rol yerine işten ayrılanları seçen çip.
  static const _left = 'İşten ayrılanlar';

  final _service = StaffService();
  final _search = TextEditingController();

  List<StaffMember>? _staff;
  String? _error;

  /// null: çalışanların tamamı; yoksa rol adı ya da [_left].
  String? _filter;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final staff = await _service.fetchStaff();
      if (!mounted) return;
      final order = [for (final r in StaffRole.values) r.key];
      staff.sort((a, b) {
        final byRole = order.indexOf(a.role).compareTo(order.indexOf(b.role));
        return byRole != 0 ? byRole : searchKey(a.fullName).compareTo(searchKey(b.fullName));
      });
      setState(() {
        _staff = staff;
        _error = null;
        // Seçili çipteki son kişi gittiyse o çip de kalkar
        if (_filter != null && _inFilter(_filter).isEmpty) _filter = null;
      });
    } on UnauthorizedException catch (e) {
      if (mounted) goToLogin(context, e.message);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  void _retry() {
    setState(() => _error = null);
    _load();
  }

  List<StaffMember> _inFilter(String? filter) => [
        for (final s in _staff!)
          if (filter == _left ? !s.isActive : s.isActive && (filter == null || s.role == filter)) s,
      ];

  Future<void> _openForm([StaffMember? member]) async {
    FocusManager.instance.primaryFocus?.unfocus(); // dönüşte klavye yeniden açılmasın
    final message = await Navigator.of(context).push<String>(
      MaterialPageRoute(builder: (_) => StaffFormScreen(member: member)),
    );
    if (!mounted) return;
    if (message != null) showMessage(context, message, success: true);
    // Vazgeçilse de yenilenir: cevabı geç gelen bir kayıt sunucuda yapılmış olabilir
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final staff = _staff;
    return AppBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: const Text('Personel', style: TextStyle(fontWeight: FontWeight.w700))),
        body: staff == null ? _firstLoad() : _content(staff),
        bottomNavigationBar: staff == null
            ? null
            : Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: GradientButton(onPressed: _openForm, icon: Icons.person_add_alt_1, label: 'Personel Ekle'),
              ),
      ),
    );
  }

  Widget _firstLoad() {
    return Center(
      child: _error == null
          ? const CircularProgressIndicator()
          : Padding(
              padding: const EdgeInsets.all(16),
              child: EmptyCard(
                icon: Icons.cloud_off,
                title: _error!,
                action: OutlinedButton(onPressed: _retry, child: const Text('Tekrar Dene')),
              ),
            ),
    );
  }

  Widget _content(List<StaffMember> staff) {
    final query = searchKey(_search.text);
    final visible = [
      for (final s in _inFilter(_filter))
        if (searchKey(s.fullName).contains(query)) s,
    ];

    return Column(children: [
      if (staff.isNotEmpty) ...[
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: TextField(
            controller: _search,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              hintText: 'Ada göre ara',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: _search.text.isEmpty
                  ? null
                  : IconButton(
                      tooltip: 'Aramayı temizle',
                      icon: const Icon(Icons.close),
                      onPressed: () => setState(_search.clear),
                    ),
            ),
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(children: [
            _chip(null, 'Tümü'),
            for (final role in StaffRole.values)
              if (_inFilter(role.key).isNotEmpty) _chip(role.key, role.key),
            if (_inFilter(_left).isNotEmpty) _chip(_left, _left),
          ]),
        ),
      ],
      Expanded(
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            children: [
              if (_error != null) ...[ConnectionWarning(message: _error!), const SizedBox(height: 12)],
              if (visible.isEmpty) _empty(query) else for (final s in visible) _memberCard(s),
            ],
          ),
        ),
      ),
    ]);
  }

  Widget _empty(String query) => query.isNotEmpty
      ? EmptyCard(icon: Icons.search_off, title: '"${_search.text.trim()}" adında kimse bulunamadı.')
      : const EmptyCard(
          icon: Icons.group_outlined,
          title: 'Çalışan personel yok.',
          subtitle: 'Aşağıdaki "Personel Ekle" ile ekleyebilirsiniz; giriş şifresi e-postayla gider.',
        );

  Widget _chip(String? filter, String label) {
    final selected = _filter == filter;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: ChoiceChip(
        label: Text('$label (${_inFilter(filter).length})'),
        selected: selected,
        showCheckmark: false,
        selectedColor: AppColors.brandBright,
        labelStyle: TextStyle(color: selected ? Colors.white : AppColors.text, fontWeight: FontWeight.w600),
        onSelected: (_) => setState(() => _filter = filter),
      ),
    );
  }

  Widget _memberCard(StaffMember member) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: ListTile(
          contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
          leading: CircleAvatar(
            radius: 22,
            backgroundColor: member.isActive ? AppColors.brandBright : AppColors.surfaceHigh,
            child: Text(
              initials(member.fullName),
              textScaler: TextScaler.noScaling,
              style: TextStyle(
                color: member.isActive ? Colors.white : AppColors.muted,
                fontWeight: FontWeight.w700,
                fontSize: 15,
              ),
            ),
          ),
          title: Text(member.fullName, style: const TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(member.email,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            const SizedBox(height: 2),
            Text(
              member.isActive ? member.role : '${member.role} · İşten ayrıldı',
              style: TextStyle(
                color: member.isActive ? AppColors.accent : AppColors.kitchen,
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
          ]),
          trailing: const Icon(Icons.chevron_right, color: AppColors.accent),
          onTap: () => _openForm(member),
        ),
      ),
    );
  }
}
