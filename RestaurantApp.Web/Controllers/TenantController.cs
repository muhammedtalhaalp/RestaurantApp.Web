using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // Giriş yapmış kullanıcının şirketine (restoranına) ait verilerle çalışan controller'ların temeli.
    // Tüm sorgular CurrentCompanyId ile sınırlanmalı; şirket asla istemciden gelen parametreden alınmaz.
    public abstract class TenantController : Controller
    {
        // JwtAuthorize'ın doğruladığı token'daki şirket. JwtAuthorize olmayan action'larda kullanılamaz.
        protected int CurrentCompanyId
        {
            get
            {
                var principal = User as ClaimsPrincipal;
                int companyId;
                if (principal == null || !int.TryParse(principal.FindFirst(JwtHelper.CompanyIdClaim)?.Value, out companyId))
                {
                    throw new InvalidOperationException("Oturumda şirket bilgisi bulunamadı. Bu action JwtAuthorize ile korunmalı.");
                }
                return companyId;
            }
        }

        // Token'daki kullanıcı kimliği (Session'a bağlı değildir; Bearer token ile gelen isteklerde de çalışır)
        protected int CurrentUserId
        {
            get
            {
                var principal = User as ClaimsPrincipal;
                int userId;
                if (principal == null || !int.TryParse(principal.FindFirst(ClaimTypes.NameIdentifier)?.Value, out userId))
                {
                    throw new InvalidOperationException("Oturumda kullanıcı bilgisi bulunamadı. Bu action JwtAuthorize ile korunmalı.");
                }
                return userId;
            }
        }

        // Paket siparişin adımı (kasa panosu ve kurye ekranı ortak): due, adımdan önce ödenmemiş olan tutar
        protected void LogDeliveryStep(RestaurantAppDBEntities db, AppOrders order, decimal due)
        {
            if (order.Status == "Yolda")
                Log(db, ActivityLog.Order, "Yola çıkardı", null, order);
            else if (due > 0)
                Log(db, ActivityLog.Payment, "Teslim etti, ödeme aldı", $"{order.PaymentType} {due:N2} ₺", order, amount: due);
            else
                Log(db, ActivityLog.Order, "Teslim etti", "Önceden ödenmiş", order);
        }

        // Mutfakta bekleyen, fişi basılmış ürünler için mutfak yazıcısına iptal fişi (Helpers/ReceiptService). SaveChanges'tan önce çağrılır.
        protected void KitchenCancel(RestaurantAppDBEntities db, AppOrders order, IEnumerable<Tuple<AppOrderDetails, int>> items, string reason, bool wholeOrder)
        {
            new ReceiptService(db, CurrentCompanyId).EnqueueKitchenCancel(order, items, db.AppUsers.Find(CurrentUserId)?.FullName, reason?.Trim(), wholeOrder);
        }

        // İşlem geçmişine kayıt (Helpers/ActivityLog). İşlemin SaveChanges'ından önce çağrılır.
        protected void Log(RestaurantAppDBEntities db, string category, string action, string detail = null,
            AppOrders order = null, string place = null, decimal? amount = null, bool alert = false)
        {
            ActivityLog.Add(db, CurrentCompanyId, db.AppUsers.Find(CurrentUserId), category, action, detail,
                order?.OrderId, place ?? (order != null ? ActivityLog.PlaceOf(db, order) : null), amount, alert);
        }
    }
}
