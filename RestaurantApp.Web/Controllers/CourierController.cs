using Microsoft.AspNet.SignalR;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;
using RestaurantApp.Web.Hubs;
using System;
using System.Globalization;
using System.Linq;
using System.Web.Mvc;

namespace RestaurantApp.Web.Controllers
{
    // Kuryenin telefonundan kullandığı ekran. Kurye yalnızca kendisine atanmış paket siparişlerini görür ve
    // yalnızca onlar üzerinde "Yola Çıktım" / "Teslim Ettim" işlemlerini yapabilir (kurallar: DeliveryWorkflow).
    [JwtAuthorize(Roles = "Kurye")]
    public class CourierController : TenantController
    {
        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        public ActionResult Index()
        {
            return View();
        }

        private IQueryable<AppOrders> MyOrders()
        {
            int companyId = CurrentCompanyId;
            int courierId = CurrentUserId;
            return db.AppOrders.Where(o => o.CompanyId == companyId && o.OrderType == "PaketServis" && o.CourierId == courierId);
        }

        [HttpGet]
        public JsonResult GetMyOrders()
        {
            try
            {
                DateTime now = DateTime.Now;
                DateTime today = DateTime.Today;

                var active = MyOrders()
                    .Where(o => o.Status != "Tamamlandı" && o.Status != "İptal")
                    .OrderByDescending(o => o.Status == DeliveryOptions.StatusOutForDelivery)
                    .ThenByDescending(o => o.IsPriority)
                    .ThenBy(o => o.CourierAssignedDate)
                    .ToList()
                    .Select(o =>
                    {
                        var items = o.AppOrderDetails.Where(d => !d.IsReturned).ToList();
                        return new
                        {
                            orderId = o.OrderId,
                            stage = o.Status == DeliveryOptions.StatusOutForDelivery ? "onTheWay"
                                  : (DeliveryOptions.IsKitchenReady(o) ? "ready" : "kitchen"),
                            channel = o.OrderChannel,
                            externalOrderNo = o.ExternalOrderNo,
                            customerName = o.CustomerName,
                            customerPhone = o.CustomerPhone,
                            address = o.DeliveryAddress,
                            latitude = o.Latitude,
                            longitude = o.Longitude,
                            note = o.OrderNote,
                            isPriority = o.IsPriority,
                            paymentPlan = o.DeliveryPaymentPlan,
                            paymentPlanLabel = DeliveryOptions.PlanLabel(o.DeliveryPaymentPlan, o.OrderChannel),
                            changeFor = o.ChangeFor,
                            orderValue = OrderAmounts.Value(o),
                            dueAmount = o.TotalAmount,
                            minutesSinceCreated = (int)Math.Max(0, (now - o.CreatedDate).TotalMinutes),
                            minutesOnTheWay = o.OutForDeliveryDate.HasValue ? (int)Math.Max(0, (now - o.OutForDeliveryDate.Value).TotalMinutes) : (int?)null,
                            itemCount = items.Sum(d => d.Quantity),
                            items = items.Select(d => new
                            {
                                name = d.AppProducts != null ? d.AppProducts.ProductName : "Ürün",
                                quantity = d.Quantity
                            }).ToList()
                        };
                    })
                    .ToList();

                var deliveredToday = MyOrders().Where(o => o.Status == "Tamamlandı" && o.CompletedDate >= today).ToList();
                var unsettled = MyOrders().Where(o => o.Status == "Tamamlandı" && o.CourierSettledDate == null).ToList();

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        active = active,
                        summary = new
                        {
                            deliveredTodayCount = deliveredToday.Count,
                            cashOnHand = unsettled.Sum(o => o.CashAmount ?? 0),
                            cardToday = deliveredToday.Sum(o => o.CreditCardAmount ?? 0)
                        },
                        recent = deliveredToday
                            .OrderByDescending(o => o.CompletedDate)
                            .Take(15)
                            .Select(o => new
                            {
                                orderId = o.OrderId,
                                channel = o.OrderChannel,
                                customerName = o.CustomerName,
                                paymentType = o.PaymentType,
                                orderValue = OrderAmounts.Value(o),
                                completedTime = o.CompletedDate.HasValue ? o.CompletedDate.Value.ToString("HH:mm") : ""
                            })
                            .ToList()
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Teslimatlar yüklenirken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        // Teslimat geçmişi (mobil, DLV-05): seçilen takvim gününde kuryenin tamamladığı teslimatlar ve tutarları.
        // Gün, teslim saatine (CompletedDate) göredir. Kasaya teslim (SettleCourier) kasiyerdedir; burada yalnız okunur.
        [HttpGet]
        public JsonResult GetMyHistory(string date)
        {
            try
            {
                DateTime today = DateTime.Today;
                DateTime day = today;
                if (!string.IsNullOrEmpty(date) &&
                    !DateTime.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out day))
                    return Json(new { success = false, message = "Tarih okunamadı." }, JsonRequestBehavior.AllowGet);
                if (day > today)
                    return Json(new { success = false, message = "İleri bir tarih seçilemez." }, JsonRequestBehavior.AllowGet);

                DateTime next = day.AddDays(1);
                var orders = MyOrders()
                    .Where(o => o.Status == "Tamamlandı" && o.CompletedDate >= day && o.CompletedDate < next)
                    .OrderByDescending(o => o.CompletedDate)
                    .ToList();
                decimal cashOnHand = MyOrders()
                    .Where(o => o.Status == "Tamamlandı" && o.CourierSettledDate == null)
                    .Sum(o => o.CashAmount) ?? 0;

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        date = day.ToString("yyyy-MM-dd"),
                        today = today.ToString("yyyy-MM-dd"),
                        summary = new
                        {
                            count = orders.Count,
                            cash = orders.Sum(o => o.CashAmount ?? 0),
                            card = orders.Sum(o => o.CreditCardAmount ?? 0),
                            online = orders.Sum(o => o.OnlineAmount ?? 0),
                            total = orders.Sum(o => OrderAmounts.Value(o)),
                            // O günün nakdinden kasaya henüz teslim edilmeyen
                            unsettledCash = orders.Where(o => o.CourierSettledDate == null).Sum(o => o.CashAmount ?? 0),
                            // Bütün günlerden kuryenin elinde kalan (Teslimatlarım'daki "Elimdeki Nakit")
                            cashOnHand = cashOnHand
                        },
                        orders = orders.Select(o => new
                        {
                            orderId = o.OrderId,
                            channel = o.OrderChannel,
                            externalOrderNo = o.ExternalOrderNo,
                            customerName = o.CustomerName,
                            address = o.DeliveryAddress,
                            completedTime = o.CompletedDate.Value.ToString("HH:mm"),
                            paymentLabel = (o.OnlineAmount ?? 0) > 0 ? "Online"
                                         : (o.CashAmount ?? 0) > 0 ? "Nakit"
                                         : (o.CreditCardAmount ?? 0) > 0 ? "Kart" : (o.PaymentType ?? ""),
                            orderValue = OrderAmounts.Value(o),
                            cash = o.CashAmount ?? 0,
                            settled = o.CourierSettledDate != null,
                            settledTime = o.CourierSettledDate.HasValue ? o.CourierSettledDate.Value.ToString("dd.MM.yyyy HH:mm") : null
                        }).ToList()
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Teslimat geçmişi yüklenemedi: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        [HttpPost]
        public JsonResult MarkOutForDelivery(int orderId)
        {
            return RunWorkflow(orderId, order => DeliveryWorkflow.MarkOutForDelivery(order, DateTime.Now), "Yola çıktınız. İyi yolculuklar!");
        }

        [HttpPost]
        public JsonResult CompleteDelivery(int orderId, string paymentMethod)
        {
            return RunWorkflow(orderId, order => DeliveryWorkflow.CompleteDelivery(order, paymentMethod, DateTime.Now), "Teslimat tamamlandı.");
        }

        private JsonResult RunWorkflow(int orderId, Func<AppOrders, string> step, string successMessage)
        {
            try
            {
                var order = MyOrders().FirstOrDefault(o => o.OrderId == orderId);
                if (order == null)
                    return Json(new { success = false, message = "Bu sipariş size atanmamış." });

                decimal due = order.TotalAmount;
                string error = step(order);
                if (error != null)
                    return Json(new { success = false, message = error });

                LogDeliveryStep(db, order, due);
                db.SaveChanges();

                try
                {
                    var group = GlobalHost.ConnectionManager.GetHubContext<OrderHub>().Clients.Group(OrderHub.CompanyGroup(CurrentCompanyId));
                    group.onDeliveryUpdated();
                    group.onOrderDelivered(0);
                }
                catch (Exception signalrEx)
                {
                    System.Diagnostics.Debug.WriteLine("SignalR bildirim hatası: " + signalrEx.Message);
                }

                return Json(new { success = true, message = successMessage });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) });
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }
}
