using System;
using System.Configuration;
using System.Linq;
using System.Web;
using System.Web.Mvc;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Filters
{
    // Sistem yönetim paneli (/Panel) oturumu. İşletme girişinden (JWT, AppUsers) tamamen ayrıdır:
    // işletme yöneticisi olmak panele girme hakkı vermez, panel oturumu da işletme sayfalarını açmaz.
    public static class PanelSession
    {
        private const string Key = "PanelSession";

        [Serializable]
        private class Entry { public int Id; public string Stamp; }

        // Kimlerin girebileceği sunucudaki Secrets.config'tedir; veritabanına yazabilen biri kendini ekleyemez
        public static bool IsAllowed(string email)
        {
            email = (email ?? "").Trim();
            return email.Length > 0 && (ConfigurationManager.AppSettings["PanelAdminEmails"] ?? "").Split(',')
                .Any(x => string.Equals(x.Trim(), email, StringComparison.OrdinalIgnoreCase));
        }

        public static void Start(HttpSessionStateBase session, PanelAdmins admin)
        {
            session[Key] = new Entry { Id = admin.Id, Stamp = admin.PasswordHash };
        }

        public static void End(HttpSessionStateBase session) => session.Remove(Key);

        // Her istekte doğrulanır: adres ayardan çıkarıldıysa ya da şifre değiştiyse açık oturumlar kapanır
        public static PanelAdmins Current(HttpSessionStateBase session, RestaurantAppDBEntities db)
        {
            var entry = session[Key] as Entry;
            if (entry == null) return null;
            var admin = db.PanelAdmins.FirstOrDefault(a => a.Id == entry.Id);
            return admin != null && admin.PasswordHash == entry.Stamp && IsAllowed(admin.Email) ? admin : null;
        }
    }

    public class PanelAuthorizeAttribute : AuthorizeAttribute
    {
        public override void OnAuthorization(AuthorizationContext filterContext)
        {
            if (filterContext.ActionDescriptor.IsDefined(typeof(AllowAnonymousAttribute), true)) return;

            var context = filterContext.HttpContext;
            using (var db = new RestaurantAppDBEntities())
            {
                if (PanelSession.Current(context.Session, db) != null) return;
            }

            if (context.Request.IsAjaxRequest())
            {
                context.Response.StatusCode = 401;
                context.Response.TrySkipIisCustomErrors = true;
                filterContext.Result = new JsonResult
                {
                    Data = new { success = false, code = "panel_login", message = "Oturumunuz kapandı. Lütfen yeniden giriş yapın." },
                    JsonRequestBehavior = JsonRequestBehavior.AllowGet
                };
            }
            else
            {
                filterContext.Result = new RedirectResult("/Panel/Login");
            }
        }
    }
}
