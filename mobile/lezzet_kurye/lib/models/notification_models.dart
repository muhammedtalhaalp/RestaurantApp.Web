// PDD kaydı: 2026-12-21-01 (docs/prompts)
/// Bildirimler ekranının verisi: /Notification/GetMine (sunucu: NotificationController).
class AppNotification {
  AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.orderId,
    required this.isRead,
    required this.createdDate,
    required this.orderOpen,
    required this.tableId,
    required this.tableName,
    required this.tableSection,
  });

  factory AppNotification.fromJson(Map<String, dynamic> json) => AppNotification(
        id: (json['id'] as num).toInt(),
        type: json['type'] as String? ?? '',
        title: json['title'] as String? ?? '',
        body: json['body'] as String? ?? '',
        orderId: (json['orderId'] as num?)?.toInt(),
        isRead: json['isRead'] == true,
        createdDate: DateTime.parse(json['createdDate'] as String),
        orderOpen: json['orderOpen'] == true,
        tableId: (json['tableId'] as num?)?.toInt(),
        tableName: json['tableName'] as String?,
        tableSection: json['tableSection'] as String?,
      );

  final int id;

  /// Sunucudaki olay: assigned, unassigned, ready, notReady, cancelled (kurye); itemsReady, notReady (garson).
  final String type;
  final String title;
  final String body;
  final int? orderId;
  bool isRead;
  final DateTime createdDate;

  /// İlgili sipariş hâlâ açık mı (kuryede: hâlâ ona atanmış mı). Kapalıysa dokununca ekran açılmaz.
  final bool orderOpen;
  final int? tableId;
  final String? tableName;
  final String? tableSection;
}

class NotificationList {
  NotificationList({required this.today, required this.keepDays, required this.unreadCount, required this.items});

  factory NotificationList.fromJson(Map<String, dynamic> json) => NotificationList(
        today: DateTime.parse(json['today'] as String),
        keepDays: (json['keepDays'] as num?)?.toInt() ?? 30,
        unreadCount: (json['unreadCount'] as num?)?.toInt() ?? 0,
        items: (json['items'] as List<dynamic>? ?? [])
            .map((e) => AppNotification.fromJson(e as Map<String, dynamic>))
            .toList(),
      );

  /// Sunucunun bugünü ("Bugün" / "Dün" başlıkları telefonun saatine göre değil).
  final DateTime today;
  final int keepDays;
  int unreadCount;
  final List<AppNotification> items;
}
