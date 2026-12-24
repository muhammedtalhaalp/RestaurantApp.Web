// PDD kaydı: 2026-12-17-03 (docs/prompts)
import '../core/session.dart';
import '../models/staff_models.dart';

/// Personel uç noktaları; web'deki Personel Yönetimi sayfasının kullandığı action'ların aynısıdır. Kurallar
/// (tekil e-posta, siparişi olanın silinmemesi, Admin'in değiştirilememesi) sunucudadır (AdminController).
/// İşlem metotları sunucunun mesajını döner.
class StaffService {
  final _api = AppSession.instance.api;

  /// İşten ayrılanlar dahil bütün personel.
  Future<List<StaffMember>> fetchStaff() async {
    final res = await _api.get('/Admin/GetStaffList?includeInactive=true');
    return [for (final s in res['data'] as List) StaffMember.fromJson(s as Map<String, dynamic>)];
  }

  Future<String> add({required String fullName, required String email, required String role}) =>
      _post('/Admin/AddStaff', {'FullName': fullName.trim(), 'Email': email.trim(), 'Role': role});

  Future<String> update(int id, {required String fullName, required String email, required String role}) =>
      _post('/Admin/UpdateStaff', {'id': '$id', 'FullName': fullName.trim(), 'Email': email.trim(), 'Role': role});

  /// Siparişi olan personelin hesabı kapatılır, olmayan silinir; hangisinin olduğunu sunucunun mesajı söyler.
  Future<String> remove(int id) => _post('/Admin/DeleteStaff', {'id': '$id'});

  Future<String> activate(int id) => _post('/Admin/ActivateStaff', {'id': '$id'});

  Future<String> _post(String path, Map<String, String> form) async {
    final res = await _api.post(path, form);
    return res['message'] as String? ?? 'İşlem tamamlandı.';
  }
}
