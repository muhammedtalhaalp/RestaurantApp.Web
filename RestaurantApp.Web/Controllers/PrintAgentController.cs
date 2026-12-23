using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.Caching;
using System.Security.Cryptography;
using System.Text;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // Tek kullanımlık eşleştirme kodu: Admin sayfada üretir, yazıcı programı bununla hangi işletmeye bağlanacağını öğrenir
    public static class PrintPairing
    {
        public const int ValidMinutes = 30;
        private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 harf; karışan I, O, 0, 1 yok

        private static string Key(string code) => "PrintPairing_" + code;

        public static string NewCode(int companyId)
        {
            var bytes = new byte[8];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            string code = new string(bytes.Select(b => Alphabet[b % Alphabet.Length]).ToArray());
            MemoryCache.Default.Set(Key(code), companyId, DateTimeOffset.Now.AddMinutes(ValidMinutes));
            return code;
        }

        // Kodu kullanır ve geçersiz kılar; geçersizse null
        public static int? Use(string code)
        {
            return MemoryCache.Default.Remove(Key((code ?? "").Trim().ToUpperInvariant())) as int?;
        }
    }

    // Sunucudaki yazıcı programı (App_Data/print-agent, çözüm derlenince kopyalanır). Kurulu programlar sürümü
    // Poll cevabında görür, yeniyse /PrintAgent/Update'ten indirip kendini günceller.
    public static class AgentRelease
    {
        public static string Path => System.Web.Hosting.HostingEnvironment.MapPath("~/App_Data/print-agent/LezzetYazici.exe");

        // null = sunucuda program yok
        public static string Version => System.IO.File.Exists(Path) ? System.Diagnostics.FileVersionInfo.GetVersionInfo(Path).FileVersion : null;
    }

    // Yazıcı programının (tools/print-agent) konuştuğu uçlar. Kullanıcı girişi yoktur; program, eşleştirmede verilen
    // anahtarı X-Print-Agent başlığıyla gönderir. Anahtar yalnız fiş almaya yarar ve veritabanında özeti durur.
    [AllowAnonymous]
    public class PrintAgentController : Controller
    {
        private const string TokenHeader = "X-Print-Agent";
        private const int MaxAttempts = 3;
        private const int MaxPrinters = 30;

        private readonly RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        private static string Hash(string token)
        {
            using (var sha = SHA256.Create())
                return string.Concat(sha.ComputeHash(Encoding.UTF8.GetBytes(token)).Select(b => b.ToString("x2")));
        }

        private static string Cut(string value, int length)
        {
            value = (value ?? "").Trim();
            return value.Length > length ? value.Substring(0, length) : value;
        }

        private PrintAgents FindAgent()
        {
            string token = Request.Headers[TokenHeader];
            if (string.IsNullOrEmpty(token)) return null;
            string hash = Hash(token);
            return db.PrintAgents.FirstOrDefault(a => a.TokenHash == hash);
        }

        [HttpPost]
        public JsonResult Pair(string code, string computer, string version)
        {
            try
            {
                // Kod denemeleri giriş denemeleriyle aynı sayaçtan sınırlanır
                string ip = Request.UserHostAddress;
                int minutesLeft;
                if (LoginThrottle.IsBlocked("yazici-kodu:" + ip, ip, out minutesLeft))
                    return Json(new { success = false, message = "Çok fazla hatalı deneme. " + minutesLeft + " dakika sonra tekrar deneyin." });

                int? companyId = PrintPairing.Use(code);
                if (companyId == null)
                {
                    LoginThrottle.RecordFailure("yazici-kodu:" + ip, ip);
                    return Json(new { success = false, message = "Kod hatalı ya da süresi dolmuş. Fiş Yazıcı sayfasından yeni kod alın." });
                }

                // Program yeniden kurulduysa aynı bilgisayarın kaydı ve yazıcı ayarları korunur
                var agent = FindAgent();
                if (agent == null || agent.CompanyId != companyId)
                {
                    agent = new PrintAgents { CompanyId = companyId.Value, CreatedDate = DateTime.Now };
                    db.PrintAgents.Add(agent);
                }

                var bytes = new byte[32];
                using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
                string token = Convert.ToBase64String(bytes);
                computer = Cut(computer, 100);
                agent.ComputerName = computer.Length > 0 ? computer : "Bilgisayar";
                agent.Version = Cut(version, 20);
                agent.TokenHash = Hash(token);
                agent.LastSeenDate = DateTime.Now;
                ActivityLog.Add(db, companyId.Value, null, ActivityLog.Settings, "Yazıcı bilgisayarı bağlandı", agent.ComputerName, userName: "Yazıcı programı");
                db.SaveChanges();
                return Json(new { success = true, token, company = new ReceiptService(db, companyId.Value).Header().Title });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Bağlantı kurulamadı: " + ErrorLog.Hide(ex) });
            }
        }

        public class PrinterReport
        {
            public string Name { get; set; }
            public int Paper { get; set; }
            public bool IsReceipt { get; set; }   // sürücünün kâğıdı dar: büyük olasılıkla fiş yazıcısı
            public string Problem { get; set; }   // null = hazır
        }

        public class JobReport
        {
            public int Id { get; set; }
            public string Error { get; set; }     // null = basıldı
        }

        // Program birkaç saniyede bir sorar: yazıcıların durumunu ve basılan fişleri bildirir, sıradaki fişleri alır.
        // printers null ise yazıcı listesi o an okunamamıştır; kayıtlar olduğu gibi kalır.
        [HttpPost]
        public JsonResult Poll(List<PrinterReport> printers, List<JobReport> done, string version)
        {
            try
            {
                var agent = FindAgent();
                if (agent == null) return Json(new { success = false, code = "unpaired", message = "Bu bilgisayarın bağlantısı kaldırılmış." });
                if (TrialStatus.IsExpired(agent.CompanyId, DateTime.Now))
                    return Json(new { success = false, code = "trial_expired", message = "Deneme süresi bitti. Fiş basmak için aboneliği açın." });

                var now = DateTime.Now;
                var service = new ReceiptService(db, agent.CompanyId);
                PrinterStatus.AgentSeen(agent.AgentId);

                var known = db.ReceiptPrinters.Where(p => p.AgentId == agent.AgentId).ToList();
                if (printers != null) known = SyncPrinters(service, agent, known, printers.Where(p => p != null && !string.IsNullOrWhiteSpace(p.Name)).Take(MaxPrinters).ToList());

                FinishJobs(known, done);

                if ((now - agent.LastSeenDate).TotalMinutes >= 1 || agent.Version != version)
                {
                    if (!string.IsNullOrEmpty(agent.Version) && !string.IsNullOrEmpty(version) && agent.Version != version)
                        ActivityLog.Add(db, agent.CompanyId, null, ActivityLog.Settings, "Yazıcı programı güncellendi", agent.ComputerName + ": " + agent.Version + " → " + Cut(version, 20), userName: "Yazıcı programı");
                    agent.LastSeenDate = now;
                    agent.Version = Cut(version, 20);
                    db.SaveChanges();
                    CleanJobs(agent.CompanyId, now);
                }

                service.EnqueueNewKitchen();

                var ready = known.Where(p => PrinterStatus.Problem(p) == null).ToDictionary(p => p.PrinterId);
                var ids = ready.Keys.ToList();
                var jobs = !ids.Any() ? new List<PrintJobs>() : db.PrintJobs
                    .Where(j => ids.Contains(j.PrinterId) && j.Status == ReceiptService.Waiting && j.ExpiresDate > now)
                    .OrderBy(j => j.JobId).Take(10).ToList();

                return Json(new
                {
                    success = true,
                    company = service.Header().Title,
                    latest = AgentRelease.Version,
                    used = known.Where(p => p.PrintBill || p.PrintDelivery || p.PrintKitchen).Select(p => new { name = p.SystemName, label = p.Label }),
                    jobs = jobs.Select(j => new { id = j.JobId, printer = ready[j.PrinterId].SystemName, paper = ready[j.PrinterId].Paper, lines = j.Content })
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Sunucu hatası: " + ErrorLog.Hide(ex) });
            }
        }

        // Programın yeni sürümü; yalnız eşleşmiş bir bilgisayarın anahtarıyla indirilir
        [HttpGet]
        public ActionResult Update()
        {
            if (FindAgent() == null) return new HttpStatusCodeResult(403);
            if (AgentRelease.Version == null) return HttpNotFound();
            Response.Cache.SetNoStore();
            return File(AgentRelease.Path, "application/octet-stream", "LezzetYazici.exe");
        }

        private static bool IsUsed(ReceiptPrinters p) { return p.PrintBill || p.PrintDelivery || p.PrintKitchen; }

        // Bilgisayardaki yazıcıları kayıtlarla eşitler. Ayarı yapılmış yazıcı çıkarılınca kaydı kalır ("bağlı değil").
        private List<ReceiptPrinters> SyncPrinters(ReceiptService service, PrintAgents agent, List<ReceiptPrinters> known, List<PrinterReport> reported)
        {
            foreach (var r in reported) r.Name = Cut(r.Name, 200);
            reported = reported.GroupBy(r => r.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).ToList();
            Func<string, PrinterReport> find = name => reported.FirstOrDefault(r => string.Equals(r.Name, name, StringComparison.OrdinalIgnoreCase));

            var missing = known.Where(p => find(p.SystemName) == null).ToList();
            var added = new List<PrinterReport>();
            foreach (var r in reported.Where(r => !known.Any(p => string.Equals(p.SystemName, r.Name, StringComparison.OrdinalIgnoreCase))).ToList())
            {
                // Başka USB girişine takılan aynı yazıcı: ayarı yeni ada taşınır
                var moved = missing.Where(p => IsUsed(p) && PrinterNames.SamePrinter(p.SystemName, r.Name)).ToList();
                if (moved.Count == 1)
                {
                    moved[0].SystemName = r.Name;
                    missing.Remove(moved[0]);
                }
                else added.Add(r);
            }

            foreach (var p in missing.Where(p => !IsUsed(p)).ToList())
            {
                db.ReceiptPrinters.Remove(p);
                known.Remove(p);
            }

            // İşletmenin ilk ve tek fiş yazıcısı sorulmadan bütün fişlere atanır; sonrakilerin ne basacağını işletme seçer
            bool first = added.Count(r => r.IsReceipt) == 1 && !db.ReceiptPrinters.Any(p => p.CompanyId == agent.CompanyId && (p.PrintBill || p.PrintDelivery || p.PrintKitchen));
            foreach (var r in added)
            {
                bool all = first && r.IsReceipt;
                if (all) service.SkipWaitingKitchen();
                var printer = new ReceiptPrinters
                {
                    AgentId = agent.AgentId, CompanyId = agent.CompanyId, SystemName = r.Name, Label = Cut(PrinterNames.BaseName(r.Name), 40),
                    Paper = r.Paper == 58 ? 58 : 80, PrintBill = all, PrintDelivery = all, PrintKitchen = all, CreatedDate = DateTime.Now
                };
                if (printer.Label.Length == 0) printer.Label = "Yazıcı";
                db.ReceiptPrinters.Add(printer);
                known.Add(printer);
            }
            if (db.ChangeTracker.HasChanges()) db.SaveChanges();

            foreach (var p in known)
            {
                var r = find(p.SystemName);
                if (r != null) PrinterStatus.PrinterSeen(p.PrinterId, string.IsNullOrWhiteSpace(r.Problem) ? null : Cut(r.Problem, 100));
            }
            return known;
        }

        private void FinishJobs(List<ReceiptPrinters> known, List<JobReport> done)
        {
            if (done == null || !done.Any()) return;
            var ids = done.Take(100).Select(d => d.Id).ToList();
            var printerIds = known.Select(p => p.PrinterId).ToList();
            foreach (var job in db.PrintJobs.Where(j => ids.Contains(j.JobId) && printerIds.Contains(j.PrinterId) && j.Status == ReceiptService.Waiting).ToList())
            {
                string error = done.First(d => d.Id == job.JobId).Error;
                job.Attempts++;
                job.Error = string.IsNullOrEmpty(error) ? null : Cut(error, 200);
                if (job.Error == null)
                {
                    job.Status = ReceiptService.Printed;
                    job.PrintedDate = DateTime.Now;
                    job.Content = null;
                }
                else if (job.Attempts >= MaxAttempts) job.Status = ReceiptService.Failed;
            }
            db.SaveChanges();
        }

        // Süresi geçen fişlerin içeriği boşaltılır, iki günden eski satırlar silinir
        private void CleanJobs(int companyId, DateTime now)
        {
            db.Database.ExecuteSqlCommand(
                "UPDATE dbo.PrintJobs SET Status = 3, Content = NULL WHERE CompanyId = @p0 AND Status = 0 AND ExpiresDate <= @p1; " +
                "DELETE FROM dbo.PrintJobs WHERE CompanyId = @p0 AND CreatedDate < @p2;", companyId, now, now.AddDays(-2));
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }
}
