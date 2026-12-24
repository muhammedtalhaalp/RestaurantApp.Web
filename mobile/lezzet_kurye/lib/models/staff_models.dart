// PDD kaydı: 2026-12-17-03 (docs/prompts)
// Değiştiren kayıtlar: 2026-12-23-01
/// Restoranın personeli (Admin hesapları bu listede yoktur).
class StaffMember {
  StaffMember({
    required this.id,
    required this.fullName,
    required this.email,
    required this.role,
    required this.isActive,
    this.avatar,
  });

  final int id;
  final String fullName;
  final String email;
  final String role;

  /// false: işten ayrıldı, giriş yapamaz; adı geçmiş siparişlerde kalır.
  final bool isActive;

  /// Kişinin kendi seçtiği avatar (`a01` … `a30`); null = baş harfler.
  final String? avatar;

  factory StaffMember.fromJson(Map<String, dynamic> json) => StaffMember(
        id: json['id'] as int,
        fullName: json['fullName'] as String? ?? '',
        email: json['email'] as String? ?? '',
        role: json['role'] as String? ?? '',
        isActive: json['isActive'] as bool? ?? true,
        avatar: json['avatar'] as String?,
      );
}

/// Personel rolleri, web'deki sırasıyla. [key] sunucudaki adla birebir aynıdır (AdminController.StaffRoles).
enum StaffRole {
  chef('Mutfak Şefi', 'Web\'de mutfak ekranını ve tarifleri kullanır. Telefondaki uygulamaya giremez.'),
  kitchen('Mutfak', 'Web\'de mutfak ekranını kullanır. Telefondaki uygulamaya giremez.'),
  cashier('Kasiyer', 'Web\'de sipariş, ödeme ve gün sonu işlerini yapar. Telefondaki uygulamaya giremez.'),
  waiter('Garson', 'Telefondan ya da web\'den masaları görür ve sipariş alır.'),
  courier('Kurye', 'Telefondan ya da web\'den kendisine atanan paketleri teslim eder.');

  const StaffRole(this.key, this.description);

  final String key;
  final String description;
}
