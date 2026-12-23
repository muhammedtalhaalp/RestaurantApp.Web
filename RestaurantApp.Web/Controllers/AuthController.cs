using System;
using System.Linq;
using System.Security.Claims;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;
using RestaurantApp.Web.Models;

namespace RestaurantApp.Web.Controllers
{
    public class AuthController : Controller
    {
        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        private const int MinPasswordLength = 6;
        private const int OtpValidMinutes = 5;
        private const int OtpMaxFailedAttempts = 5;
        private const string OtpSessionKey = "PendingOtp";

        [Serializable]
        private class PendingOtp
        {
            public int UserId { get; set; }
            public string Code { get; set; }
            public DateTime ExpiresAt { get; set; }
            public int FailedAttempts { get; set; }
            public bool IsVerified { get; set; }
        }

        public ActionResult Login()
        {
            return View();
        }

        // Sunucu tarafındaki oturumu (Session'daki JWT dahil) sonlandırır; localStorage'ı layout'taki JS temizler
        public ActionResult Logout()
        {
            if (Session["UserId"] is int)
            {
                var user = db.AppUsers.Find((int)Session["UserId"]);
                if (user != null)
                {
                    ActivityLog.Add(db, user.CompanyId, user, ActivityLog.Login, ActivityLog.SignedOut);
                    db.SaveChanges();
                }
            }
            Session.Clear();
            Session.Abandon();
            return RedirectToAction("Login");
        }

        #region KAYIT (E-POSTA DOĞRULAMALI)

        // Yeni işletme iki adımda açılır: ApiRegister bilgileri doğrular ve e-postaya 6 haneli kod gönderir
        // (bilgiler, şifre hash'lenmiş olarak oturumda bekler); RegisterVerify kod doğruysa işletmeyi ve yönetici
        // hesabını oluşturur. Böylece başkasının e-posta adresiyle hesap açılamaz.
        private const string RegisterSessionKey = "PendingRegistration";
        private const int RegisterCodeMinutes = 10;
        private const int RegisterMaxResends = 3;

        [Serializable]
        private class PendingRegistration
        {
            public string CompanyName { get; set; }
            public string FullName { get; set; }
            public string Email { get; set; }
            public string PasswordHash { get; set; }
            public string Code { get; set; }
            public DateTime ExpiresAt { get; set; }
            public DateTime SentAt { get; set; }
            public int FailedAttempts { get; set; }
            public int Resends { get; set; }
        }

        private bool EmailInUse(string email)
        {
            return db.AppUsers.Any(u => u.Username == email || u.Email == email);
        }

        [HttpPost]
        public JsonResult ApiRegister(RegisterViewModel model)
        {
            if (model == null || !ModelState.IsValid)
            {
                var first = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).FirstOrDefault(m => !string.IsNullOrEmpty(m));
                return Json(new { success = false, message = first ?? "Lütfen tüm alanları doldurun." });
            }

            string email = model.Email.Trim();
            if (EmailInUse(email))
            {
                return Json(new { success = false, message = "Bu e-posta adresi zaten kullanımda!" });
            }

            if (!LoginThrottle.TryRegister(Request.UserHostAddress))
            {
                return Json(new { success = false, message = "Bu bağlantıdan çok fazla kayıt denendi. Lütfen bir saat sonra tekrar deneyin." });
            }

            var pending = new PendingRegistration
            {
                CompanyName = model.CompanyName.Trim(),
                FullName = model.FullName.Trim(),
                Email = email,
                PasswordHash = PasswordHasher.Hash(model.Password),
                Code = PasswordHasher.GenerateNumericCode(ResetCodeDigits),
                ExpiresAt = DateTime.Now.AddMinutes(RegisterCodeMinutes),
                SentAt = DateTime.Now
            };

            if (!EmailHelper.SendRegistrationCode(email, pending.Code))
            {
                return Json(new { success = false, message = "Doğrulama e-postası gönderilemedi. Adresi kontrol edip tekrar deneyin." });
            }

            Session[RegisterSessionKey] = pending;
            return Json(new { success = true, needsCode = true, email = email, message = "E-posta adresinize 6 haneli doğrulama kodu gönderildi." });
        }

