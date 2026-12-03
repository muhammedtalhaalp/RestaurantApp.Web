using System;
using System.Linq;
using System.Net;
using System.Security.Claims;
using System.Web;
using System.Web.Mvc;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Filters
{
    // Tarayıcı istekleri: token Session'dan okunur; yetkisizse Login veya AccessDenied sayfasına yönlendirilir.
    // API istemcileri (mobil uygulama, hijyen kamerası): Session yoktur, token "Authorization: Bearer" başlığıyla
    // gelir. Bunlara yönlendirme yerine 401 (giriş gerekli) / 403 (yetki yok) + JSON döner. Mobil uygulama ayrıca
    // her istekte "X-Client-App" başlığı gönderir; böylece token'ı olmadığında ve şifre değiştirme (OTP) için
    // oturum çerezini taşıdığında da JSON cevap alır.
    public class JwtAuthorizeAttribute : AuthorizeAttribute
    {
        public const string ClientAppHeader = "X-Client-App";

        public override void OnAuthorization(AuthorizationContext filterContext)
        {
            // [AllowAnonymous] işaretli action veya controller'da yetki kontrolü yapılmaz
            if (filterContext.ActionDescriptor.IsDefined(typeof(AllowAnonymousAttribute), true) ||
                filterContext.ActionDescriptor.ControllerDescriptor.IsDefined(typeof(AllowAnonymousAttribute), true))
            {
                return;
            }

            // Anahtar try dışında okunur: ayar eksikse sessizce Login'e atmak yerine açık hata versin
            JwtHelper.GetSigningKey();

            var request = filterContext.HttpContext.Request;

            // 1. Önce Session'dan, yoksa Authorization başlığından token'ı al
            var token = filterContext.HttpContext.Session["JWToken"] as string;
            bool isApiClient = !string.IsNullOrEmpty(request.Headers[ClientAppHeader]);

            if (string.IsNullOrEmpty(token))
            {
                var authHeader = request.Headers["Authorization"];
                if (!string.IsNullOrEmpty(authHeader) && authHeader.StartsWith("Bearer "))
                {
                    token = authHeader.Substring(7);
                    isApiClient = true;
                }
            }

            if (string.IsNullOrEmpty(token))
            {
                Deny(filterContext, isApiClient, HttpStatusCode.Unauthorized, "Oturum açmanız gerekiyor.");
                return;
            }

            ClaimsPrincipal principal;
            try
            {
                // 2. Token'ın imzasını, süresini ve şirket bilgisini doğrula
                principal = JwtHelper.ValidateToken(token);
            }
            catch (Exception)
            {
                // Token geçersiz veya süresi dolmuş: tarayıcıda Session temizlenir
                filterContext.HttpContext.Session.Clear();
                Deny(filterContext, isApiClient, HttpStatusCode.Unauthorized, "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
                return;
            }

            // Hesap pasife alındıysa, silindiyse ya da rolü/şirketi değiştiyse eski token artık kabul edilmez
            int tokenUserId, tokenCompanyId;
            if (!int.TryParse(principal.FindFirst(ClaimTypes.NameIdentifier)?.Value, out tokenUserId) ||
                !int.TryParse(principal.FindFirst(JwtHelper.CompanyIdClaim)?.Value, out tokenCompanyId) ||
                !UserStatus.IsValid(tokenUserId, principal.FindFirst(ClaimTypes.Role)?.Value, tokenCompanyId))
            {
                filterContext.HttpContext.Session.Clear();
                Deny(filterContext, isApiClient, HttpStatusCode.Unauthorized, "Hesabınız artık etkin değil. Lütfen tekrar giriş yapın.");
                return;
            }

            // Geçici şifreyle ilk giriş: şifre belirlenene kadar yalnızca [AllowPasswordChange] işaretli işlemler açılır
            if (UserStatus.MustChangePassword(tokenUserId) && !IsMarked<AllowPasswordChangeAttribute>(filterContext))
            {
                if (isApiClient)
                {
                    var response = filterContext.HttpContext.Response;
                    response.StatusCode = (int)HttpStatusCode.Forbidden;
                    response.TrySkipIisCustomErrors = true;
                    filterContext.Result = new JsonResult
                    {
                        Data = new { success = false, code = "password_change_required", message = "Devam etmek için önce kendi şifrenizi belirleyin." },
                        JsonRequestBehavior = JsonRequestBehavior.AllowGet
                    };
                }
                else
                {
                    filterContext.Result = new RedirectToRouteResult(
                        new System.Web.Routing.RouteValueDictionary { { "controller", "Auth" }, { "action", "SetPassword" } });
                }
                return;
            }

            // 3. Rol kontrolü (Attribute üzerinde Roles = "Admin, Kasiyer" gibi belirtilmişse)
            if (!string.IsNullOrEmpty(Roles))
            {
                var allowedRoles = Roles.Split(',').Select(r => r.Trim()).ToList();
                var userRole = principal.FindFirst(ClaimTypes.Role)?.Value;

                if (userRole == null || !allowedRoles.Contains(userRole))
                {
                    Deny(filterContext, isApiClient, HttpStatusCode.Forbidden, "Bu işlem için yetkiniz yok.");
                    return;
                }
            }

            // Her şey yolundaysa kullanıcıyı sisteme tanıt
            filterContext.HttpContext.User = principal;

            // 4. Ücretsiz deneme süresi (Helpers/TrialStatus): dolmuşsa yalnızca [AllowExpiredTrial] işaretli
            //    sayfalar açılır (bilgi sayfası). Tarayıcı oraya yönlendirilir, API istemcisi 403 + JSON alır.
            int companyId;
            if (!IsMarked<AllowExpiredTrialAttribute>(filterContext) &&
                int.TryParse(principal.FindFirst(JwtHelper.CompanyIdClaim)?.Value, out companyId) &&
                TrialStatus.IsExpired(companyId, DateTime.Now))
            {
                if (isApiClient)
                {
                    var response = filterContext.HttpContext.Response;
                    response.StatusCode = (int)HttpStatusCode.Forbidden;
                    response.TrySkipIisCustomErrors = true;
                    filterContext.Result = new JsonResult
                    {
                        Data = new { success = false, code = "trial_expired", message = "İşletmenizin ücretsiz deneme süresi doldu. Devam etmek için işletme yöneticinizle iletişime geçin." },
                        JsonRequestBehavior = JsonRequestBehavior.AllowGet
                    };
                }
                else
                {
                    filterContext.Result = new RedirectToRouteResult(
                        new System.Web.Routing.RouteValueDictionary { { "controller", "Subscription" }, { "action", "Expired" } });
                }
            }
        }

        private static bool IsMarked<T>(AuthorizationContext filterContext) where T : Attribute
        {
            return filterContext.ActionDescriptor.IsDefined(typeof(T), true) ||
                   filterContext.ActionDescriptor.ControllerDescriptor.IsDefined(typeof(T), true);
        }

        private static void Deny(AuthorizationContext filterContext, bool isApiClient, HttpStatusCode status, string message)
        {
            if (isApiClient)
            {
                var response = filterContext.HttpContext.Response;
                response.StatusCode = (int)status;
                response.TrySkipIisCustomErrors = true;
                filterContext.Result = new JsonResult
                {
                    Data = new { success = false, code = status == HttpStatusCode.Unauthorized ? "unauthorized" : "forbidden", message = message },
                    JsonRequestBehavior = JsonRequestBehavior.AllowGet
                };
                return;
            }

            string action = status == HttpStatusCode.Forbidden ? "AccessDenied" : "Login";
            string controller = status == HttpStatusCode.Forbidden ? "Error" : "Auth";
            filterContext.Result = new RedirectToRouteResult(
                new System.Web.Routing.RouteValueDictionary { { "controller", controller }, { "action", action } });
        }
    }

    // Geçici şifresini henüz değiştirmemiş kullanıcının da açabileceği işlemler (şifre belirleme, cihaz kaydı)
    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
    public class AllowPasswordChangeAttribute : Attribute
    {
    }

    // Deneme süresi dolmuş işletmenin kullanıcısının da açabileceği sayfalar (deneme bitti bilgi sayfası)
    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
    public class AllowExpiredTrialAttribute : Attribute
    {
    }
}
