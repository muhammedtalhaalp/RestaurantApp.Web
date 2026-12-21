using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    [TestClass]
    public class ActivityTextTests
    {
        [TestMethod]
        public void Degismeyen_alan_kayda_girmez()
        {
            Assert.IsNull(ActivityText.Change("Ad", "Adana", " Adana "));
            Assert.IsNull(ActivityText.Change("Not", null, ""));
            Assert.IsNull(ActivityText.Change("Fiyat", 120m, 120.00m));
            Assert.IsNull(ActivityText.Join(null, "", ActivityText.Change("Satış", true, true)));
        }

        [TestMethod]
        public void Degisiklik_once_ve_sonra_gorunur()
        {
            Assert.AreEqual("Ad: Adana → Urfa · Satış: açık → kapalı",
                ActivityText.Join(ActivityText.Change("Ad", "Adana", "Urfa"), null, ActivityText.Change("Satış", true, false)));
            Assert.AreEqual("Telefon: (boş) → 123", ActivityText.Change("Telefon", null, "123"));
        }

        [TestMethod]
        public void Uzun_metin_sutuna_sigar()
        {
            Assert.AreEqual(600, ActivityText.Cut(new string('a', 5000), ActivityText.MaxDetail).Length);
            Assert.AreEqual(60, ActivityText.Device(new string('x', 500), null).Length);
        }

        [TestMethod]
        public void Cihaz_adi()
        {
            const string win = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
            Assert.AreEqual("Chrome · Windows", ActivityText.Device(null, win));
            Assert.AreEqual("Edge · Windows", ActivityText.Device(null, win + " Edg/140.0"));
            Assert.AreEqual("Safari · iPhone", ActivityText.Device(null, "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1"));
            Assert.AreEqual("Mobil uygulama", ActivityText.Device("lezzet-kurye", "Dart/3.0"));
            Assert.AreEqual("Program: satis-tahmini", ActivityText.Device("satis-tahmini", "python-requests/2"));
            Assert.IsNull(ActivityText.Device(null, null));
        }
    }

    // Veri değiştiren her action işlem geçmişine yazmalı. Yeni bir [HttpPost] eklenip kayıt unutulursa bu test kalır.
    [TestClass]
    public class ActivityLogCoverageTests
    {
        // Bilerek kayıt düşmeyenler: yalnız kod gönderen / doğrulayan adımlar, kendi kaydı olan otomatik bildirimler,
        // sürüklerken kaydedilen kroki taslağı (yayınlama kaydedilir) ve veri değiştirmeyen işlemler
        private static readonly HashSet<string> Exempt = new HashSet<string>
        {
            "Auth.ApiRegister", "Auth.RegisterResendCode", "Auth.ForgotPasswordSendCode", "Auth.SendPasswordResetCode", "Auth.VerifyOtpCode", "Panel.SendPasswordCode",
            "Admin.UploadProductImage", "Device.RegisterToken",
            "AiVision.ReportHygieneViolation", "Forecast.ReportForecasts", "TableCamera.ReportStatus", "PrintAgent.Poll",
            "FloorPlan.SaveElement", "FloorPlan.DeleteElement", "FloorPlan.SaveTable",
            "Receipt.Sample", "Receipt.TestPrint", "Receipt.NewPairingCode",
            // Bildirimi okundu yapmak / silmek yalnız kişinin kendi listesini değiştirir, işletme verisi değildir
            "Notification.MarkRead", "Notification.MarkAllRead", "Notification.Delete"
        };

        private static string ControllersFolder([CallerFilePath] string file = null)
        {
            return Path.Combine(Path.GetDirectoryName(file), "..", "..", "RestaurantApp.Web", "Controllers");
        }

        [TestMethod]
        public void Veri_degistiren_her_islem_kayit_duser()
        {
            var missing = new List<string>();
            var seen = new HashSet<string>();
            foreach (string path in Directory.GetFiles(ControllersFolder(), "*Controller*.cs"))
            {
                string controller = Regex.Match(Path.GetFileName(path), @"^(\w+)Controller\.").Groups[1].Value;
                string source = File.ReadAllText(path).Replace("\r\n", "\n");
                foreach (Match m in Regex.Matches(source, @"\[HttpPost\]\n(?:\s*\[[^\n]*\n)*\s*public \w+ (\w+)\("))
                {
                    string name = controller + "." + m.Groups[1].Value;
                    seen.Add(name);
                    int end = source.IndexOf("\n        }\n", m.Index + m.Length, System.StringComparison.Ordinal);
                    string body = source.Substring(m.Index, end - m.Index);
                    // RunWorkflow: paket adımları (LogDeliveryStep); LogPayment / LogPrint / LogPanel / Enter: aynı dosyadaki yardımcılar
                    bool logs = Regex.IsMatch(body, @"\bLog\(db|ActivityLog\.Add|ActionLog\.Add|LogPayment\(|LogPrint\(|LogPanel\(|Enter\(|RunWorkflow\(");
                    if (!logs && !Exempt.Contains(name)) missing.Add(name);
                }
            }
            Assert.IsTrue(seen.Count > 80, "Action'lar okunamadı: " + seen.Count);
            Assert.AreEqual("", string.Join(", ", missing), "İşlem geçmişine yazmayan action");
            Assert.AreEqual("", string.Join(", ", Exempt.Where(e => !seen.Contains(e))), "Artık var olmayan istisna");
        }
    }
}
