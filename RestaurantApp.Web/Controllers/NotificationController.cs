using System;
using System.Linq;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // Mobil uygulamanın Bildirimler ekranı (NTF-03/04): Helpers/PushNotifier'ın Notifications tablosuna yazdığı geçmiş.
    // Bildirim yalnız garsona ve kuryeye gider. Herkes yalnız kendi bildirimini görür; başkasının numarası "bulunamadı".
    [JwtAuthorize(Roles = "Garson,Kurye")]
    public class NotificationController : TenantController
    {
        private const int MaxItems = 200;
        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        private IQueryable<Notifications> Mine()
        {
            int userId = CurrentUserId, companyId = CurrentCompanyId;
            return db.Notifications.Where(n => n.UserId == userId && n.CompanyId == companyId);
        }

        [HttpGet]
        public JsonResult GetMine()
        {
            try
            {
                int userId = CurrentUserId, companyId = CurrentCompanyId;
                bool courier = User.IsInRole("Kurye");
                var rows = Mine().OrderByDescending(n => n.CreatedDate).ThenByDescending(n => n.Id).Take(MaxItems).ToList();

                // İlgili sipariş canlı okunur (masa taşınmış ya da sipariş kapanmış olabilir); şirket süzgeçli
                var orderIds = rows.Where(n => n.OrderId.HasValue).Select(n => n.OrderId.Value).Distinct().ToList();
                var orders = db.AppOrders
                    .Where(o => orderIds.Contains(o.OrderId) && o.CompanyId == companyId)
                    .Select(o => new { o.OrderId, o.Status, o.TableId, TableName = o.AppTables.TableNumber, TableSection = o.AppTables.Section, o.CourierId })
                    .ToList()
                    .ToDictionary(o => o.OrderId);

                var items = rows.Select(n =>
                {
                    var o = n.OrderId.HasValue && orders.ContainsKey(n.OrderId.Value) ? orders[n.OrderId.Value] : null;
                    bool open = o != null && o.Status != "Tamamlandı" && o.Status != "İptal"
                                && (!courier || o.CourierId == userId);
                    return new
                    {
                        id = n.Id,
                        type = n.Type,
                        title = n.Title,
                        body = n.Body,
                        orderId = n.OrderId,
                        isRead = n.IsRead,
                        createdDate = n.CreatedDate.ToString("yyyy-MM-ddTHH:mm:ss"),
                        orderOpen = open,
                        tableId = open ? o.TableId : null,
                        tableName = open ? o.TableName : null,
                        tableSection = open ? o.TableSection : null
                    };
                }).ToList();

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        today = DateTime.Today.ToString("yyyy-MM-dd"),
                        keepDays = PushNotifier.KeepDays,
                        unreadCount = Mine().Count(n => !n.IsRead),
                        items
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Bildirimler yüklenemedi: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        // Ana ekrandaki zilin rozeti için hafif çağrı
        [HttpGet]
        public JsonResult GetUnreadCount()
        {
            return Json(new { success = true, data = new { unreadCount = Mine().Count(n => !n.IsRead) } }, JsonRequestBehavior.AllowGet);
        }

        [HttpPost]
        public JsonResult MarkRead(int id)
        {
            var row = Mine().FirstOrDefault(n => n.Id == id);
            if (row == null) return Json(new { success = false, message = "Bildirim bulunamadı." });
            if (!row.IsRead)
            {
                row.IsRead = true;
                row.ReadDate = DateTime.Now;
                db.SaveChanges();
            }
            return Json(new { success = true });
        }

        [HttpPost]
        public JsonResult MarkAllRead()
        {
            var now = DateTime.Now;
            var rows = Mine().Where(n => !n.IsRead).ToList();
            foreach (var row in rows)
            {
                row.IsRead = true;
                row.ReadDate = now;
            }
            db.SaveChanges();
            return Json(new { success = true, count = rows.Count });
        }

        [HttpPost]
        public JsonResult Delete(int id)
        {
            var row = Mine().FirstOrDefault(n => n.Id == id);
            if (row == null) return Json(new { success = false, message = "Bildirim bulunamadı." });
            db.Notifications.Remove(row);
            db.SaveChanges();
            return Json(new { success = true });
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }
}
