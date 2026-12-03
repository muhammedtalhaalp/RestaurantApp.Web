using System;
using System.IO;
using System.Web;
using System.Web.Hosting;

namespace RestaurantApp.Web.Helpers
{
    // Beklenmeyen hatalar kullanıcıya teknik ayrıntı (veritabanı, tablo, kod yolu) göstermeden bildirilir;
    // ayrıntı App_Data/logs/hata-YYYY-MM-DD.log dosyasına kısa bir hata koduyla yazılır (web'den erişilemez,
    // git'e eklenmez). Kullanıcı kodu söylerse ilgili kayıt dosyada bulunur.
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
            System.Diagnostics.Trace.TraceError("Hata " + code + ": " + ex);
            return code;
        }
    }
}
