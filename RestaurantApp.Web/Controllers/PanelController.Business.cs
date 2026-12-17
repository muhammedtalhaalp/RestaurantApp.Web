using System;
using System.Collections.Generic;
using System.Linq;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // Yönetim panelinin iş tarafı: paket, ödeme, not, duyuru, destek ve işletme silme
    public partial class PanelController
    {
        private const decimal MaxPayment = 10000000m;
        private static readonly Dictionary<string, string> PaymentMethods = new Dictionary<string, string>
        {
            { "havale", "Havale / EFT" }, { "nakit", "Nakit" }, { "kart", "Kredi kartı" }
        };

        private JsonResult Data(object data) => new JsonResult { Data = data, JsonRequestBehavior = JsonRequestBehavior.AllowGet, MaxJsonLength = int.MaxValue };

        private static string PlanName(string key) => ProductInfo.Plans.FirstOrDefault(p => p.Key == key)?.Name;

        private static string Clean(string text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

        #region PAKET VE ÖDEME

        // Paket yalnız bilgidir: uygulamada bir özelliği açıp kapatmaz
        [HttpPost]
        public JsonResult SetPlan(int companyId, string planKey)
        {
            try
            {
                var company = db.Companies.FirstOrDefault(c => c.Id == companyId);
                if (company == null) return Fail("İşletme bulunamadı.");
                planKey = Clean(planKey);
                if (planKey != null && PlanName(planKey) == null) return Fail("Paket bulunamadı.");
                string change = ActivityText.Change("Paket", PlanName(company.PlanKey), PlanName(planKey));
                if (change != null) LogPanel("Paketi değiştirdi", companyId, change);
                company.PlanKey = planKey;
                db.SaveChanges();
                return Json(new { success = true, message = "Paket kaydedildi." });
            }
            catch (Exception ex)
            {
                return Fail("Paket kaydedilemedi: " + ErrorLog.Hide(ex));
            }
        }

        // until: yeni bitiş günü (yyyy-MM-dd); boşsa kullanım süresi değişmez
        [HttpPost]
        [ValidateInput(false)]   // metin "<" içerebilir; gösterirken hep kaçırılır
        public JsonResult AddPayment(int companyId, decimal? amount, string method, string paidDate, string planKey, string until, string note)
        {
            try
            {
                var company = db.Companies.FirstOrDefault(c => c.Id == companyId);
                if (company == null) return Fail("İşletme bulunamadı.");
                decimal paid = Math.Round(amount ?? 0, 2);
                if (paid <= 0 || paid > MaxPayment) return Fail("Ödenen tutarı yazın.");
                if (!PaymentMethods.ContainsKey(method ?? "")) return Fail("Ödeme yolunu seçin.");
                DateTime? day = ParseDay(paidDate);
                if (day == null || day > DateTime.Today || day < DateTime.Today.AddYears(-5)) return Fail("Ödeme tarihi bugün ya da daha önce olmalı.");
                planKey = Clean(planKey);
                if (planKey != null && PlanName(planKey) == null) return Fail("Paket bulunamadı.");
                note = Clean(note);
                if (note != null && note.Length > 300) return Fail("Açıklama en fazla 300 karakter olabilir.");

                DateTime? newEnd = null;
                if (Clean(until) != null)
                {
                    string error = ParseEnd(until, out newEnd);
                    if (error != null) return Fail(error);
                }

                db.CompanyPayments.Add(new CompanyPayments
                {
                    CompanyId = companyId, CompanyName = ActivityText.Cut(company.Name, 150) ?? "-", PaidDate = day.Value, Amount = paid,
                    Method = method, PlanKey = planKey, UsageEndsAt = newEnd, Note = note, CreatedDate = DateTime.Now
                });
                LogPanel("Ödeme kaydetti", companyId, ActivityText.Join($"{paid:N2} ₺ · {PaymentMethods[method]}",
                    ActivityText.Change("Paket", PlanName(company.PlanKey), PlanName(planKey)),
                    newEnd.HasValue ? ActivityText.Change("Süre", PeriodText(company.TrialEndsAt), PeriodText(newEnd)) : null));
                company.PlanKey = planKey;
                if (newEnd.HasValue) company.TrialEndsAt = newEnd;
                db.SaveChanges();
                TrialStatus.Forget(companyId);
                return Json(new { success = true, message = "Ödeme kaydedildi." });
            }
            catch (Exception ex)
            {
                return Fail("Ödeme kaydedilemedi: " + ErrorLog.Hide(ex));
            }
        }

        // Yanlış girilen ödeme için. Kullanım süresine dokunmaz.
        [HttpPost]
        public JsonResult DeletePayment(int id)
        {
            try
            {
                var payment = db.CompanyPayments.FirstOrDefault(p => p.Id == id);
                if (payment == null) return Fail("Ödeme bulunamadı.");
                bool exists = db.Companies.Any(c => c.Id == payment.CompanyId);   // işletme silinmiş olabilir
                LogPanel("Ödeme kaydını sildi", exists ? payment.CompanyId : (int?)null,
                    $"{payment.CompanyName} · {payment.PaidDate:d MMMM yyyy} · {payment.Amount:N2} ₺", alert: true);
                db.CompanyPayments.Remove(payment);
                db.SaveChanges();
                return Json(new { success = true, message = "Ödeme kaydı silindi." });
            }
            catch (Exception ex)
            {
                return Fail("Ödeme silinemedi: " + ErrorLog.Hide(ex));
            }
        }

        private static object PaymentRow(CompanyPayments p)
        {
            return new
            {
                id = p.Id, companyId = p.CompanyId, company = p.CompanyName, date = p.PaidDate.ToString("yyyy-MM-dd"), amount = p.Amount,
                method = PaymentMethods.ContainsKey(p.Method) ? PaymentMethods[p.Method] : p.Method, plan = PlanName(p.PlanKey),
                usageEndsAt = p.UsageEndsAt?.ToString("yyyy-MM-dd"), note = p.Note
            };
        }

        public ActionResult Payments()
        {
            return View();
        }

        [HttpGet]
        public JsonResult GetPayments(int? year)
        {
            try
            {
                int thisYear = DateTime.Today.Year, y = year ?? thisYear;
                return Data(new
                {
                    success = true,
                    year = y,
                    years = db.CompanyPayments.Select(p => p.PaidDate.Year).Distinct().ToList().Union(new[] { thisYear }).OrderByDescending(x => x).ToList(),
                    companyIds = db.Companies.Select(c => c.Id).ToList(),   // silinmiş işletmenin adı bağlantı olmaz
                    data = db.CompanyPayments.Where(p => p.PaidDate.Year == y).OrderByDescending(p => p.PaidDate).ThenByDescending(p => p.Id)
                        .ToList().Select(PaymentRow).ToList()
                });
            }
            catch (Exception ex)
            {
                return Data(new { success = false, message = "Ödemeler yüklenemedi: " + ErrorLog.Hide(ex) });
            }
        }

        #endregion

        #region NOTLAR

        [HttpPost]
        [ValidateInput(false)]   // metin "<" içerebilir; gösterirken hep kaçırılır
        public JsonResult AddNote(int companyId, string text, string remindOn)
        {
            try
            {
                if (!db.Companies.Any(c => c.Id == companyId)) return Fail("İşletme bulunamadı.");
                text = Clean(text);
                if (text == null) return Fail("Notu yazın.");
                if (text.Length > 1000) return Fail("Not en fazla 1000 karakter olabilir.");
                DateTime? remind = ParseDay(remindOn);
                if (Clean(remindOn) != null && (remind == null || remind < DateTime.Today)) return Fail("Hatırlatma günü bugün ya da daha sonra olmalı.");

                db.CompanyNotes.Add(new CompanyNotes { CompanyId = companyId, Text = text, RemindOn = remind, CreatedDate = DateTime.Now });
                LogPanel("Not ekledi", companyId, remind.HasValue ? "Hatırlatma: " + remind.Value.ToString("d MMMM yyyy") : null);
                db.SaveChanges();
                return Json(new { success = true, message = "Not eklendi." });
            }
            catch (Exception ex)
            {
                return Fail("Not eklenemedi: " + ErrorLog.Hide(ex));
            }
        }

        // keep: not kalır, yalnız hatırlatması kapanır
        [HttpPost]
        public JsonResult RemoveNote(int id, bool keep = false)
        {
            try
            {
                var note = db.CompanyNotes.FirstOrDefault(n => n.Id == id);
                if (note == null) return Fail("Not bulunamadı.");
                LogPanel(keep ? "Not hatırlatmasını kapattı" : "Notu sildi", note.CompanyId);
                if (keep) note.RemindOn = null;
                else db.CompanyNotes.Remove(note);
                db.SaveChanges();
                return Json(new { success = true, message = keep ? "Hatırlatma kapatıldı." : "Not silindi." });
            }
            catch (Exception ex)
            {
                return Fail("Not değiştirilemedi: " + ErrorLog.Hide(ex));
            }
        }

        #endregion

        #region DUYURULAR

        public ActionResult Announcements()
        {
            return View();
        }

        [HttpGet]
        public JsonResult GetAnnouncements()
        {
            try
            {
                DateTime now = DateTime.Now;
                var companies = db.Companies.OrderBy(c => c.Name).Select(c => new { id = c.Id, name = c.Name }).ToList();
                var names = companies.ToDictionary(c => c.id, c => c.name);
                return Data(new
                {
                    success = true,
                    companies,
                    data = db.Announcements.OrderByDescending(a => a.Id).Take(50).ToList().Select(a => new
                    {
                        id = a.Id, text = a.Text, adminsOnly = a.AdminsOnly, company = a.CompanyId.HasValue ? names[a.CompanyId.Value] : null,
                        created = a.CreatedDate.ToString("yyyy-MM-dd"), endsAt = a.EndsAt.ToString("yyyy-MM-dd"), active = a.EndsAt > now
                    }).ToList()
                });
            }
            catch (Exception ex)
            {
                return Data(new { success = false, message = "Duyurular yüklenemedi: " + ErrorLog.Hide(ex) });
            }
        }

        // until: duyurunun görüneceği son gün (dahil). companyId boşsa bütün işletmeler görür.
        [HttpPost]
        [ValidateInput(false)]   // metin "<" içerebilir; gösterirken hep kaçırılır
        public JsonResult AddAnnouncement(string text, int? companyId, string until, bool adminsOnly = false)
        {
            try
            {
                text = Clean(text);
                if (text == null) return Fail("Duyuruyu yazın.");
                if (text.Length > 300) return Fail("Duyuru en fazla 300 karakter olabilir.");
                if (companyId.HasValue && !db.Companies.Any(c => c.Id == companyId)) return Fail("İşletme bulunamadı.");
                DateTime? day = ParseDay(until);
                if (day == null || day < DateTime.Today || day > DateTime.Today.AddYears(1)) return Fail("Son gün bugün ya da daha sonra (en çok 1 yıl) olmalı.");

                db.Announcements.Add(new Announcements
                {
                    Text = text, CompanyId = companyId, AdminsOnly = adminsOnly, EndsAt = day.Value.AddDays(1).AddSeconds(-1), CreatedDate = DateTime.Now
                });
                LogPanel("Duyuru yayınladı", companyId, text);
                db.SaveChanges();
                Notices.Forget();
                return Json(new { success = true, message = "Duyuru yayınlandı." });
            }
            catch (Exception ex)
            {
                return Fail("Duyuru yayınlanamadı: " + ErrorLog.Hide(ex));
            }
        }

        [HttpPost]
        public JsonResult RemoveAnnouncement(int id)
        {
            try
            {
                var item = db.Announcements.FirstOrDefault(a => a.Id == id);
                if (item == null) return Fail("Duyuru bulunamadı.");
                LogPanel("Duyuruyu kaldırdı", item.CompanyId, item.Text);
                db.Announcements.Remove(item);
                db.SaveChanges();
                Notices.Forget();
                return Json(new { success = true, message = "Duyuru kaldırıldı." });
            }
            catch (Exception ex)
            {
                return Fail("Duyuru kaldırılamadı: " + ErrorLog.Hide(ex));
            }
        }

        #endregion

        #region DESTEK

        public ActionResult Support()
        {
            return View();
        }

        [HttpGet]
        public JsonResult GetTickets()
        {
            try
            {
                var names = db.Companies.Select(c => new { c.Id, c.Name }).ToDictionary(c => c.Id, c => c.Name);
                // Cevap bekleyenler önce, en uzun bekleyen en üstte
                var waiting = db.SupportTickets.Where(t => t.Status == SupportBox.Waiting).OrderBy(t => t.UpdatedDate).ToList();
                var others = db.SupportTickets.Where(t => t.Status != SupportBox.Waiting).OrderByDescending(t => t.UpdatedDate).Take(200).ToList();
                return Data(new { success = true, data = waiting.Concat(others).Select(t => SupportBox.Row(t, false, names[t.CompanyId])).ToList() });
            }
            catch (Exception ex)
            {
                return Data(new { success = false, message = "Talepler yüklenemedi: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpGet]
        public JsonResult GetTicket(int id)
        {
            try
            {
                var ticket = db.SupportTickets.FirstOrDefault(t => t.Id == id);
                if (ticket == null) return Data(new { success = false, message = "Talep bulunamadı." });
                string company = db.Companies.Where(c => c.Id == ticket.CompanyId).Select(c => c.Name).FirstOrDefault();
                return Data(new { success = true, ticket = SupportBox.Row(ticket, false, company), messages = SupportBox.Messages(db, id) });
            }
            catch (Exception ex)
            {
                return Data(new { success = false, message = "Talep açılamadı: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [ValidateInput(false)]   // metin "<" içerebilir; gösterirken hep kaçırılır
        public JsonResult ReplyTicket(int id, string text)
        {
            try
            {
                var ticket = db.SupportTickets.FirstOrDefault(t => t.Id == id);
                if (ticket == null) return Fail("Talep bulunamadı.");
                string error = SupportBox.CheckText(text);
                if (error != null) return Fail(error);
                SupportBox.AddMessage(db, ticket, true, "LezzetPOS destek", text);
                LogPanel("Destek talebine cevap verdi", ticket.CompanyId, "Talep no: " + ticket.Id);
                db.SaveChanges();
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                return Fail("Cevap gönderilemedi: " + ErrorLog.Hide(ex));
            }
        }

        [HttpPost]
        public JsonResult CloseTicket(int id)
        {
            try
            {
                var ticket = db.SupportTickets.FirstOrDefault(t => t.Id == id);
                if (ticket == null) return Fail("Talep bulunamadı.");
                ticket.Status = SupportBox.Closed;
                ticket.UpdatedDate = DateTime.Now;
                LogPanel("Destek talebini kapattı", ticket.CompanyId, "Talep no: " + ticket.Id);
                db.SaveChanges();
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                return Fail("Talep kapatılamadı: " + ErrorLog.Hide(ex));
            }
        }

        #endregion

        #region İŞLETMEYİ SİLME

        // Geri alınamaz. Yalnız kullanımı kapalı işletme silinir ve adının aynen yazılması istenir.
        [HttpPost]
        [ValidateInput(false)]   // metin "<" içerebilir; gösterirken hep kaçırılır
        public JsonResult DeleteCompany(int companyId, string name)
        {
            try
            {
                var company = db.Companies.AsNoTracking().FirstOrDefault(c => c.Id == companyId);
                if (company == null) return Fail("İşletme bulunamadı.");
                if (!company.TrialEndsAt.HasValue || company.TrialEndsAt > DateTime.Now) return Fail("Önce işletmenin kullanımını durdurun.");
                if ((name ?? "").Trim() != (company.Name ?? "").Trim()) return Fail("Yazdığınız ad işletmenin adıyla aynı değil.");

                var userIds = db.AppUsers.Where(u => u.CompanyId == companyId).Select(u => u.UserId).ToList();
                var images = CompanyEraser.ProductImageNames(db, companyId);
                using (var transaction = db.Database.BeginTransaction())
                {
                    CompanyEraser.DeleteRows(db, companyId);
                    LogPanel("İşletmeyi ve bütün verilerini sildi", null, company.Name, alert: true);
                    db.SaveChanges();
                    transaction.Commit();
                }

                foreach (int id in userIds) UserStatus.Forget(id);   // açık oturumlar hemen kapansın
                TrialStatus.Forget(companyId);
                Notices.Forget();
                CacheHelper.Remove("AllCategories");
                CacheHelper.Remove($"Company_Products_{companyId}");
                int failed = CompanyEraser.DeleteFiles(Server.MapPath("~/Content/images/products/"), images, Server.MapPath("~/App_Data/hygiene/" + companyId));
                return Json(new { success = true, message = failed == 0 ? "İşletme silindi." : "İşletme silindi, ama bazı fotoğraf dosyaları sunucuda kaldı." });
            }
            catch (Exception ex)
            {
                return Fail("İşletme silinemedi, verileri duruyor: " + ErrorLog.Hide(ex));
            }
        }

        #endregion
    }
}
