using Microsoft.AspNet.SignalR;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;
using RestaurantApp.Web.Hubs;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.Caching;
using System.Web.Mvc;

namespace RestaurantApp.Web.Controllers
{
    [JwtAuthorize(Roles = "Admin, Mutfak Şefi, Mutfak")]
    public class KitchenController : TenantController
    {
        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        public ActionResult Index()
        {
            return View();
        }

        public ActionResult Performance()
        {
            return View();
        }

        public ActionResult Recipes()
        {
            return View();
        }

        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Mutfak Şefi, Mutfak")]
        public JsonResult GetActiveOrders()
        {
            try
            {
                int companyId = CurrentCompanyId;

                var activeOrders = db.AppOrders
                    .Where(o => o.CompanyId == companyId && o.Status != "Tamamlandı" && o.Status != "İptal" &&
                                o.AppOrderDetails.Any(d => !d.IsReturned && d.ReturnReason != "Hazır" && d.ReturnReason != "Servis Edildi"))
                    .ToList()
                    .Select(o =>
                    {
                        var pendingDetails = o.AppOrderDetails
                            .Where(d => !d.IsReturned && d.ReturnReason != "Hazır" && d.ReturnReason != "Servis Edildi")
                            .ToList();

                        var kitchenItems = pendingDetails
                            .Select(d => new
                            {
                                orderDetailId = d.OrderDetailId,
                                productName = d.AppProducts != null ? d.AppProducts.ProductName : "Ürün",
                                quantity = d.Quantity
                            }).ToList();

                        // Bekleme süresi, mutfakta bekleyen en eski ürünün eklendiği andan hesaplanır
                        DateTime waitingSince = pendingDetails.Any() ? pendingDetails.Min(d => d.CreatedDate) : o.CreatedDate;

                        return new
                        {
                            orderId = o.OrderId,
                            orderType = o.OrderType,
                            isPriority = o.IsPriority,
                            tableName = o.OrderType == "Masa" && o.AppTables != null ? o.AppTables.TableNumber : "Paket Servis",
                            deliveryAddress = o.DeliveryAddress,
                            channel = o.OrderChannel,
                            channelLabel = o.OrderType == "PaketServis" ? DeliveryOptions.ChannelLabel(o.OrderChannel) : null,
                            externalOrderNo = o.ExternalOrderNo,
                            waitingSince = waitingSince,
                            orderDate = waitingSince.ToString("HH:mm"),
                            orderFullDate = waitingSince.ToString("yyyy-MM-ddTHH:mm:ss"),
                            orderNote = o.OrderNote,
                            items = kitchenItems
                        };
                    })
                    .Where(o => o.items.Any())
                    .OrderByDescending(o => o.isPriority)
                    .ThenBy(o => o.waitingSince)
                    .Select(o => new
                    {
                        o.orderId,
                        o.orderType,
                        o.isPriority,
                        o.tableName,
                        o.deliveryAddress,
                        o.channel,
                        o.channelLabel,
                        o.externalOrderNo,
                        o.orderDate,
                        o.orderFullDate,
                        o.orderNote,
                        o.items
                    })
                    .ToList();

                return Json(new { success = true, data = activeOrders }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İşlem yapılamadı: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        [HttpPost]
        public JsonResult MarkItemsAsReady(int orderId, List<int> orderDetailIds)
        {
            try
            {
                var order = db.AppOrders.FirstOrDefault(x => x.OrderId == orderId && x.CompanyId == CurrentCompanyId);
                if (order == null)
                    return Json(new { success = false, message = "Sipariş bulunamadı." });

                if (orderDetailIds == null || !orderDetailIds.Any())
                    return Json(new { success = false, message = "Lütfen hazır olan en az bir ürün seçiniz." });

                bool wasReady = DeliveryOptions.IsKitchenReady(order);
                var previousReadyDate = order.ReadyDate;

                var targetDetails = db.AppOrderDetails
                    .Where(d => d.OrderId == orderId && orderDetailIds.Contains(d.OrderDetailId) && !d.IsReturned)
                    .ToList();

                List<string> readyProductNames = new List<string>();
                List<int> processedIds = new List<int>();

                var undoIds = targetDetails.Where(d => d.ReturnReason == null).Select(d => d.OrderDetailId).ToList();
                foreach (var detail in targetDetails)
                {
                    detail.ReturnReason = "Hazır";
                    processedIds.Add(detail.OrderDetailId);
                    string pName = detail.AppProducts != null ? detail.AppProducts.ProductName : "Ürün";
                    readyProductNames.Add($"{detail.Quantity}x {pName}");
                }

                var allActiveDetails = db.AppOrderDetails.Where(d => d.OrderId == orderId && !d.IsReturned).ToList();
                bool isAllOrderReady = allActiveDetails.All(d => d.ReturnReason == "Hazır" || d.ReturnReason == "Servis Edildi");

                if (isAllOrderReady)
                {
                    order.Status = "Hazır";
                    order.ReadyDate = DateTime.Now;   // Mutfak Performansı bu anı ölçer
                }

                if (undoIds.Any())
                    Log(db, ActivityLog.Kitchen, "Hazır dedi", ItemsText(targetDetails.Where(d => undoIds.Contains(d.OrderDetailId))), order);
                db.SaveChanges();

                // Paket sipariş tamamen hazır olduysa atanmış kuryeye bildirim
                if (isAllOrderReady && !wasReady && order.OrderType == "PaketServis")
                    CourierNotifications.Ready(order);

                // Masa siparişi: hazırlanan ürünler garsonların telefonuna bildirilir
                if (processedIds.Any())
                    WaiterNotifications.ItemsReady(db, order, readyProductNames);

                if (processedIds.Any())
                    BroadcastReady(order, readyProductNames);

                return Json(new
                {
                    success = true,
                    message = "Seçilen ürünler garsona iletildi.",
                    orderId = order.OrderId,
                    tableName = order.TableId.HasValue && order.AppTables != null ? order.AppTables.TableNumber : "Paket Servis",
                    orderType = order.OrderType,
                    address = order.DeliveryAddress,
                    readyItemsSummary = string.Join(", ", readyProductNames),
                    readyDetailIds = processedIds,
                    isAllOrderReady = isAllOrderReady,
                    undoToken = RememberReady(order, undoIds, previousReadyDate),
                    undoSeconds = ReadyUndoSeconds
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) });
            }
        }

        private static string ItemsText(IEnumerable<AppOrderDetails> details)
        {
            return string.Join(", ", details.Select(d => $"{d.Quantity}× {d.AppProducts?.ProductName ?? "Ürün"}"));
        }

        // HAZIRI GERİ ALMA: yanlışlıkla "hazır" denen ürünler ReadyUndoSeconds saniye içinde mutfağa geri döner.
        // Bilgi yalnızca bellekte tutulur; süre dolunca (ya da sunucu yeniden başlayınca) geri alma kalmaz.
        private const int ReadyUndoSeconds = 60;

        private class ReadyUndo
        {
            public int CompanyId;
            public int OrderId;
            public List<int> DetailIds;
            public DateTime? PreviousReadyDate;
        }

        private static string UndoKey(string token) => "ReadyUndo_" + token;

        private static string RememberReady(AppOrders order, List<int> detailIds, DateTime? previousReadyDate)
        {
            if (!detailIds.Any()) return null;
            string token = Guid.NewGuid().ToString("N");
            // Ağ gecikmesi için ekrandaki süreden birkaç saniye uzun
            MemoryCache.Default.Set(UndoKey(token),
                new ReadyUndo { CompanyId = order.CompanyId, OrderId = order.OrderId, DetailIds = detailIds, PreviousReadyDate = previousReadyDate },
                DateTimeOffset.Now.AddSeconds(ReadyUndoSeconds + 5));
            return token;
        }

        [HttpPost]
        public JsonResult UndoReady(string token)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var undo = MemoryCache.Default.Get(UndoKey(token)) as ReadyUndo;
                if (undo == null || undo.CompanyId != companyId)
                    return Json(new { success = false, message = "Geri alma süresi doldu." });

                var order = db.AppOrders.FirstOrDefault(o => o.OrderId == undo.OrderId && o.CompanyId == companyId);
                if (order == null || order.Status == "Tamamlandı" || order.Status == "İptal" || order.Status == "Yolda")
                    return Json(new { success = false, message = "Sipariş yola çıkmış ya da kapanmış, geri alınamaz." });

                var details = db.AppOrderDetails.Where(d => d.OrderId == order.OrderId && undo.DetailIds.Contains(d.OrderDetailId)).ToList();
                if (details.Count != undo.DetailIds.Count || details.Any(d => d.IsReturned || d.ReturnReason != "Hazır"))
                    return Json(new { success = false, message = "Ürünler servis edilmiş ya da değişmiş, geri alınamaz." });

                foreach (var detail in details) detail.ReturnReason = null;
                order.Status = "Hazırlanıyor";
                order.ReadyDate = undo.PreviousReadyDate;
                Log(db, ActivityLog.Kitchen, "Hazırı geri aldı", ItemsText(details), order);
                db.SaveChanges();
                MemoryCache.Default.Remove(UndoKey(token));

                // "Hazır" haberi gitmişti: garsonun ya da kuryenin telefonuna düzeltme gider, açık listeler yenilenir
                if (order.OrderType == "PaketServis") CourierNotifications.NotReady(order);
                else WaiterNotifications.NotReady(db, order);
                GlobalHost.ConnectionManager.GetHubContext<OrderHub>().Clients.Group(OrderHub.CompanyGroup(companyId)).onOrderDelivered(order.OrderId);

                return Json(new { success = true, message = "Geri alındı, yeniden hazırlanıyor." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Geri alınamadı: " + ErrorLog.Hide(ex) });
            }
        }

        // Garson / paket ekranlarındaki "hazır" bildirimi. Sunucudan, veritabanındaki bilgilerle gönderilir;
        // eskiden mutfak sayfası hub metodunu kendisi çağırıyordu ve şirketteki herhangi bir kullanıcı
        // garson ekranına istediği metni yollayabiliyordu.
        private void BroadcastReady(AppOrders order, List<string> readyProductNames)
        {
            string tableName = order.TableId.HasValue && order.AppTables != null ? order.AppTables.TableNumber : "Paket Servis";
            GlobalHost.ConnectionManager.GetHubContext<OrderHub>().Clients.Group(OrderHub.CompanyGroup(order.CompanyId))
                .onOrderReady(order.OrderId, tableName, order.OrderType, order.DeliveryAddress, string.Join(", ", readyProductNames));
        }

        [HttpPost]
        public JsonResult MarkOrderAsReady(int orderId)
        {
            try
            {
                var order = db.AppOrders.FirstOrDefault(x => x.OrderId == orderId && x.CompanyId == CurrentCompanyId);
                if (order == null)
                    return Json(new { success = false, message = "Sipariş bulunamadı." });

                bool wasReady = DeliveryOptions.IsKitchenReady(order);
                var previousReadyDate = order.ReadyDate;
                var details = db.AppOrderDetails.Where(d => d.OrderId == orderId && !d.IsReturned && d.ReturnReason != "Servis Edildi").ToList();
                List<string> readyProductNames = new List<string>();
                List<int> detailIds = new List<int>();

                var undoIds = details.Where(d => d.ReturnReason == null).Select(d => d.OrderDetailId).ToList();
                foreach (var detail in details)
                {
                    detail.ReturnReason = "Hazır";
                    detailIds.Add(detail.OrderDetailId);
                    string pName = detail.AppProducts != null ? detail.AppProducts.ProductName : "Ürün";
                    readyProductNames.Add($"{detail.Quantity}x {pName}");
                }

                order.Status = "Hazır";
                order.ReadyDate = DateTime.Now;   // Mutfak Performansı bu anı ölçer
                if (undoIds.Any())
                    Log(db, ActivityLog.Kitchen, "Hazır dedi", ItemsText(details.Where(d => undoIds.Contains(d.OrderDetailId))), order);
                db.SaveChanges();

                if (!wasReady && order.OrderType == "PaketServis")
                    CourierNotifications.Ready(order);

                if (detailIds.Any())
                    WaiterNotifications.ItemsReady(db, order, readyProductNames);

                if (detailIds.Any())
                    BroadcastReady(order, readyProductNames);

                return Json(new
                {
                    success = true,
                    message = "Tüm sipariş hazırlandı.",
                    orderId = order.OrderId,
                    tableName = order.TableId.HasValue && order.AppTables != null ? order.AppTables.TableNumber : "Paket Servis",
                    orderType = order.OrderType,
                    address = order.DeliveryAddress,
                    readyItemsSummary = string.Join(", ", readyProductNames),
                    readyDetailIds = detailIds,
                    isAllOrderReady = true,
                    undoToken = RememberReady(order, undoIds, previousReadyDate),
                    undoSeconds = ReadyUndoSeconds
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Mutfak Şefi, Mutfak")]
        public JsonResult GetKitchenPerformanceData(string filter = "today")
        {
            try
            {
                int companyId = CurrentCompanyId;
                DateTime startDate = DateTime.Today;
                DateTime endDate = DateTime.Now;

                // Son 7 / son 30 gün, bugün dahil (Ciro ve Grafikler ile aynı)
                if (filter == "week") startDate = DateTime.Today.AddDays(-6);
                else if (filter == "month") startDate = DateTime.Today.AddDays(-29);

                // Hazırlık süresi = sipariş açılışı -> mutfakta tamamen hazır (ReadyDate). Garsonun servisi ve kuryenin yolu dahil değil.
                // ReadyDate'ten önceki eski siparişlerde masa siparişi servis anıyla (DeliveredDate) ölçülür; paket siparişte
                // DeliveredDate teslimat anı olduğu için mutfak süresi bilinemez ve sayılmaz.
                var completedOrders = db.AppOrders
                    .Where(o => o.CompanyId == companyId && o.CreatedDate >= startDate && o.CreatedDate <= endDate && o.Status != "İptal" &&
                                (o.ReadyDate.HasValue || (o.OrderType != "PaketServis" && o.DeliveredDate.HasValue &&
                                    (o.Status == "Hazır" || o.Status == "Servis Edildi" || o.Status == "Tamamlandı"))))
                    .ToList();

                int totalOrders = completedOrders.Count;
                int totalPortions = 0;
                double totalDurationMinutes = 0;
                int delayedOrdersCount = 0;

                var hourlyDurations = new Dictionary<int, List<double>>();
                for (int i = 8; i <= 23; i++) hourlyDurations[i] = new List<double>();

                foreach (var o in completedOrders)
                {
                    var duration = ((o.ReadyDate ?? o.DeliveredDate).Value - o.CreatedDate).TotalMinutes;
                    if (duration < 0) duration = 1;
                    if (duration > 120) duration = 120;

                    totalDurationMinutes += duration;
                    if (duration > 15) delayedOrdersCount++;

                    int hour = o.CreatedDate.Hour;
                    if (hourlyDurations.ContainsKey(hour)) hourlyDurations[hour].Add(duration);

                    // İçecek gibi adetle satılan ürünler mutfaktan porsiyon olarak çıkmaz
                    totalPortions += o.AppOrderDetails.Where(d => !d.IsReturned && !d.AppProducts.AppCategories.SoldByPiece).Sum(d => d.Quantity);
                }

                double avgPrepTime = totalOrders > 0 ? Math.Round(totalDurationMinutes / totalOrders, 1) : 0;
                double onTimeRate = totalOrders > 0 ? Math.Round(((double)(totalOrders - delayedOrdersCount) / totalOrders) * 100, 1) : 100;

                var chartLabels = new List<string>();
                var chartAvgTimes = new List<double>();
                foreach (var kvp in hourlyDurations)
                {
                    chartLabels.Add($"{kvp.Key:D2}:00");
                    double hourAvg = kvp.Value.Any() ? Math.Round(kvp.Value.Average(), 1) : 0;
                    chartAvgTimes.Add(hourAvg);
                }

                var topProducts = db.AppOrderDetails
                    .Where(d => d.AppOrders.CompanyId == companyId && d.AppOrders.CreatedDate >= startDate && d.AppOrders.Status != "İptal" && !d.IsReturned
                             && !d.AppProducts.AppCategories.SoldByPiece)
                    .GroupBy(d => d.AppProducts.ProductName)
                    .Select(g => new
                    {
                        productName = g.Key ?? "Ürün",
                        totalCount = g.Sum(x => x.Quantity),
                        totalAmount = g.Sum(x => x.Quantity * x.UnitPrice)
                    })
                    .OrderByDescending(x => x.totalCount)
                    .Take(8)
                    .ToList();

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        totalOrders = totalOrders,
                        totalPortions = totalPortions,
                        avgPrepTimeMinutes = avgPrepTime,
                        delayedOrdersCount = delayedOrdersCount,
                        onTimeSuccessRate = onTimeRate,
                        chartLabels = chartLabels,
                        chartAvgTimes = chartAvgTimes,
                        topProducts = topProducts
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        // ==========================================
        // DİJİTAL ŞEF REÇETELERİ API
        // ==========================================
        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Mutfak Şefi, Mutfak")]
        public JsonResult GetRecipesData(int? categoryId)
        {
            try
            {
                int companyId = CurrentCompanyId;

                var query = db.AppProducts.Where(p => p.CompanyId == companyId && p.IsActive);

                if (categoryId.HasValue && categoryId.Value > 0)
                {
                    query = query.Where(p => p.CategoryId == categoryId.Value);
                }

                var recipes = query
                    .OrderBy(p => p.AppCategories.SortOrder).ThenBy(p => p.ProductName)
                    .Select(p => new
                {
                    productId = p.ProductId,
                    productName = p.ProductName,
                    categoryName = p.AppCategories != null ? p.AppCategories.CategoryName : "Genel",
                    categoryId = p.CategoryId,
                    price = p.Price,
                    imageUrl = p.ImageUrl,
                    description = p.Description,
                    isAvailable = p.IsAvailable
                }).ToList();

                var categories = db.AppCategories
                    .Where(c => c.CompanyId == companyId && c.IsActive)
                    .OrderBy(c => c.SortOrder).ThenBy(c => c.CategoryId)
                    .Select(c => new
                    {
                        categoryId = c.CategoryId,
                        categoryName = c.CategoryName
                    }).ToList();

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        recipes = recipes,
                        categories = categories
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Reçeteler yüklenirken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        // ŞEFİN REÇETEYİ KAYDETMESİ VEYA GÜNCELLEMESİ
        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Mutfak Şefi, Mutfak")]
        public JsonResult SaveRecipe(RecipeSaveModel model)
        {
            try
            {
                if (model == null || model.ProductId <= 0)
                    return Json(new { success = false, message = "Geçersiz ürün bilgisi." });

                var product = db.AppProducts.FirstOrDefault(p => p.ProductId == model.ProductId && p.CompanyId == CurrentCompanyId);
                if (product == null)
                    return Json(new { success = false, message = "Ürün bulunamadı." });

                // Varsa mevcut sade menü açıklamasını koru
                string currentCleanDesc = ProductDescription.Text(product.Description);

                string serializedRecipe = Newtonsoft.Json.JsonConvert.SerializeObject(new
                {
                    hasRecipe = true,
                    productDesc = currentCleanDesc,
                    cookTime = model.CookTime,
                    station = model.Station,
                    ingredients = model.Ingredients,
                    instructions = model.Instructions,
                    chefTip = model.ChefTip
                });

                Log(db, ActivityLog.Kitchen, ProductDescription.HasRecipe(product.Description) ? "Reçeteyi değiştirdi" : "Reçete ekledi", product.ProductName);
                product.Description = serializedRecipe;
                db.SaveChanges();

                return Json(new { success = true, message = "Reçete başarıyla kaydedildi!" });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Reçete kaydedilirken hata: " + ErrorLog.Hide(ex) });
            }
        }

        // REÇETEYİ SİLME: yalnız reçete kalkar, ürünün menü açıklaması korunur. Maliyet kartları etkilenmez
        // (kart reçeteden bir kez kopyalanır). Mutfak personeli değil, yalnız Admin ve Mutfak Şefi silebilir.
        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Mutfak Şefi")]
        public JsonResult DeleteRecipe(int productId)
        {
            try
            {
                var product = db.AppProducts.FirstOrDefault(p => p.ProductId == productId && p.CompanyId == CurrentCompanyId);
                if (product == null)
                    return Json(new { success = false, message = "Ürün bulunamadı." });
                if (!ProductDescription.HasRecipe(product.Description))
                    return Json(new { success = false, message = "Bu ürünün kayıtlı reçetesi yok." });

                product.Description = ProductDescription.WithoutRecipe(product.Description);
                Log(db, ActivityLog.Kitchen, "Reçeteyi sildi", product.ProductName, alert: true);
                db.SaveChanges();
                return Json(new { success = true, message = "Reçete silindi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Reçete silinirken hata: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Mutfak Şefi, Mutfak")]
        public JsonResult GetKitchenProductsStock()
        {
            try
            {
                int companyId = CurrentCompanyId;

                var products = db.AppProducts
                    .Where(p => p.CompanyId == companyId && p.IsActive)
                    .OrderBy(p => p.AppCategories.SortOrder)
                    .ThenBy(p => p.ProductName)
                    .Select(p => new
                    {
                        productId = p.ProductId,
                        productName = p.ProductName,
                        categoryName = p.AppCategories != null ? p.AppCategories.CategoryName : "Genel",
                        isAvailable = p.IsAvailable,
                        imageUrl = p.ImageUrl
                    }).ToList();

                return Json(new { success = true, data = products }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Stok listesi yüklenemedi: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Mutfak Şefi, Mutfak")]
        public JsonResult ToggleProductStockAvailability(int productId)
        {
            try
            {
                var product = db.AppProducts.FirstOrDefault(p => p.ProductId == productId && p.CompanyId == CurrentCompanyId);
                if (product == null)
                    return Json(new { success = false, message = "Ürün bulunamadı." });

                product.IsAvailable = !product.IsAvailable;
                StockLog.RecordIfChanged(db, product, !product.IsAvailable);
                Log(db, ActivityLog.Menu, product.IsAvailable ? "Satışa açtı" : "Tükendi işaretledi", product.ProductName);
                db.SaveChanges();

                // POS ve QR menü ürünleri önbellekten okur; değişiklik hemen görünsün
                CacheHelper.Remove($"Company_Products_{CurrentCompanyId}");

                string statusText = product.IsAvailable ? "Satışa Açıldı (Mevcut)" : "Tükendi (Satışa Kapatıldı)";

                return Json(new
                {
                    success = true,
                    message = $"{product.ProductName} durumu güncellendi: {statusText}",
                    productId = product.ProductId,
                    isAvailable = product.IsAvailable
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Durum güncellenirken hata: " + ErrorLog.Hide(ex) });
            }
        }

       

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }

    public class RecipeSaveModel
    {
        public int ProductId { get; set; }
        public string CookTime { get; set; }
        public string Station { get; set; }
        public string Ingredients { get; set; }
        public string Instructions { get; set; }
        public string ChefTip { get; set; }
    }
}