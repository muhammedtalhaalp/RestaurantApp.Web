using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Web;
using System.Web.Mvc;
using System.Web.Security;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // Sistem yönetim paneli (/Panel): LezzetPOS'u işleten kişi bütün işletmeleri, kullanıcılarını ve kayıtları buradan
    // görür ve yönetir. İşletme girişinden ayrı adres, ayrı hesap (PanelAdmins), ayrı oturum (PanelSession).
    // Sorguların şirketle sınırlanmadığı TEK controller budur; buradaki sorgular başka yere kopyalanmamalı.
    // Panelde yapılan her değişiklik ilgili işletmenin kayıtlarına "LezzetPOS yönetimi" adıyla yazılır.
    [PanelAuthorize]
    public partial class PanelController : Controller
    {
        private const int PageSize = 100;
        private const int MaxExport = 10000;
        private const int MinPasswordLength = 10;
        private const int CodeMinutes = 10;
        private const int MaxCodeAttempts = 5;
        private const int RememberDays = 30;
        private const string CodeKey = "PanelCode";
        private const string RememberCookie = "LezzetPanel";
        private const string RememberPurpose = "LezzetPOS.Panel.Remember";

        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        private void LogPanel(string action, int? companyId = null, string detail = null, bool alert = false, string who = "LezzetPOS yönetimi")
        {
            ActivityLog.Add(db, companyId, null, ActivityLog.Panel, action, detail, alert: alert, userName: who);
        }

        private JsonResult Fail(string message) => Json(new { success = false, message });

        #region GİRİŞ

        // Girişte şifreden sonra e-posta kodu istenir: bu hesap bütün işletmeleri açar, yalnız şifreye emanet edilmez.
        // İlk şifre ve unutulan şifre aynı yoldan belirlenir: izinli adrese kod gider (hesap yoksa o anda açılır).
        [Serializable]
        private class PendingCode
        {
            public string Email;
            public string Code;
            public bool ForPassword;
            public DateTime ExpiresAt;
            public int FailedAttempts;
        }

        [AllowAnonymous]
        public ActionResult Login()
        {
            if (PanelSession.Current(Session, db) != null) return Redirect("/Panel");
            return View();
        }

        public ActionResult Logout()
        {
            LogPanel("Panelden çıktı");
            db.SaveChanges();
            PanelSession.End(Session);
            return Redirect("/Panel/Login");
        }

        private string SendCode(string email, bool forPassword)
        {
            // Oturumdan bağımsız: aynı adrese, her iki amaç için ayrı ayrı, dakikada 1 ve saatte 10 kod
            string key = "PanelCodes_" + forPassword + "_" + email.ToLowerInvariant();
            var cache = System.Runtime.Caching.MemoryCache.Default;
            var sent = ((cache.Get(key) as List<DateTime>) ?? new List<DateTime>()).Where(t => DateTime.Now - t < TimeSpan.FromHours(1)).ToList();
            // Şifre belirlerken sınır belli edilmez: giriş yapmamış biri adresin yetkili olduğunu anlamasın
            if (sent.Any(t => DateTime.Now - t < TimeSpan.FromSeconds(50))) return forPassword ? null : "Yeni kod istemeden önce 1 dakika bekleyin.";
            if (sent.Count >= 10) return forPassword ? null : "Çok fazla kod istendi. Bir saat sonra tekrar deneyin.";

            string code = PasswordHasher.GenerateNumericCode(6);
            if (!EmailHelper.SendPanelCode(email, code)) return "Kod e-postası gönderilemedi. Sunucunun e-posta ayarını kontrol edin.";
            sent.Add(DateTime.Now);
            cache.Set(key, sent, DateTimeOffset.Now.AddHours(1));
            Session[CodeKey] = new PendingCode { Email = email, Code = code, ForPassword = forPassword, ExpiresAt = DateTime.Now.AddMinutes(CodeMinutes) };
            return null;
        }

        // Kod doğruysa null, değilse kullanıcıya gösterilecek metin
        private string CheckCode(string code, bool forPassword, out string email)
        {
            email = null;
            var pending = Session[CodeKey] as PendingCode;
            if (pending == null || pending.ForPassword != forPassword) return "Geçerli bir kod bulunamadı. Yeniden kod isteyin.";
            if (DateTime.Now > pending.ExpiresAt)
            {
                Session.Remove(CodeKey);
                return "Kodun süresi doldu. Yeniden kod isteyin.";
            }
            if (pending.Code != (code ?? "").Trim())
            {
                if (++pending.FailedAttempts >= MaxCodeAttempts)
                {
                    Session.Remove(CodeKey);
                    return "Çok fazla hatalı deneme yapıldı. Yeniden kod isteyin.";
                }
                return $"Kod hatalı. Kalan deneme hakkı: {MaxCodeAttempts - pending.FailedAttempts}";
            }
            email = pending.Email;
            return null;
        }

        [HttpPost]
        [AllowAnonymous]
        public JsonResult SignIn(string email, string password)
        {
            email = (email ?? "").Trim();
            string ip = Request.UserHostAddress, throttleKey = "panel:" + email;
            int minutes;
            if (LoginThrottle.IsBlocked(throttleKey, ip, out minutes))
                return Fail($"Çok fazla hatalı deneme. {minutes} dakika sonra tekrar deneyin.");

            var admin = PanelSession.IsAllowed(email) ? db.PanelAdmins.FirstOrDefault(a => a.Email == email) : null;
            bool needsUpgrade;
            if (admin == null || string.IsNullOrEmpty(password) || !PasswordHasher.Verify(password, admin.PasswordHash, out needsUpgrade))
            {
                LoginThrottle.RecordFailure(throttleKey, ip);
                LogPanel("Panele hatalı giriş denemesi", alert: true, who: "Bilinmiyor");
                db.SaveChanges();
                return Fail("E-posta veya şifre hatalı. İlk kez giriyorsanız aşağıdan şifrenizi belirleyin.");
            }
            LoginThrottle.RecordSuccess(throttleKey);

            if (IsRemembered(admin))
            {
                Enter(admin);
                return Json(new { success = true, redirectUrl = "/Panel" });
            }
            string error = SendCode(admin.Email, false);
            return error != null ? Fail(error) : Json(new { success = true, needsCode = true });
        }

        [HttpPost]
        [AllowAnonymous]
        public JsonResult ConfirmSignIn(string code, bool remember = false)
        {
            string email;
            string error = CheckCode(code, false, out email);
            if (error != null) return Fail(error);

            var admin = PanelSession.IsAllowed(email) ? db.PanelAdmins.FirstOrDefault(a => a.Email == email) : null;
            if (admin == null) return Fail("Bu hesap artık panele giremiyor.");
            Session.Remove(CodeKey);
            if (remember) Remember(admin);
            Enter(admin);
            return Json(new { success = true, redirectUrl = "/Panel" });
        }

        // Adresin izinli olup olmadığı belli edilmez: cevap hep aynıdır
        [HttpPost]
        [AllowAnonymous]
        public JsonResult SendPasswordCode(string email)
        {
            email = (email ?? "").Trim();
            if (PanelSession.IsAllowed(email))
            {
                string error = SendCode(email, true);
                if (error != null) return Fail(error);
            }
            return Json(new { success = true, message = "Bu adres panele yetkiliyse 6 haneli kod gönderildi." });
        }

        [HttpPost]
        [AllowAnonymous]
        public JsonResult SetPassword(string code, string newPassword)
        {
            if (string.IsNullOrWhiteSpace(newPassword) || newPassword.Length < MinPasswordLength)
                return Fail($"Şifre en az {MinPasswordLength} karakter olmalı.");
            string email;
            string error = CheckCode(code, true, out email);
            if (error != null) return Fail(error);
            if (!PanelSession.IsAllowed(email)) return Fail("Bu hesap artık panele giremiyor.");

            var admin = db.PanelAdmins.FirstOrDefault(a => a.Email == email);
            if (admin == null)
            {
                admin = new PanelAdmins { Email = email, CreatedDate = DateTime.Now };
                db.PanelAdmins.Add(admin);
            }
            admin.PasswordHash = PasswordHasher.Hash(newPassword);
            Session.Remove(CodeKey);
            LogPanel("Panel şifresini belirledi", alert: true);
            Enter(admin);   // kod, e-postanın sahibi olduğunu gösterdi
            return Json(new { success = true, redirectUrl = "/Panel" });
        }

        private void Enter(PanelAdmins admin)
        {
            admin.LastLoginDate = DateTime.Now;
            LogPanel("Panele giriş yaptı");
            db.SaveChanges();
            PanelSession.Start(Session, admin);
        }

        // "Bu bilgisayarda 30 gün kod sorma": yalnız kod adımını atlatır, şifre yine istenir. Şifre değişince geçersizdir.
        private void Remember(PanelAdmins admin)
        {
            var expires = DateTime.UtcNow.AddDays(RememberDays);
            byte[] data = Encoding.UTF8.GetBytes(admin.Id + "|" + expires.Ticks + "|" + admin.PasswordHash);
            Response.Cookies.Add(new HttpCookie(RememberCookie, HttpServerUtility.UrlTokenEncode(MachineKey.Protect(data, RememberPurpose)))
            {
                HttpOnly = true,
                Secure = Request.IsSecureConnection,
                SameSite = SameSiteMode.Strict,
                Path = "/Panel",
                Expires = expires.ToLocalTime()
            });
        }

        private bool IsRemembered(PanelAdmins admin)
        {
            string value = Request.Cookies[RememberCookie]?.Value;
            if (string.IsNullOrEmpty(value)) return false;
            try
            {
                var parts = Encoding.UTF8.GetString(MachineKey.Unprotect(HttpServerUtility.UrlTokenDecode(value), RememberPurpose)).Split(new[] { '|' }, 3);
                return parts[0] == admin.Id.ToString() && long.Parse(parts[1]) > DateTime.UtcNow.Ticks && parts[2] == admin.PasswordHash;
            }
            catch (Exception)
            {
                return false;   // bozuk ya da başka sunucunun çerezi: kod istenir
            }
        }

        #endregion

        #region İŞLETMELER

        public ActionResult Index()
        {
            return View();
        }

        private static string StateOf(DateTime? endsAt, DateTime now) => !endsAt.HasValue ? "suresiz" : now < endsAt.Value ? "sureli" : "bitti";

        private static int? DaysLeft(DateTime? endsAt, DateTime now)
        {
            return endsAt.HasValue && endsAt.Value > now ? (int)Math.Ceiling((endsAt.Value - now).TotalDays) : (int?)null;
        }

        [HttpGet]
        public JsonResult GetCompanies()
        {
            try
            {
                DateTime now = DateTime.Now, month = now.AddDays(-30), day = now.AddHours(-24), today = now.Date;
                var rows = db.Companies.Select(c => new
                {
                    c.Id,
                    c.Name,
                    c.CreatedDate,
                    c.TrialEndsAt,
                    Admin = c.AppUsers.Where(u => u.Role == "Admin").OrderBy(u => u.UserId).Select(u => new { u.FullName, u.Email }).FirstOrDefault(),
                    Users = c.AppUsers.Count(u => u.IsActive),
                    Orders = db.AppOrders.Count(o => o.CompanyId == c.Id && o.CreatedDate >= month && o.Status != "İptal"),
                    LastOrder = db.AppOrders.Where(o => o.CompanyId == c.Id).Max(o => (DateTime?)o.CreatedDate),
                    c.PlanKey,
                    Errors = db.ActivityLogs.Count(l => l.CompanyId == c.Id && l.Category == ActivityLog.Error && l.CreatedDate >= day),
                    Waiting = db.SupportTickets.Count(t => t.CompanyId == c.Id && t.Status == SupportBox.Waiting),
                    DueNotes = db.CompanyNotes.Count(x => x.CompanyId == c.Id && x.RemindOn <= today),
                    LastAction = db.ActivityLogs.Where(l => l.CompanyId == c.Id && l.Category != ActivityLog.Panel).Max(l => (DateTime?)l.CreatedDate)
                }).ToList();

                var data = rows.Select(c => new
                {
                    id = c.Id,
                    name = c.Name,
                    created = c.CreatedDate?.ToString("yyyy-MM-dd"),
                    state = StateOf(c.TrialEndsAt, now),
                    daysLeft = DaysLeft(c.TrialEndsAt, now),
                    endsAt = c.TrialEndsAt?.ToString("yyyy-MM-dd"),
                    adminName = c.Admin?.FullName,
                    adminEmail = c.Admin?.Email,
                    users = c.Users,
                    orders = c.Orders,
                    plan = PlanName(c.PlanKey),
                    attention = CompanyAttention.For(now, c.CreatedDate, c.TrialEndsAt, c.LastOrder, c.Errors, c.Waiting, c.DueNotes)
                        .Select(r => new { key = r.Key, text = r.Text }).ToList(),
                    lastActivity = new[] { c.LastOrder, c.LastAction }.Max()?.ToString("yyyy-MM-ddTHH:mm:ss")
                }).OrderByDescending(c => c.lastActivity).ThenBy(c => c.name).ToList();

                return Json(new
                {
                    success = true,
                    data,
                    errorsToday = db.ActivityLogs.Count(l => l.Category == ActivityLog.Error && l.CreatedDate >= day)
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İşletmeler yüklenemedi: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        public ActionResult Company(int id)
        {
            if (!db.Companies.Any(c => c.Id == id)) return Redirect("/Panel");
            ViewBag.CompanyId = id;
            return View();
        }

        [HttpGet]
        public JsonResult GetCompany(int id)
        {
            try
            {
                var company = db.Companies.FirstOrDefault(c => c.Id == id);
                if (company == null) return Json(new { success = false, message = "İşletme bulunamadı." }, JsonRequestBehavior.AllowGet);

                DateTime now = DateTime.Now, month = now.AddDays(-30), day = now.AddHours(-24);
                var lastSignIns = db.ActivityLogs.Where(l => l.CompanyId == id && l.Action == ActivityLog.SignedIn && l.UserId != null)
                    .GroupBy(l => l.UserId).Select(g => new { g.Key, Last = g.Max(l => l.CreatedDate) }).ToList().ToDictionary(x => x.Key, x => x.Last);
                var users = db.AppUsers.Where(u => u.CompanyId == id).ToList()
                    .OrderByDescending(u => u.IsActive).ThenByDescending(u => u.Role == "Admin").ThenBy(u => u.FullName)
                    .Select(u => new
                    {
                        id = u.UserId,
                        name = u.FullName,
                        email = u.Email,
                        role = u.Role,
                        isActive = u.IsActive,
                        mustChange = u.MustChangePassword,
                        lastSignIn = lastSignIns.ContainsKey(u.UserId) ? lastSignIns[u.UserId].ToString("yyyy-MM-ddTHH:mm:ss") : null
                    }).ToList();

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        id,
                        name = company.Name,
                        created = company.CreatedDate?.ToString("yyyy-MM-dd"),
                        state = StateOf(company.TrialEndsAt, now),
                        daysLeft = DaysLeft(company.TrialEndsAt, now),
                        endsAt = company.TrialEndsAt?.ToString("yyyy-MM-dd"),
                        tables = db.AppTables.Count(t => t.CompanyId == id && t.IsActive),
                        products = db.AppProducts.Count(p => p.CompanyId == id && p.IsActive),
                        orders = db.AppOrders.Count(o => o.CompanyId == id && o.CreatedDate >= month && o.Status != "İptal"),
                        errorsToday = db.ActivityLogs.Count(l => l.CompanyId == id && l.Category == ActivityLog.Error && l.CreatedDate >= day),
                        users,
                        planKey = company.PlanKey,
                        plan = PlanName(company.PlanKey),
                        plans = ProductInfo.Plans.Select(p => new { key = p.Key, name = p.Name }).ToList(),
                        methods = PaymentMethods.Select(m => new { key = m.Key, name = m.Value }).ToList(),
                        payments = db.CompanyPayments.Where(p => p.CompanyId == id).OrderByDescending(p => p.PaidDate).ThenByDescending(p => p.Id)
                            .ToList().Select(PaymentRow).ToList(),
                        notes = db.CompanyNotes.Where(n => n.CompanyId == id).OrderByDescending(n => n.Id).ToList().Select(n => new
                        {
                            id = n.Id, text = n.Text, created = n.CreatedDate.ToString("yyyy-MM-dd"), remindOn = n.RemindOn?.ToString("yyyy-MM-dd"), due = n.RemindOn <= now
                        }).ToList(),
                        waitingTickets = db.SupportTickets.Count(t => t.CompanyId == id && t.Status == SupportBox.Waiting)
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İşletme yüklenemedi: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        private static string PeriodText(DateTime? endsAt)
        {
            return !endsAt.HasValue ? "süresiz" : endsAt <= DateTime.Now ? "kapalı" : endsAt.Value.ToString("d MMMM yyyy") + " sonuna kadar";
        }

        // Seçilen günün sonu. Uygunsa null, değilse gösterilecek cümle döner.
        private static string ParseEnd(string date, out DateTime? endsAt)
        {
            DateTime? day = ParseDay(date);
            endsAt = day?.AddDays(1).AddSeconds(-1);
            return day == null || day < DateTime.Today || day > DateTime.Today.AddYears(10) ? "Bugün ya da daha sonraki bir bitiş günü seçin." : null;
        }

        // mode: "tarih" (date gününün sonuna kadar açık) | "suresiz" | "durdur" (hemen kapanır, veriler silinmez)
        [HttpPost]
        public JsonResult SetPeriod(int companyId, string mode, string date)
        {
            try
            {
                var company = db.Companies.FirstOrDefault(c => c.Id == companyId);
                if (company == null) return Fail("İşletme bulunamadı.");

                DateTime now = DateTime.Now;
                DateTime? endsAt;
                if (mode == "suresiz") endsAt = null;
                else if (mode == "durdur") endsAt = now;
                else
                {
                    string error = ParseEnd(mode == "tarih" ? date : null, out endsAt);
                    if (error != null) return Fail(error);
                }

                LogPanel(mode == "durdur" ? "Kullanımı durdurdu" : "Kullanım süresini değiştirdi", companyId,
                    ActivityText.Change("Süre", PeriodText(company.TrialEndsAt), PeriodText(endsAt)), alert: mode == "durdur");
                company.TrialEndsAt = endsAt;
                db.SaveChanges();
                TrialStatus.Forget(companyId);
                return Json(new { success = true, message = mode == "durdur" ? "Kullanım durduruldu." : "Kullanım süresi güncellendi." });
            }
            catch (Exception ex)
            {
                return Fail("Süre değiştirilemedi: " + ErrorLog.Hide(ex));
            }
        }

        // Geçici şifre kullanıcının kendi e-postasına gider; ilk girişte kendi şifresini belirler
        [HttpPost]
        public JsonResult ResetUserPassword(int userId)
        {
            try
            {
                var user = db.AppUsers.FirstOrDefault(u => u.UserId == userId);
                if (user == null) return Fail("Kullanıcı bulunamadı.");
                if (!user.IsActive) return Fail("Hesap kapalı. Önce hesabı açın.");

                string password = PasswordHasher.GenerateNumericCode(8);
                // Önce e-posta: gönderilemezse şifre değişmez, kullanıcı dışarıda kalmaz
                if (!EmailHelper.SendTemporaryPassword(user.Email, user.FullName, password))
                    return Fail("E-posta gönderilemedi, şifre değiştirilmedi.");
                user.PasswordHash = PasswordHasher.Hash(password);
                user.MustChangePassword = true;
                LogPanel("Kullanıcının şifresini sıfırladı", user.CompanyId, $"{user.FullName} · {user.Role}", alert: true);
                db.SaveChanges();
                UserStatus.Forget(user.UserId);
                LoginThrottle.RecordSuccess(user.Username);   // çok deneyip kilitlendiyse beklemeden girebilsin
                LoginThrottle.RecordSuccess(user.Email);
                return Json(new { success = true, message = $"Geçici şifre {user.Email} adresine gönderildi." });
            }
            catch (Exception ex)
            {
                return Fail("Şifre sıfırlanamadı: " + ErrorLog.Hide(ex));
            }
        }

        [HttpPost]
        public JsonResult SetUserActive(int userId, bool active)
        {
            try
            {
                var user = db.AppUsers.FirstOrDefault(u => u.UserId == userId);
                if (user == null) return Fail("Kullanıcı bulunamadı.");
                if (user.IsActive == active) return Json(new { success = true, message = "Hesap zaten bu durumda." });

                user.IsActive = active;
                LogPanel(active ? "Kullanıcı hesabını açtı" : "Kullanıcı hesabını kapattı", user.CompanyId, $"{user.FullName} · {user.Role}", alert: !active);
                db.SaveChanges();
                UserStatus.Forget(user.UserId);
                return Json(new { success = true, message = active ? "Hesap açıldı." : "Hesap kapatıldı, artık giriş yapamaz." });
            }
            catch (Exception ex)
            {
                return Fail("Hesap değiştirilemedi: " + ErrorLog.Hide(ex));
            }
        }

        #endregion

        #region KAYITLAR

        // Yalnız okunur: kayıtları değiştiren ya da silen bir action bilerek yoktur
        public ActionResult Logs()
        {
            return View();
        }

        // from, to: gün (dahil), yyyy-MM-dd. orderId verilirse tarih ve diğer süzmeler dikkate alınmaz: o siparişin bütün geçmişi gelir.
        // before: önceki sayfanın son kaydı. export: Excel için sayfalamadan (en çok MaxExport).
        [HttpGet]
        public JsonResult GetLogs(string from, string to, int? companyId, int? userId, string category, string q, bool onlyAlerts = false,
            int? orderId = null, long? before = null, bool export = false)
        {
            try
            {
                IQueryable<ActivityLogs> query = db.ActivityLogs;
                var people = new List<object>();
                var counts = new Dictionary<string, int>();

                if (orderId.HasValue)
                {
                    query = query.Where(l => l.OrderId == orderId);
                }
                else
                {
                    DateTime start = ParseDay(from) ?? DateTime.Today;
                    DateTime end = (ParseDay(to) ?? DateTime.Today).AddDays(1);
                    query = query.Where(l => l.CreatedDate >= start && l.CreatedDate < end);

                    if (companyId.HasValue) query = query.Where(l => l.CompanyId == companyId);

                    // Kişi listesi: seçilen işletmede bu aralıkta işlemi olanlar (hesabı sonradan silinmiş olanlar dahil)
                    if (companyId.HasValue && before == null && !export)
                    {
                        people = query.Where(l => l.UserId != null).GroupBy(l => l.UserId)
                            .Select(g => new { id = g.Key, last = g.OrderByDescending(l => l.Id).FirstOrDefault() })
                            .Select(x => new { x.id, name = x.last.UserName, role = x.last.UserRole })
                            .ToList().OrderBy(x => x.name, StringComparer.Create(new CultureInfo("tr-TR"), true)).ToList<object>();
                    }

                    if (userId.HasValue) query = query.Where(l => l.UserId == userId);
                    q = (q ?? "").Trim();
                    if (q.Length > 0)
                    {
                        int number;
                        bool isNumber = int.TryParse(q.TrimStart('#'), out number);
                        query = query.Where(l => l.UserName.Contains(q) || l.Action.Contains(q) || l.Detail.Contains(q) || l.Place.Contains(q)
                            || (isNumber && l.OrderId == number));
                    }

                    // Düğmelerdeki sayılar: tarih, kişi ve arama uygulanmış, tür uygulanmamış
                    if (before == null && !export)
                    {
                        counts = query.GroupBy(l => l.Category).Select(g => new { g.Key, n = g.Count() }).ToList().ToDictionary(x => x.Key, x => x.n);
                        counts["uyari"] = query.Count(l => l.IsAlert);
                    }
                    if (onlyAlerts) query = query.Where(l => l.IsAlert);
                    else if (!string.IsNullOrEmpty(category)) query = query.Where(l => l.Category == category);
                }

                if (before.HasValue) query = query.Where(l => l.Id < before);
                int take = export || orderId.HasValue ? MaxExport : PageSize;
                var rows = query.OrderByDescending(l => l.Id).Take(take + 1).ToList();

                var companies = db.Companies.OrderBy(c => c.Name).Select(c => new { id = c.Id, name = c.Name }).ToList();
                var companyNames = companies.ToDictionary(c => c.id, c => c.name);

                return new JsonResult
                {
                    JsonRequestBehavior = JsonRequestBehavior.AllowGet,
                    MaxJsonLength = int.MaxValue,
                    Data = new
                    {
                        success = true,
                        hasMore = rows.Count > take,
                        companies,
                        people,
                        counts,
                        data = rows.Take(take).Select(l => new
                        {
                            id = l.Id,
                            date = l.CreatedDate.ToString("yyyy-MM-dd"),
                            time = l.CreatedDate.ToString("HH:mm:ss"),
                            userId = l.UserId,
                            user = l.UserName,
                            company = l.CompanyId.HasValue && companyNames.ContainsKey(l.CompanyId.Value) ? companyNames[l.CompanyId.Value] : null,
                            role = l.UserRole,
                            category = l.Category,
                            action = l.Action,
                            place = l.Place,
                            orderId = l.OrderId,
                            detail = l.Detail,
                            amount = l.Amount,
                            alert = l.IsAlert,
                            device = l.Device,
                            ip = l.IpAddress
                        }).ToList()
                    }
                };
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Kayıtlar yüklenemedi: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        #endregion

        private static DateTime? ParseDay(string value)
        {
            DateTime day;
            return DateTime.TryParseExact(value ?? "", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out day) ? day : (DateTime?)null;
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }
}
