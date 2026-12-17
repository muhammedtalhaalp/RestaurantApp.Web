using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Security.Claims;
using System.Text.RegularExpressions;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // Fiş yazdırma ve yazıcı ayarları. Yazıcı programı (tools/print-agent) bağlıysa fiş onun sırasına konur ve penceresiz basılır;
    // değilse aynı satırlar tarayıcıya döner ve lz-receipt.js yazdırır. Fişler bilgi fişidir, mali değeri yoktur.
    [JwtAuthorize(Roles = "Admin, Kasiyer, Garson, Mutfak Şefi, Mutfak")]
    public class ReceiptController : TenantController
    {
        private const string StationRoles = "Admin, Kasiyer, Mutfak Şefi, Mutfak";

        private readonly RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        private ReceiptService Service => new ReceiptService(db, CurrentCompanyId);

        [JwtAuthorize(Roles = StationRoles)]
        public ActionResult Index()
        {
            return View();
        }

        private JsonResult Fail(string message)
        {
            return Json(new { success = false, message }, JsonRequestBehavior.AllowGet);
        }

        private static string Clean(string value)
        {
            return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
        }

        // ---------------------------------------------------------------- fiş bilgileri ve kullanılan fişler

        private object SettingsData()
        {
            var h = Service.Header();
            return new { title = h.Title, address = h.Address, phone = h.Phone, footerNote = h.FooterNote, kinds = ReceiptKinds.For(CurrentCompanyId) };
        }

        [HttpGet]
        public JsonResult GetSettings()
        {
            try
            {
                return Json(new { success = true, data = SettingsData() }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Fail("Fiş bilgileri yüklenemedi: " + ErrorLog.Hide(ex));
            }
        }

        private ReceiptSettings SettingsRow()
        {
            int companyId = CurrentCompanyId;
            var s = db.ReceiptSettings.FirstOrDefault(x => x.CompanyId == companyId);
            if (s == null)
            {
                s = new ReceiptSettings { CompanyId = companyId, FooterNote = Service.Header().FooterNote, PrintBill = true, PrintDelivery = true, PrintKitchen = true };
                db.ReceiptSettings.Add(s);
            }
            s.UpdatedDate = DateTime.Now;
            return s;
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult SaveSettings(string title, string address, string phone, string footerNote)
        {
            try
            {
                title = Clean(title);
                address = Clean(address);
                phone = Clean(phone);
                footerNote = Clean(footerNote);
                if (title?.Length > 80 || address?.Length > 200 || phone?.Length > 30 || footerNote?.Length > 200)
                    return Fail("Girilen bilgilerden biri çok uzun.");

                var s = SettingsRow();
                string changes = ActivityText.Join(
                    ActivityText.Change("Başlık", s.Title, title),
                    ActivityText.Change("Adres", s.Address, address),
                    ActivityText.Change("Telefon", s.Phone, phone),
                    ActivityText.Change("Alt yazı", s.FooterNote, footerNote));
                if (changes != null) Log(db, ActivityLog.Settings, "Fiş bilgilerini değiştirdi", changes);
                s.Title = title;
                s.Address = address;
                s.Phone = phone;
                s.FooterNote = footerNote;
                db.SaveChanges();
                return Json(new { success = true, message = "Fiş bilgileri kaydedildi.", data = SettingsData() });
            }
            catch (Exception ex)
            {
                return Fail("Fiş bilgileri kaydedilemedi: " + ErrorLog.Hide(ex));
            }
        }

        // Hangi fişler kullanılıyor
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult SaveKinds(bool bill, bool delivery, bool kitchen)
        {
            try
            {
                var s = SettingsRow();
                if (kitchen && !s.PrintKitchen) Service.SkipWaitingKitchen();
                string changes = ActivityText.Join(
                    ActivityText.Change("Hesap fişi", s.PrintBill, bill),
                    ActivityText.Change("Paket fişi", s.PrintDelivery, delivery),
                    ActivityText.Change("Mutfak fişi", s.PrintKitchen, kitchen));
                if (changes != null) Log(db, ActivityLog.Settings, "Fiş türlerini değiştirdi", changes);
                s.PrintBill = bill;
                s.PrintDelivery = delivery;
                s.PrintKitchen = kitchen;
                db.SaveChanges();
                ReceiptKinds.Forget(CurrentCompanyId);
                return Json(new { success = true, message = "Kaydedildi." });
            }
            catch (Exception ex)
            {
                return Fail("Ayar kaydedilemedi: " + ErrorLog.Hide(ex));
            }
        }

        // Önizleme: kaydedilmemiş fiş bilgileriyle örnek fiş
        [HttpPost]
        [JwtAuthorize(Roles = StationRoles)]
        public JsonResult Sample(string kind, string title, string address, string phone, string footerNote)
        {
            return Json(new { success = true, lines = ReceiptLayout.Sample(kind, new ReceiptHeader { Title = title, Address = address, Phone = phone, FooterNote = footerNote }, DateTime.Now) });
        }

        // ---------------------------------------------------------------- yazdırma

        // kind: bill (tableId) | delivery (orderId) | kitchen (orderId)
        // printerId: birden çok yazıcı varsa bu cihazın seçtiği. browser: yazıcı programını atla, satırları döndür.
        // Cevap: lines (tarayıcı bassın) | jobId + printer (sıraya kondu) | choose (yazıcı seçilmeli) | unreachable (yazıcı kapalı)
        [HttpPost]
        public JsonResult Print(string kind, int? tableId, int? orderId, int? printerId, bool browser = false)
        {
            try
            {
                string role = (User as ClaimsPrincipal)?.FindFirst(ClaimTypes.Role)?.Value ?? "";
                if (kind != ReceiptService.KitchenKind && role.StartsWith("Mutfak", StringComparison.Ordinal))
                    return Fail("Bu fişi yazdırma yetkiniz yok.");
                if (!ReceiptKinds.For(CurrentCompanyId).Has(kind))
                    return Fail("Bu fiş, Fiş Yazıcı sayfasında kapatılmış.");

                var service = Service;
                var printers = browser ? new List<ReceiptPrinters>() : service.PrintersFor(kind);
                var ready = printers.Where(p => PrinterStatus.Problem(p) == null).ToList();
                if (printers.Any() && !ready.Any())
                    return Json(new { success = true, unreachable = printers[0].Label, problem = PrinterStatus.Problem(printers[0]) });

                if (kind != ReceiptService.KitchenKind && ready.Count > 1)
                {
                    var chosen = ready.FirstOrDefault(p => p.PrinterId == printerId);
                    if (chosen == null) return Json(new { success = true, choose = ready.Select(p => new { id = p.PrinterId, label = p.Label }) });
                    ready = new List<ReceiptPrinters> { chosen };
                }

                var lines = kind == ReceiptService.Bill ? service.TableBill(tableId ?? 0)
                    : kind == ReceiptService.Delivery ? service.DeliverySlip(orderId ?? 0)
                    : service.KitchenCopy(orderId ?? 0);
                if (lines == null)
                    return Fail(kind == ReceiptService.Bill ? "Masanın açık hesabı bulunamadı." : kind == ReceiptService.Delivery ? "Paket sipariş bulunamadı." : "Siparişin mutfakta bekleyen ürünü yok.");

                LogPrint(kind, tableId, orderId, ready.Any() ? string.Join(", ", ready.Select(p => p.Label)) : "Tarayıcıdan");
                if (!ready.Any())
                {
                    db.SaveChanges();
                    return Json(new { success = true, lines });
                }

                var jobs = ready.Select(p => service.Enqueue(kind, lines, p)).ToList();
                db.SaveChanges();
                return Json(new { success = true, jobId = jobs[0].JobId, printer = string.Join(", ", ready.Select(p => p.Label)) });
            }
            catch (Exception ex)
            {
                return Fail("Fiş hazırlanamadı: " + ErrorLog.Hide(ex));
            }
        }

        private void LogPrint(string kind, int? tableId, int? orderId, string printer)
        {
            int companyId = CurrentCompanyId;
            string action = kind == ReceiptService.Bill ? "Hesap fişi yazdırdı" : kind == ReceiptService.Delivery ? "Paket fişi yazdırdı" : "Mutfak fişi yazdırdı";
            var order = kind == ReceiptService.Bill
                ? db.AppOrders.Where(o => o.TableId == tableId && o.CompanyId == companyId && o.Status != "Tamamlandı" && o.Status != "İptal").OrderBy(o => o.CreatedDate).FirstOrDefault()
                : db.AppOrders.FirstOrDefault(o => o.OrderId == orderId && o.CompanyId == companyId);
            Log(db, ActivityLog.Order, action, printer, order);
        }

        // Sıraya konan fiş basıldı mı?
        [HttpGet]
        public JsonResult JobStatus(int jobId)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var job = db.PrintJobs.FirstOrDefault(j => j.JobId == jobId && j.CompanyId == companyId);
                if (job == null) return Fail("Fiş bulunamadı.");
                return Json(new { success = true, printed = job.Status == ReceiptService.Printed, failed = job.Status == ReceiptService.Failed, error = job.Error }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Fail("Fiş durumu alınamadı: " + ErrorLog.Hide(ex));
            }
        }

        // ---------------------------------------------------------------- yazıcılar

        [HttpGet]
        [JwtAuthorize(Roles = StationRoles)]
        public JsonResult GetPrinters()
        {
            try
            {
                int companyId = CurrentCompanyId;
                var now = DateTime.Now;
                var printers = db.ReceiptPrinters.Where(p => p.CompanyId == companyId).OrderBy(p => p.PrinterId).ToList();
                var waiting = db.PrintJobs.Where(j => j.CompanyId == companyId && j.Status == ReceiptService.Waiting && j.ExpiresDate > now)
                    .GroupBy(j => j.PrinterId).ToDictionary(g => g.Key, g => g.Count());
                string current = AgentVersion();

                var agents = db.PrintAgents.Where(a => a.CompanyId == companyId).OrderBy(a => a.AgentId).ToList().Select(a => new
                {
                    id = a.AgentId,
                    computer = a.ComputerName,
                    online = PrinterStatus.IsAgentOnline(a.AgentId),
                    lastSeen = a.LastSeenDate.ToString("dd.MM.yyyy HH:mm"),
                    outdated = current != null && a.Version != current,
                    printers = printers.Where(p => p.AgentId == a.AgentId).Select(p => new
                    {
                        id = p.PrinterId,
                        systemName = p.SystemName,
                        label = p.Label,
                        paper = p.Paper,
                        bill = p.PrintBill,
                        delivery = p.PrintDelivery,
                        kitchen = p.PrintKitchen,
                        problem = PrinterStatus.Problem(p),
                        waiting = waiting.ContainsKey(p.PrinterId) ? waiting[p.PrinterId] : 0
                    })
                });
                return Json(new { success = true, agents, programReady = current != null }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Fail("Yazıcılar yüklenemedi: " + ErrorLog.Hide(ex));
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult SavePrinter(int printerId, string label, int paper, bool bill, bool delivery, bool kitchen)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var printer = db.ReceiptPrinters.FirstOrDefault(p => p.PrinterId == printerId && p.CompanyId == companyId);
                if (printer == null) return Fail("Yazıcı bulunamadı.");
                label = Clean(label);
                if (label == null || label.Length > 40) return Fail("Yazıcıya 1-40 harflik bir ad verin.");
                if (paper != 58 && paper != 80) return Fail("Kâğıt genişliği 58 ya da 80 mm olmalı.");

                if (kitchen && !db.ReceiptPrinters.Any(p => p.CompanyId == companyId && p.PrintKitchen)) Service.SkipWaitingKitchen();
                string changes = ActivityText.Join(
                    ActivityText.Change("Ad", printer.Label, label),
                    ActivityText.Change("Kâğıt", printer.Paper + " mm", paper + " mm"),
                    ActivityText.Change("Hesap fişi", printer.PrintBill, bill),
                    ActivityText.Change("Paket fişi", printer.PrintDelivery, delivery),
                    ActivityText.Change("Mutfak fişi", printer.PrintKitchen, kitchen));
                if (changes != null) Log(db, ActivityLog.Settings, "Yazıcıyı düzenledi", ActivityText.Join(printer.Label, changes));
                printer.Label = label;
                printer.Paper = paper;
                printer.PrintBill = bill;
                printer.PrintDelivery = delivery;
                printer.PrintKitchen = kitchen;
                db.SaveChanges();
                return Json(new { success = true, message = "Yazıcı kaydedildi." });
            }
            catch (Exception ex)
            {
                return Fail("Yazıcı kaydedilemedi: " + ErrorLog.Hide(ex));
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = StationRoles)]
        public JsonResult TestPrint(int printerId)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var printer = db.ReceiptPrinters.FirstOrDefault(p => p.PrinterId == printerId && p.CompanyId == companyId);
                if (printer == null) return Fail("Yazıcı bulunamadı.");
                string problem = PrinterStatus.Problem(printer);
                if (problem != null) return Fail(problem + ".");

                var lines = ReceiptLayout.Sample(printer.PrintKitchen && !printer.PrintBill ? "kitchen" : "bill", Service.Header(), DateTime.Now);
                lines.Insert(0, new ReceiptLine { t = "flag", a = "DENEME" });
                var job = Service.Enqueue(ReceiptService.Test, lines, printer);
                db.SaveChanges();
                return Json(new { success = true, jobId = job.JobId, printer = printer.Label });
            }
            catch (Exception ex)
            {
                return Fail("Deneme fişi gönderilemedi: " + ErrorLog.Hide(ex));
            }
        }

        // Bilgisayarı kaldırır: programın anahtarı geçersiz olur, yazıcıları ve bekleyen fişleri silinir
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult DeleteAgent(int agentId)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var agent = db.PrintAgents.FirstOrDefault(a => a.AgentId == agentId && a.CompanyId == companyId);
                if (agent == null) return Fail("Bilgisayar bulunamadı.");
                Log(db, ActivityLog.Settings, "Yazıcı bilgisayarını kaldırdı", agent.ComputerName, alert: true);
                db.PrintAgents.Remove(agent);
                db.SaveChanges();
                return Json(new { success = true, message = "Bilgisayar kaldırıldı." });
            }
            catch (Exception ex)
            {
                return Fail("Bilgisayar kaldırılamadı: " + ErrorLog.Hide(ex));
            }
        }

        // ---------------------------------------------------------------- program indirme ve eşleştirme kodu

        private string AgentPath => Server.MapPath("~/App_Data/print-agent/LezzetYazici.exe");

        private string AgentVersion()
        {
            return System.IO.File.Exists(AgentPath) ? FileVersionInfo.GetVersionInfo(AgentPath).FileVersion : null;
        }

        // Sunucu adresi ve tek kullanımlık kod dosyanın adındadır; program ilk açılışta buradan okur ve kendisi bağlanır,
        // kullanıcı bir şey yazmaz. Biçimi değiştirirseniz tools/print-agent/PairingName.cs de değişmeli.
        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public ActionResult DownloadAgent()
        {
            if (!System.IO.File.Exists(AgentPath)) return HttpNotFound("Yazıcı programı sunucuda bulunamadı.");
            string host = Request.Url.Host.ToLowerInvariant();
            if (!Regex.IsMatch(host, @"^[a-z0-9.\-]{1,100}$")) return HttpNotFound("Sunucu adresi okunamadı.");
            string name = "LezzetYazici_" + PrintPairing.NewCode(CurrentCompanyId) + "_" + (Request.Url.Scheme == "https" ? "s" : "h") + "_" + host
                + (Request.Url.IsDefaultPort ? "" : "+" + Request.Url.Port) + ".exe";
            Response.Cache.SetNoStore();
            return File(AgentPath, "application/octet-stream", name);
        }

        // Dosya adı değiştiyse programın penceresine elle yazılacak kod
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult NewPairingCode()
        {
            return Json(new { success = true, code = PrintPairing.NewCode(CurrentCompanyId), minutes = PrintPairing.ValidMinutes });
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }
}
