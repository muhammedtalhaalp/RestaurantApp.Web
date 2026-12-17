using System;
using System.Linq;
using System.Security.Claims;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // Destek: işletme çalışanı sorununu yazar, cevap yönetim panelinden (/Panel/Support) gelir.
    // Yönetici işletmenin bütün taleplerini, diğer roller yalnız kendi açtığını görür.
    [JwtAuthorize]
    public class SupportController : TenantController
    {
        private const int MaxWaitingPerCompany = 10;
        private const int MaxMessagesPerHour = 20;

        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        private JsonResult Fail(string message) => Json(new { success = false, message }, JsonRequestBehavior.AllowGet);

        private IQueryable<SupportTickets> Visible()
        {
            int companyId = CurrentCompanyId, userId = CurrentUserId;
            bool isAdmin = User.IsInRole("Admin");
            return db.SupportTickets.Where(t => t.CompanyId == companyId && (isAdmin || t.UserId == userId));
        }

        private AppUsers CurrentUser()
        {
            int companyId = CurrentCompanyId, userId = CurrentUserId;
            return db.AppUsers.First(u => u.UserId == userId && u.CompanyId == companyId);
        }

        public ActionResult Index()
        {
            return View();
        }

        // Açık kalan ekranlar birkaç dakikada bir sorar (lz-notices.js)
        [HttpGet]
        public JsonResult GetStatus()
        {
            return Json(Notices.ForUser(User as ClaimsPrincipal), JsonRequestBehavior.AllowGet);
        }

        [HttpGet]
        public JsonResult GetTickets()
        {
            try
            {
                int userId = CurrentUserId;
                var rows = Visible().OrderByDescending(t => t.UpdatedDate).Take(100).ToList();
                return Json(new { success = true, data = rows.Select(t => SupportBox.Row(t, t.HasUnreadReply && t.UserId == userId)).ToList() }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Fail("Talepler yüklenemedi: " + ErrorLog.Hide(ex));
            }
        }

        [HttpGet]
        public JsonResult GetTicket(int id)
        {
            try
            {
                var ticket = Visible().FirstOrDefault(t => t.Id == id);
                if (ticket == null) return Fail("Talep bulunamadı.");
                if (ticket.HasUnreadReply && ticket.UserId == CurrentUserId)
                {
                    ticket.HasUnreadReply = false;
                    db.SaveChanges();
                }
                return Json(new { success = true, ticket = SupportBox.Row(ticket), messages = SupportBox.Messages(db, id) }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Fail("Talep açılamadı: " + ErrorLog.Hide(ex));
            }
        }

        // Her yeni talep sistemi işletene e-posta gönderir; sınırlar bunun kötüye kullanılmasını önler
        private string CheckLimit()
        {
            int companyId = CurrentCompanyId;
            DateTime hour = DateTime.Now.AddHours(-1);
            int sent = db.SupportMessages.Count(m => !m.FromPanel && m.CreatedDate >= hour && db.SupportTickets.Any(t => t.Id == m.TicketId && t.CompanyId == companyId));
            return sent >= MaxMessagesPerHour ? "Çok fazla mesaj gönderildi. Bir saat sonra tekrar deneyin." : null;
        }

        [HttpPost]
        [ValidateInput(false)]   // metin "<" içerebilir; gösterirken hep kaçırılır
        public JsonResult CreateTicket(string subject, string text)
        {
            try
            {
                subject = (subject ?? "").Trim();
                if (subject.Length == 0) return Fail("Konuyu yazın.");
                if (subject.Length > SupportBox.MaxSubject) return Fail($"Konu en fazla {SupportBox.MaxSubject} karakter olabilir.");
                int companyId = CurrentCompanyId;
                string error = SupportBox.CheckText(text) ?? CheckLimit();
                if (error == null && db.SupportTickets.Count(t => t.CompanyId == companyId && t.Status == SupportBox.Waiting) >= MaxWaitingPerCompany)
                    error = "Cevap bekleyen çok talebiniz var. Yenisini açmak yerine var olanlardan birine yazın.";
                if (error != null) return Fail(error);

                var user = CurrentUser();
                var ticket = new SupportTickets
                {
                    CompanyId = companyId, UserId = user.UserId, UserName = ActivityText.Cut(user.FullName, 100) ?? "-", UserRole = user.Role,
                    Subject = subject, Status = SupportBox.Waiting, CreatedDate = DateTime.Now, UpdatedDate = DateTime.Now
                };
                using (var transaction = db.Database.BeginTransaction())
                {
                    db.SupportTickets.Add(ticket);
                    db.SaveChanges();   // mesaj, talebin numarasını ister
                    SupportBox.AddMessage(db, ticket, false, user.FullName, text);
                    Log(db, ActivityLog.Support, "Destek talebi açtı", "Talep no: " + ticket.Id);
                    db.SaveChanges();
                    transaction.Commit();
                }

                string company = db.Companies.Where(c => c.Id == companyId).Select(c => c.Name).FirstOrDefault();
                EmailHelper.QueueSupportAlert(company, user.FullName, subject, text.Trim());
                return Json(new { success = true, id = ticket.Id });
            }
            catch (Exception ex)
            {
                return Fail("Talep gönderilemedi: " + ErrorLog.Hide(ex));
            }
        }

        // Kapanmış talebe yazmak onu yeniden açar
        [HttpPost]
        [ValidateInput(false)]   // metin "<" içerebilir; gösterirken hep kaçırılır
        public JsonResult Reply(int id, string text)
        {
            try
            {
                var ticket = Visible().FirstOrDefault(t => t.Id == id);
                if (ticket == null) return Fail("Talep bulunamadı.");
                string error = SupportBox.CheckText(text) ?? CheckLimit();
                if (error != null) return Fail(error);

                SupportBox.AddMessage(db, ticket, false, CurrentUser().FullName, text);
                Log(db, ActivityLog.Support, "Destek talebine yazdı", "Talep no: " + ticket.Id);
                db.SaveChanges();
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                return Fail("Mesaj gönderilemedi: " + ErrorLog.Hide(ex));
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }
}
