using System;
using System.IO;
using System.Security.Claims;
using System.Web;
using System.Web.Hosting;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Helpers
{
    // Beklenmeyen hatalar kullanıcıya teknik ayrıntı (veritabanı, tablo, kod yolu) göstermeden bildirilir;
    // ayrıntı App_Data/logs/hata-YYYY-MM-DD.log dosyasına kısa bir hata koduyla yazılır (web'den erişilemez,
    // git'e eklenmez). Özeti sistem kayıtlarına da (ActivityLog) yazılır: kullanıcı kodu söyleyince hangi işletmede,
    // kimin, hangi işlemde takıldığı /Panel/Logs'ta kod aranarak bulunur.
    public static class ErrorLog
    {
        private static readonly object Sync = new object();

        // Hatayı kaydeder ve kullanıcıya gösterilecek sade metni döndürür:
        //   "... hata oluştu: " + ErrorLog.Hide(ex)
        public static string Hide(Exception ex)
        {
            string code = Write(ex);
            return $"beklenmeyen bir sorun oluştu, lütfen tekrar deneyin (hata kodu: {code}).";
        }

        public static string Write(Exception ex)
        {
            string code = Guid.NewGuid().ToString("N").Substring(0, 6).ToUpperInvariant();
            try
            {
                var ctx = HttpContext.Current;
                string where = ctx != null ? ctx.Request.HttpMethod + " " + ctx.Request.RawUrl : "-";
                string who = ctx?.User?.Identity?.Name ?? "-";
                string folder = HostingEnvironment.MapPath("~/App_Data/logs");
                if (folder == null) return code;
                Directory.CreateDirectory(folder);
                string line = $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {code} {where} kullanıcı={who}{Environment.NewLine}{ex}{Environment.NewLine}{Environment.NewLine}";
                lock (Sync)
                {
                    File.AppendAllText(Path.Combine(folder, $"hata-{DateTime.Now:yyyy-MM-dd}.log"), line);
                }
            }
            catch
            {
                // Kayıt yazılamasa da kullanıcıya cevap verilir
            }
            WriteToActivityLog(code, ex);
            System.Diagnostics.Trace.TraceError("Hata " + code + ": " + ex);
            return code;
        }

        private static void WriteToActivityLog(string code, Exception ex)
        {
            try
            {
                var ctx = HttpContext.Current;
                var principal = ctx?.User as ClaimsPrincipal;
                int id;
                int? userId = int.TryParse(principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value, out id) ? id : (int?)null;
                int? companyId = int.TryParse(principal?.FindFirst(JwtHelper.CompanyIdClaim)?.Value, out id) ? id : (int?)null;
                // Yalnız yol yazılır: adresteki parametrelerde oturum anahtarı olabilir
                string where = ctx != null ? ctx.Request.HttpMethod + " " + ctx.Request.Path : null;
                var root = ex.GetBaseException();
                // Hata veren context kullanılmaz; yarım kalan işlem yanlışlıkla kaydedilmesin
                using (var db = new RestaurantAppDBEntities())
                {
                    ActivityLog.Add(db, companyId, userId.HasValue ? db.AppUsers.Find(userId.Value) : null, ActivityLog.Error, "Hata oluştu",
                        ActivityText.Join("Kod " + code, where, root.GetType().Name + ": " + root.Message), alert: true);
                    db.SaveChanges();
                }
            }
            catch
            {
                // Veritabanına ulaşılamıyorsa ayrıntı dosyada durur
            }
        }
    }
}
