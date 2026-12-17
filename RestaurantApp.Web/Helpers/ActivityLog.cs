using System;
using System.Linq;
using System.Web;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;

namespace RestaurantApp.Web.Helpers
{
    // Sistem kayıtları (ActivityLogs): kim, ne zaman, hangi cihazdan, ne yaptı; hangi hata oluştu. İşletmeler görmez;
    // bir işletmede sorun çıkınca sistemi işleten kişi yönetim panelinden (/Panel/Logs) bakar.
    // Add yalnızca context'e ekler; işlemle birlikte (ya ikisi ya hiçbiri) kaydedilmesi için SaveChanges'ı çağıran yapar.
    // Veri değiştiren her yeni action kayıt düşmeli (tests: ActivityLogCoverageTests). Şifre, doğrulama kodu,
    // müşteri adı, telefonu ve adresi kayda yazılmaz.
    public static class ActivityLog
    {
        // Sayfadaki süzme düğmeleriyle (panel-logs.js) aynı anahtarlar
        public const string Login = "giris";
        public const string Order = "siparis";
        public const string Payment = "odeme";
        public const string Kitchen = "mutfak";
        public const string Menu = "menu";
        public const string Staff = "personel";
        public const string Settings = "ayar";
        public const string Support = "destek";

        public const string Error = "hata";
        public const string Panel = "panel";   // sistem yönetim panelinde yapılanlar

        public const string SignedIn = "Giriş yaptı";
        public const string SignedOut = "Çıkış yaptı";

        public static void Add(RestaurantAppDBEntities db, int? companyId, AppUsers user, string category, string action,
            string detail = null, int? orderId = null, string place = null, decimal? amount = null, bool alert = false, string userName = null)
        {
            var request = HttpContext.Current?.Request;
            db.ActivityLogs.Add(new ActivityLogs
            {
                CompanyId = companyId,
                UserId = user?.UserId,
                UserName = ActivityText.Cut(user?.FullName ?? userName, 100) ?? "-",
                UserRole = ActivityText.Cut(user?.Role, 30),
                Category = category,
                Action = ActivityText.Cut(action, 80),
                Place = ActivityText.Cut(place, 60),
                OrderId = orderId,
                Detail = ActivityText.Cut(detail, ActivityText.MaxDetail),
                Amount = amount,
                IsAlert = alert,
                Device = ActivityText.Device(request?.Headers[JwtAuthorizeAttribute.ClientAppHeader], request?.UserAgent),
                IpAddress = ActivityText.Ip(request?.UserHostAddress),
                CreatedDate = DateTime.Now
            });
        }

        public static string PlaceOf(RestaurantAppDBEntities db, AppOrders order)
        {
            if (order.OrderType == "PaketServis") return "Paket · " + DeliveryOptions.ChannelLabel(order.OrderChannel);
            return db.AppTables.Where(t => t.TableId == order.TableId).Select(t => t.TableNumber).FirstOrDefault() ?? "Masa";
        }

        // Kendi kendine giriş yapan programlar yarım saatte bir bağlanabilir; her biri için günde bir giriş kaydı yeter
        public static void AddSignIn(RestaurantAppDBEntities db, AppUsers user)
        {
            var request = HttpContext.Current?.Request;
            string clientApp = request?.Headers[JwtAuthorizeAttribute.ClientAppHeader];
            if (ActivityText.IsTool(clientApp))
            {
                string device = ActivityText.Device(clientApp, null);
                DateTime today = DateTime.Today;
                if (db.ActivityLogs.Any(l => l.CompanyId == user.CompanyId && l.CreatedDate >= today && l.UserId == user.UserId
                    && l.Action == SignedIn && l.Device == device)) return;
            }
            Add(db, user.CompanyId, user, Login, SignedIn);
        }
    }
}
