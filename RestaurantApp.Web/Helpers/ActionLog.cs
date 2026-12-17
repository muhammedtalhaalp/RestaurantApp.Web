using System;
using System.Linq;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Helpers
{
    // Adisyon tutarını düşüren işlemlerin kaydı (OrderActionLogs): kim, ne zaman, neden.
    // Aynı işlem genel işlem geçmişine (ActivityLog) de yazılır; ayrıca Log çağırmak gerekmez.
    // Add yalnızca context'e ekler; işlemle birlikte kaydedilmesi için SaveChanges'ı çağıran yapar.
    public static class ActionLog
    {
        public const string Complimentary = "İkram";
        public const string ComplimentaryUndone = "İkram geri alındı";
        public const string Discount = "İndirim";
        public const string DiscountUndone = "İndirim kaldırıldı";
        public const string Return = "İade";
        public const string ItemDeleted = "Ürün silindi";
        public const string OrderCancelled = "Sipariş iptali";

        private const int MaxReasonLength = 250;

        public static void Add(RestaurantAppDBEntities db, AppOrders order, int companyId, int userId, string kind, decimal amount,
            string reason, AppOrderDetails detail = null, int quantity = 0)
        {
            string place = "Paket";
            if (order.OrderType != "PaketServis")
                place = db.AppTables.Where(t => t.TableId == order.TableId).Select(t => t.TableNumber).FirstOrDefault() ?? "Masa";

            string productName = null;
            if (detail != null)
            {
                int productId = detail.ProductId;
                productName = db.AppProducts.Where(p => p.ProductId == productId).Select(p => p.ProductName).FirstOrDefault();
            }

            var user = db.AppUsers.Find(userId);
            ActivityLog.Add(db, companyId, user, ActivityLog.Order, kind,
                ActivityText.Join(productName == null ? null : $"{quantity}× {productName}", string.IsNullOrWhiteSpace(reason) ? null : "Sebep: " + reason.Trim()),
                order.OrderId, ActivityLog.PlaceOf(db, order), amount, alert: kind != ComplimentaryUndone && kind != DiscountUndone);

            reason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim();
            if (reason != null && reason.Length > MaxReasonLength) reason = reason.Substring(0, MaxReasonLength);

            db.OrderActionLogs.Add(new OrderActionLogs
            {
                CompanyId = companyId,
                OrderId = order.OrderId,
                OrderDetailId = detail?.OrderDetailId,
                Kind = kind,
                Place = place,
                ProductName = productName,
                Quantity = quantity,
                UnitPrice = detail?.UnitPrice ?? 0,
                Amount = amount,
                Reason = reason,
                UserId = userId,
                UserName = user?.FullName ?? "-",
                CreatedDate = DateTime.Now
            });
        }
    }
}