        [HttpPost]
        public JsonResult RegisterResendCode()
        {
            var pending = Session[RegisterSessionKey] as PendingRegistration;
            if (pending == null)
                return Json(new { success = false, message = "Bekleyen kayıt bulunamadı. Lütfen formu yeniden doldurun." });
            if (DateTime.Now - pending.SentAt < TimeSpan.FromMinutes(1))
                return Json(new { success = false, message = "Yeni kod istemeden önce 1 dakika bekleyin." });
            if (pending.Resends >= RegisterMaxResends)
                return Json(new { success = false, message = "Çok fazla kod istendi. Lütfen formu yeniden doldurun." });

            pending.Code = PasswordHasher.GenerateNumericCode(ResetCodeDigits);
            pending.ExpiresAt = DateTime.Now.AddMinutes(RegisterCodeMinutes);
            pending.SentAt = DateTime.Now;
            pending.FailedAttempts = 0;
            pending.Resends++;
            if (!EmailHelper.SendRegistrationCode(pending.Email, pending.Code))
                return Json(new { success = false, message = "E-posta gönderilemedi. Lütfen biraz sonra tekrar deneyin." });
            return Json(new { success = true, message = "Yeni kod gönderildi." });
        }

        [HttpPost]
        public JsonResult RegisterVerify(string code)
        {
            var pending = Session[RegisterSessionKey] as PendingRegistration;
            if (pending == null)
                return Json(new { success = false, message = "Bekleyen kayıt bulunamadı. Lütfen formu yeniden doldurun." });
            if (DateTime.Now > pending.ExpiresAt)
                return Json(new { success = false, message = "Kodun süresi doldu. Yeni kod isteyin." });
            if (string.IsNullOrWhiteSpace(code) || pending.Code != code.Trim())
            {
                pending.FailedAttempts++;
                if (pending.FailedAttempts >= OtpMaxFailedAttempts)
                {
                    Session[RegisterSessionKey] = null;
                    return Json(new { success = false, message = "Çok fazla hatalı deneme yapıldı. Lütfen formu yeniden doldurun." });
                }
                return Json(new { success = false, message = $"Doğrulama kodu hatalı. Kalan deneme hakkı: {OtpMaxFailedAttempts - pending.FailedAttempts}" });
            }

            // Kod beklerken aynı adresle başka kayıt tamamlanmış olabilir
            if (EmailInUse(pending.Email))
            {
                Session[RegisterSessionKey] = null;
                return Json(new { success = false, message = "Bu e-posta adresi zaten kullanımda!" });
            }

            try
            {
                // Yeni işletme 14 gün ücretsiz dener (Helpers/TrialStatus); süre dolunca Subscription/Expired
                var newCompany = new Companies
                {
                    Name = pending.CompanyName,
                    CreatedDate = DateTime.Now,
                    TrialEndsAt = DateTime.Now.AddDays(TrialStatus.TrialDays),
                    // Gün sonu: kasa kapatılınca biter (Gün Sonu sayfasından değiştirilebilir, Database/019)
                    DayEndMode = DailyReportController.ModeManual,
                    DayEndMinutes = 0
                };
                db.Companies.Add(newCompany);
                db.SaveChanges();

                ActivityLog.Add(db, newCompany.Id, null, ActivityLog.Login, "İşletme hesabı açıldı", pending.CompanyName, userName: pending.FullName);
                db.AppUsers.Add(new AppUsers
                {
                    CompanyId = newCompany.Id,
                    CompanyName = pending.CompanyName,
                    FullName = pending.FullName,
                    Username = pending.Email,
                    Email = pending.Email,
                    PasswordHash = pending.PasswordHash,
                    Role = "Admin",
                    IsActive = true,
                    CreatedDate = DateTime.Now
                });
                db.SaveChanges();
                Session[RegisterSessionKey] = null;

                return Json(new { success = true, email = pending.Email, message = $"Kayıt tamamlandı! {TrialStatus.TrialDays} günlük ücretsiz denemeniz başladı; şimdi giriş yapabilirsiniz." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hesap açılamadı: " + ErrorLog.Hide(ex) });
            }
        }

        #endregion

        [HttpPost]
        public JsonResult ApiLogin(LoginViewModel model)
        {
            if (!ModelState.IsValid || model == null || string.IsNullOrEmpty(model.Username) || string.IsNullOrEmpty(model.Password))
            {
                return Json(new { success = false, message = "Lütfen bilgilerinizi eksiksiz girin." });
            }

            // Şifre tahminini yavaşlatır: hesap başına 15 dakikada 5, IP başına 20 hatalı deneme (Helpers/LoginThrottle)
            string clientIp = Request.UserHostAddress;
            int waitMinutes;
            if (LoginThrottle.IsBlocked(model.Username, clientIp, out waitMinutes))
            {
                return Json(new { success = false, message = $"Çok fazla hatalı giriş denemesi. Lütfen {waitMinutes} dakika sonra tekrar deneyin." });
            }

            var user = db.AppUsers.FirstOrDefault(u =>
                (u.Username == model.Username || u.Email == model.Username) &&
                u.IsActive == true);

            bool needsUpgrade;
            if (user == null || !PasswordHasher.Verify(model.Password, user.PasswordHash, out needsUpgrade))
            {
                LoginThrottle.RecordFailure(model.Username, clientIp);
                LogFailedSignIn(model.Username, user);
                return Json(new { success = false, message = "E-posta veya şifre hatalı!" });
            }
            LoginThrottle.RecordSuccess(model.Username);

            // Düz metin saklanmış eski şifreyi ilk başarılı girişte hash'e çevir
            if (needsUpgrade)
            {
                user.PasswordHash = PasswordHasher.Hash(model.Password);
            }
            ActivityLog.AddSignIn(db, user);
            db.SaveChanges();

            string token = JwtHelper.GenerateToken(user.UserId, user.Username, user.Role, user.CompanyId);


            Session["JWToken"] = token;
            Session["UserId"] = user.UserId;
            Session["UserRole"] = user.Role;
            Session["FullName"] = user.FullName;

            // Geçici şifreyle ilk giriş önce şifre belirleme sayfasına; deneme süresi dolmuşsa giriş yine
            // yapılır (veriler silinmez) ama bilgi sayfasına gidilir
            string redirectUrl = user.MustChangePassword ? "/Auth/SetPassword"
                : TrialStatus.IsExpired(user.CompanyId, DateTime.Now) ? "/Subscription/Expired" : RoleHome.For(user.Role);

            return Json(new
            {
                success = true,
                token = token,
                username = user.Username,
                fullName = user.FullName,
                role = user.Role,
                mustChangePassword = user.MustChangePassword,
                avatar = user.AvatarKey,
                redirectUrl = redirectUrl
            });
        }

        // Denenen şifre asla kaydedilmez. Kayıtlı olmayan hesapta yazılan ad da kaydedilmez: insanlar oraya
        // yanlışlıkla şifresini yazabiliyor; adresi (IP) yeterli.
        private void LogFailedSignIn(string username, AppUsers activeUser)
        {
            var user = activeUser ?? db.AppUsers.FirstOrDefault(u => u.Username == username || u.Email == username);
            if (user == null)
                ActivityLog.Add(db, null, null, ActivityLog.Login, "Hatalı giriş denemesi", "Kayıtlı olmayan hesap", alert: true, userName: "Bilinmiyor");
            else ActivityLog.Add(db, user.CompanyId, user, ActivityLog.Login, "Hatalı giriş denemesi",
                activeUser == null ? "Hesap kapalı (işten ayrılmış)" : "Şifre yanlış", alert: true);
            db.SaveChanges();
        }

        #region ŞİFREMİ UNUTTUM (GİRİŞ SAYFASI, OTURUM AÇMADAN)

        // Oturum açmadan şifre sıfırlama: e-postaya 6 haneli kod gider, kod + yeni şifre tek adımda onaylanır.
        // Kod tahminini zorlaştırmak için: kod 6 hane, 5 hatalı denemede iptal, aynı hesaba en fazla
        // dakikada 1 ve saatte 5 kod (oturumdan bağımsız, sunucu belleğinde sayılır).
        private const string ResetOtpSessionKey = "PendingPasswordReset";
        private const int ResetCodeDigits = 6;
        private const int ResetMaxCodesPerHour = 5;
        private static readonly object ResetLock = new object();

        // Hesabın var olup olmadığını belli etmemek için kayıtlı olsun olmasın aynı cevap verilir
        private const string ResetGenericMessage = "Bu e-posta adresi kayıtlıysa 6 haneli doğrulama kodu gönderildi. Gelen kutunuzu ve gereksiz klasörünü kontrol edin.";

        private static bool TryReserveResetCode(int userId, out string error)
        {
            string key = "PasswordResetSends_" + userId;
            lock (ResetLock)
            {
                var cache = System.Runtime.Caching.MemoryCache.Default;
                var sends = ((cache.Get(key) as System.Collections.Generic.List<DateTime>) ?? new System.Collections.Generic.List<DateTime>())
                    .Where(t => DateTime.Now - t < TimeSpan.FromHours(1)).ToList();
                if (sends.Any(t => DateTime.Now - t < TimeSpan.FromMinutes(1)))
                {
                    error = "Yeni kod istemeden önce 1 dakika bekleyin.";
                    return false;
                }
                if (sends.Count >= ResetMaxCodesPerHour)
                {
                    error = "Bu hesap için çok fazla kod istendi. Lütfen bir saat sonra tekrar deneyin.";
                    return false;
                }
                sends.Add(DateTime.Now);
                cache.Set(key, sends, DateTimeOffset.Now.AddHours(1));
                error = null;
                return true;
            }
        }

        private AppUsers FindActiveUserByEmail(string email)
        {
            if (string.IsNullOrWhiteSpace(email)) return null;
            email = email.Trim();
            return db.AppUsers.FirstOrDefault(u => (u.Email == email || u.Username == email) && u.IsActive);
        }

        [HttpPost]
        [AllowAnonymous]
        public JsonResult ForgotPasswordSendCode(string email)
        {
            if (string.IsNullOrWhiteSpace(email))
            {
                return Json(new { success = false, message = "E-posta adresinizi yazın." });
            }

            var user = FindActiveUserByEmail(email);
            if (user == null || string.IsNullOrEmpty(user.Email))
            {
                Session[ResetOtpSessionKey] = null;
                return Json(new { success = true, message = ResetGenericMessage });
            }

            string limitError;
            if (!TryReserveResetCode(user.UserId, out limitError))
            {
                return Json(new { success = false, message = limitError });
            }

            string code = PasswordHasher.GenerateNumericCode(ResetCodeDigits);
            Session[ResetOtpSessionKey] = new PendingOtp
            {
                UserId = user.UserId,
                Code = code,
                ExpiresAt = DateTime.Now.AddMinutes(OtpValidMinutes)
            };

            if (!EmailHelper.SendVerificationCode(user.Email, code))
            {
                Session[ResetOtpSessionKey] = null;
                return Json(new { success = false, message = "E-posta gönderilemedi. Lütfen daha sonra tekrar deneyin." });
            }
            return Json(new { success = true, message = ResetGenericMessage });
        }

        [HttpPost]
        [AllowAnonymous]
        public JsonResult ForgotPasswordReset(string email, string code, string newPassword)
        {
            var otp = Session[ResetOtpSessionKey] as PendingOtp;
            var user = FindActiveUserByEmail(email);

            if (otp == null || user == null || otp.UserId != user.UserId)
            {
                return Json(new { success = false, message = "Geçerli bir doğrulama kodu bulunamadı. Lütfen yeni kod isteyin." });
            }
            if (DateTime.Now > otp.ExpiresAt)
            {
                Session[ResetOtpSessionKey] = null;
                return Json(new { success = false, message = "Doğrulama kodunun süresi doldu. Lütfen yeni kod isteyin." });
            }
            if (string.IsNullOrWhiteSpace(code) || otp.Code != code.Trim())
            {
                otp.FailedAttempts++;
                if (otp.FailedAttempts >= OtpMaxFailedAttempts)
                {
                    Session[ResetOtpSessionKey] = null;
                    return Json(new { success = false, message = "Çok fazla hatalı deneme yapıldı. Lütfen yeni kod isteyin." });
                }
                return Json(new { success = false, message = $"Doğrulama kodu hatalı. Kalan deneme hakkı: {OtpMaxFailedAttempts - otp.FailedAttempts}" });
            }
            if (string.IsNullOrWhiteSpace(newPassword) || newPassword.Length < MinPasswordLength)
            {
                // Kod doğru; şifre kuralına uymuyorsa kod iptal edilmez, kullanıcı yalnızca şifreyi düzeltir
                return Json(new { success = false, message = $"Yeni şifre en az {MinPasswordLength} karakter olmalıdır." });
            }

            user.PasswordHash = PasswordHasher.Hash(newPassword);
            user.MustChangePassword = false;
            ActivityLog.Add(db, user.CompanyId, user, ActivityLog.Login, "Şifresini sıfırladı", "“Şifremi unuttum” ile, e-posta koduyla");
            db.SaveChanges();
            UserStatus.Forget(user.UserId);
            Session[ResetOtpSessionKey] = null;

            return Json(new { success = true, message = "Şifreniz değiştirildi. Yeni şifrenizle giriş yapabilirsiniz." });
        }

        #endregion

        #region ORTAK PROFİL AYARLARI (TÜM ROLLER İÇİN)

        // Kullanıcı yalnızca JwtAuthorize'ın doğruladığı token'daki kimlikten bulunur
        private AppUsers GetCurrentUser()
        {
            var principal = User as ClaimsPrincipal;
            string idClaim = principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value;

            int userId;
            if (!int.TryParse(idClaim, out userId)) return null;

            return db.AppUsers.FirstOrDefault(u => u.UserId == userId && u.IsActive);
        }

        // Kodu kontrol eder; yanlış denemeleri sayar, süre dolduysa veya deneme hakkı bittiyse kodu iptal eder
        private bool TryCheckOtp(int userId, string code, out string errorMessage)
        {
            var otp = Session[OtpSessionKey] as PendingOtp;

            if (otp == null || otp.UserId != userId)
            {
                errorMessage = "Geçerli bir doğrulama kodu bulunamadı. Lütfen yeni kod isteyin.";
                return false;
            }

            if (DateTime.Now > otp.ExpiresAt)
            {
                Session[OtpSessionKey] = null;
                errorMessage = "Doğrulama kodunun süresi doldu. Lütfen yeni kod isteyin.";
                return false;
            }

            if (string.IsNullOrWhiteSpace(code) || otp.Code != code.Trim())
            {
                otp.FailedAttempts++;
                if (otp.FailedAttempts >= OtpMaxFailedAttempts)
                {
                    Session[OtpSessionKey] = null;
                    errorMessage = "Çok fazla hatalı deneme yapıldı. Lütfen yeni kod isteyin.";
                }
                else
                {
                    errorMessage = $"Girdiğiniz 4 haneli kod hatalı! Kalan deneme hakkı: {OtpMaxFailedAttempts - otp.FailedAttempts}";
                }
                return false;
            }

            errorMessage = null;
            return true;
        }

        #region İLK GİRİŞTE ŞİFRE BELİRLEME

        // Yöneticinin açtığı personel hesabı geçici şifreyle gelir (AppUsers.MustChangePassword). JwtAuthorize bu
        // kullanıcıyı şifresini belirleyene kadar buraya yönlendirir; mobil uygulama 403 password_change_required alır.
        [HttpGet]
        [JwtAuthorize]
        [AllowPasswordChange]
        public ActionResult SetPassword()
        {
            var user = GetCurrentUser();
            if (user == null) return RedirectToAction("Login");
            if (!user.MustChangePassword) return Redirect(RoleHome.For(user.Role));
            return View();
        }

        [HttpPost]
        [JwtAuthorize]
        [AllowPasswordChange]
        public JsonResult SetInitialPassword(string currentPassword, string newPassword)
        {
            var user = GetCurrentUser();
            if (user == null)
                return Json(new { success = false, message = "Oturum bulunamadı. Lütfen tekrar giriş yapın." });

            bool needsUpgrade;
            if (string.IsNullOrEmpty(currentPassword) || !PasswordHasher.Verify(currentPassword, user.PasswordHash, out needsUpgrade))
                return Json(new { success = false, message = "Geçici şifre hatalı." });
            if (string.IsNullOrWhiteSpace(newPassword) || newPassword.Length < MinPasswordLength)
                return Json(new { success = false, message = $"Yeni şifre en az {MinPasswordLength} karakter olmalıdır." });
            if (newPassword == currentPassword)
                return Json(new { success = false, message = "Yeni şifre geçici şifreyle aynı olamaz." });

            user.PasswordHash = PasswordHasher.Hash(newPassword);
            user.MustChangePassword = false;
            ActivityLog.Add(db, user.CompanyId, user, ActivityLog.Login, "İlk şifresini belirledi");
            db.SaveChanges();
            UserStatus.Forget(user.UserId);

            return Json(new { success = true, message = "Şifreniz belirlendi.", redirectUrl = RoleHome.For(user.Role) });
        }

        #endregion

        [HttpGet]
        [JwtAuthorize]
        public ActionResult ProfileSettings()
        {
            return View();
        }

        [HttpGet]
        [JwtAuthorize]
        public JsonResult GetUserProfile()
        {
            try
            {
                var user = GetCurrentUser();

                if (user == null)
                {
                    return Json(new { success = false, message = "Kullanıcı oturumu bulunamadı." }, JsonRequestBehavior.AllowGet);
                }

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        userId = user.UserId,
                        fullName = user.FullName,
                        companyName = user.CompanyName,
                        email = user.Email,
                        role = user.Role,
                        avatar = user.AvatarKey,
                        memberSince = user.CreatedDate.ToString("yyyy-MM-dd")
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İşlem yapılamadı: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        [HttpPost]
        [JwtAuthorize]
        public JsonResult SendPasswordResetCode()
        {
            try
            {
                var user = GetCurrentUser();

                if (user == null || string.IsNullOrEmpty(user.Email))
                {
                    return Json(new { success = false, message = "Kullanıcı e-postası bulunamadı." });
                }

                string code = PasswordHasher.GenerateNumericCode(4);

                Session[OtpSessionKey] = new PendingOtp
                {
                    UserId = user.UserId,
                    Code = code,
                    ExpiresAt = DateTime.Now.AddMinutes(OtpValidMinutes)
                };

                bool mailSent = EmailHelper.SendVerificationCode(user.Email, code);

                if (mailSent)
                {
                    return Json(new { success = true, message = $"4 haneli doğrulama kodu {user.Email} adresinize gönderildi." });
                }
                else
                {
                    Session[OtpSessionKey] = null;
                    return Json(new { success = false, message = "E-posta gönderilirken bir hata oluştu. Lütfen SMTP ayarlarını kontrol edin." });
                }
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İşlem yapılamadı: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize]
        public JsonResult VerifyOtpCode(string code)
        {
            var user = GetCurrentUser();
            if (user == null)
            {
                return Json(new { success = false, message = "Kullanıcı bulunamadı." });
            }

            string errorMessage;
            if (!TryCheckOtp(user.UserId, code, out errorMessage))
            {
                return Json(new { success = false, message = errorMessage });
            }

            ((PendingOtp)Session[OtpSessionKey]).IsVerified = true;
            return Json(new { success = true, message = "Kod doğrulandı." });
        }

        [HttpPost]
        [JwtAuthorize]
        public JsonResult ConfirmNewPassword(string newPassword)
        {
            var user = GetCurrentUser();
            if (user == null)
            {
                return Json(new { success = false, message = "Kullanıcı bulunamadı." });
            }

            var otp = Session[OtpSessionKey] as PendingOtp;
            bool isVerified = otp != null && otp.IsVerified && otp.UserId == user.UserId && DateTime.Now <= otp.ExpiresAt;

            if (!isVerified)
            {
                return Json(new { success = false, message = "Güvenlik ihlali: Önce doğrulama kodunu onaylamalısınız." });
            }

            if (string.IsNullOrWhiteSpace(newPassword) || newPassword.Length < MinPasswordLength)
            {
                return Json(new { success = false, message = $"Yeni şifre en az {MinPasswordLength} karakter olmalıdır." });
            }

            user.PasswordHash = PasswordHasher.Hash(newPassword);
            user.MustChangePassword = false;
            ActivityLog.Add(db, user.CompanyId, user, ActivityLog.Login, "Şifresini değiştirdi");
            db.SaveChanges();
            UserStatus.Forget(user.UserId);

            Session[OtpSessionKey] = null;

            return Json(new { success = true, message = "Şifreniz güncellendi." });
        }

        // Mobil uygulamadaki hazır avatarlar: a01 … a30 (resimler uygulamanın içindedir). Boş = baş harfler.
        public const int AvatarCount = 30;

        public static bool IsValidAvatar(string key)
        {
            int n;
            return key != null && key.Length == 3 && key[0] == 'a' && int.TryParse(key.Substring(1), out n)
                && n >= 1 && n <= AvatarCount && key.Substring(1) == n.ToString("00");
        }

        [HttpPost]
        [JwtAuthorize]
        public JsonResult SetAvatar(string avatar)
        {
            try
            {
                avatar = string.IsNullOrWhiteSpace(avatar) ? null : avatar.Trim();
                if (avatar != null && !IsValidAvatar(avatar))
                {
                    return Json(new { success = false, message = "Geçersiz avatar." });
                }

                var user = GetCurrentUser();
                if (user == null)
                {
                    return Json(new { success = false, message = "Kullanıcı bulunamadı." });
                }

                if (user.AvatarKey != avatar)
                {
                    ActivityLog.Add(db, user.CompanyId, user, ActivityLog.Login,
                        avatar == null ? "Avatarını kaldırdı" : "Avatarını değiştirdi", avatar);
                    user.AvatarKey = avatar;
                    db.SaveChanges();
                }

                return Json(new { success = true, avatar = user.AvatarKey });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Avatar kaydedilemedi: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize]
        public JsonResult UpdateUserProfile(string FullName, string Email, string VerificationCode, string NewPassword)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(FullName) || string.IsNullOrWhiteSpace(Email))
                {
                    return Json(new { success = false, message = "Ad Soyad ve E-Posta alanları zorunludur." });
                }

                FullName = FullName.Trim();
                Email = Email.Trim();

                var user = GetCurrentUser();

                if (user == null)
                {
                    return Json(new { success = false, message = "Kullanıcı bulunamadı." });
                }

                bool emailTaken = db.AppUsers.Any(u => u.UserId != user.UserId && (u.Email == Email || u.Username == Email));
                if (emailTaken)
                {
                    return Json(new { success = false, message = "Bu e-posta adresi başka bir kullanıcı tarafından kullanılıyor." });
                }

                if (!string.IsNullOrWhiteSpace(NewPassword))
                {
                    if (string.IsNullOrWhiteSpace(VerificationCode))
                    {
                        return Json(new { success = false, message = "Şifrenizi değiştirmek için lütfen e-postanıza gelen doğrulama kodunu girin." });
                    }

                    if (NewPassword.Length < MinPasswordLength)
                    {
                        return Json(new { success = false, message = $"Yeni şifre en az {MinPasswordLength} karakter olmalıdır." });
                    }

                    string otpError;
                    if (!TryCheckOtp(user.UserId, VerificationCode, out otpError))
                    {
                        return Json(new { success = false, message = otpError });
                    }

                    user.PasswordHash = PasswordHasher.Hash(NewPassword);
                    user.MustChangePassword = false;
                    UserStatus.Forget(user.UserId);
                    Session[OtpSessionKey] = null;
                }

                string changes = ActivityText.Join(
                    ActivityText.Change("Ad", user.FullName, FullName),
                    ActivityText.Change("E-posta", user.Email, Email),
                    string.IsNullOrWhiteSpace(NewPassword) ? null : "Şifre değişti");
                if (changes != null) ActivityLog.Add(db, user.CompanyId, user, ActivityLog.Login, "Profilini güncelledi", changes);

                user.FullName = FullName;
                user.Email = Email;
                user.Username = Email;

                db.SaveChanges();
                Session["FullName"] = user.FullName;

                return Json(new { success = true, message = "Profil bilgileriniz başarıyla güncellendi.", fullName = user.FullName });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata oluştu: " + ErrorLog.Hide(ex) });
            }
        }
        #endregion

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                db.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}
