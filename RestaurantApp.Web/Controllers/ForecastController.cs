using System;
using System.Collections.Generic;
using System.Data.Entity;
using System.Linq;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // SATIŞ TAHMİNİ (M4) — Views/Forecast/Index.cshtml + forecast.js
    // Hesap sunucuda değil, tools/sales-forecast aracında yapılır (yöntem karşılaştırması ve kronolojik test orada).
    // Sunucu: araca satış geçmişini verir (GetSalesHistory), aracın sonucunu şirket kontrolüyle saklar
    // (ReportForecasts) ve sayfaya son çalışmayı gösterir (GetLatest). Tahmin yalnız öneridir; hiçbir kaydı değiştirmez.
    [JwtAuthorize(Roles = "Admin")]
    public class ForecastController : TenantController
    {
        // tools/sales-forecast/sales_forecast.py içindeki METHODS ile aynı tutulmalı
        public static readonly string[] Methods = { "gecen_hafta", "hareketli_ort", "gbdt" };
        private static readonly HashSet<string> DataLevels = new HashSet<string> { "yok", "basit", "tam" };
        private const int KeepRunsDays = 90;

        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        public ActionResult Index()
        {
            return View();
        }

        public class ForecastItemModel
        {
            public int ProductId { get; set; }
            public string Method { get; set; }
            public decimal Predicted { get; set; }
        }

        public class ForecastRunModel
        {
            public DateTime ForecastDate { get; set; }
            public int HistoryDays { get; set; }
            public string DataLevel { get; set; }
            public string RecommendedMethod { get; set; }
            public string ReportJson { get; set; }
            public List<ForecastItemModel> Items { get; set; }
        }

        // Tahmin aracı için: ürün bazında günlük satılan porsiyon / adet (iptal ve iade hariç), ürünler ve stok kayıtları.
        // Gün, ürünün siparişe eklendiği andır (AppOrderDetails.CreatedDate).
        [HttpGet]
        public JsonResult GetSalesHistory(int days = 730)
        {
            try
            {
                int companyId = CurrentCompanyId;
                days = Math.Max(7, Math.Min(days, 1100));
                DateTime since = DateTime.Today.AddDays(-days);

                var sales = db.AppOrderDetails
                    .Where(d => d.AppOrders.CompanyId == companyId && d.AppOrders.Status != "İptal"
                             && !d.IsReturned && d.CreatedDate >= since)
                    .GroupBy(d => new { Day = DbFunctions.TruncateTime(d.CreatedDate), d.ProductId })
                    .Select(g => new { g.Key.Day, g.Key.ProductId, Quantity = g.Sum(x => x.Quantity) })
                    .ToList()
                    .OrderBy(x => x.Day).ThenBy(x => x.ProductId)
                    .Select(x => new { date = x.Day.Value.ToString("yyyy-MM-dd"), productId = x.ProductId, quantity = x.Quantity });

                var products = db.AppProducts
                    .Where(p => p.CompanyId == companyId)
                    .Select(p => new { productId = p.ProductId, name = p.ProductName, isActive = p.IsActive, isAvailable = p.IsAvailable, category = p.AppCategories.CategoryName,
                                     // İçecek gibi adetle satılan: tahmin aracı porsiyon toplamına katmaz, ayrıca adet olarak ölçer
                                     byPiece = p.AppCategories.SoldByPiece })
                    .ToList();

                var stockEvents = db.ProductStockEvents
                    .Where(e => e.CompanyId == companyId && e.CreatedDate >= since)
                    .OrderBy(e => e.CreatedDate)
                    .ToList()
                    .Select(e => new { productId = e.ProductId, isAvailable = e.IsAvailable, time = e.CreatedDate.ToString("yyyy-MM-ddTHH:mm:ss") });

                DateTime? stockLogSince = db.ProductStockEvents
                    .Where(e => e.CompanyId == companyId)
                    .Min(e => (DateTime?)e.CreatedDate);

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        now = DateTime.Now.ToString("yyyy-MM-ddTHH:mm:ss"),
                        products,
                        sales,
                        stockEvents,
                        stockLogSince = stockLogSince.HasValue ? stockLogSince.Value.ToString("yyyy-MM-dd") : null
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Satış geçmişi alınırken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        // Tahmin aracının sonucu (JSON gövde). Ürünler bu şirkete ait olmalı; yöntem ve veri düzeyi bilinen değerlerden olmalı.
        // Gövde Newtonsoft ile okunur: MVC'nin JSON bağlayıcısı 1000 alan sınırına takılır (ürün × yöntem kadar satır gelir).
        [HttpPost]
        public JsonResult ReportForecasts()
        {
            try
            {
                int companyId = CurrentCompanyId;
                ForecastRunModel model;
                try
                {
                    Request.InputStream.Position = 0;
                    using (var reader = new System.IO.StreamReader(Request.InputStream, System.Text.Encoding.UTF8))
                    {
                        model = Newtonsoft.Json.JsonConvert.DeserializeObject<ForecastRunModel>(reader.ReadToEnd(),
                            new Newtonsoft.Json.JsonSerializerSettings { Culture = System.Globalization.CultureInfo.InvariantCulture, MaxDepth = 8 });
                    }
                }
                catch (Newtonsoft.Json.JsonException)
                {
                    return Fail("Geçersiz JSON.");
                }
                if (model == null) return Fail("Geçersiz istek.");
                if (!DataLevels.Contains(model.DataLevel ?? "")) return Fail("Geçersiz veri düzeyi.");
                if (model.RecommendedMethod != null && !Methods.Contains(model.RecommendedMethod)) return Fail("Geçersiz yöntem.");
                if (model.HistoryDays < 0 || model.ForecastDate < DateTime.Today.AddDays(-1) || model.ForecastDate > DateTime.Today.AddDays(7))
                    return Fail("Geçersiz tahmin tarihi.");
                if (model.ReportJson != null && model.ReportJson.Length > 2000000) return Fail("Rapor çok büyük.");

                var items = (model.Items ?? new List<ForecastItemModel>()).Where(i => i != null).ToList();
                if (items.Any(i => !Methods.Contains(i.Method) || i.Predicted < 0 || i.Predicted > 100000))
                    return Fail("Geçersiz tahmin satırı.");

                var productIds = items.Select(i => i.ProductId).Distinct().ToList();
                int own = db.AppProducts.Count(p => productIds.Contains(p.ProductId) && p.CompanyId == companyId);
                if (own != productIds.Count) return Fail("Geçersiz ürün.");

                var run = new ForecastRuns
                {
                    CompanyId = companyId,
                    CreatedDate = DateTime.Now,
                    ForecastDate = model.ForecastDate.Date,
                    HistoryDays = model.HistoryDays,
                    DataLevel = model.DataLevel,
                    RecommendedMethod = model.RecommendedMethod,
                    ReportJson = model.ReportJson
                };
                db.ForecastRuns.Add(run);
                db.SaveChanges();

                foreach (var g in items.GroupBy(i => new { i.ProductId, i.Method }))
                {
                    db.SalesForecasts.Add(new SalesForecasts
                    {
                        RunId = run.Id,
                        ProductId = g.Key.ProductId,
                        Method = g.Key.Method,
                        Predicted = Math.Round(g.Last().Predicted, 2)
                    });
                }

                // Eski çalışmalar silinir (tahmin satırları cascade ile gider)
                DateTime cutoff = DateTime.Now.AddDays(-KeepRunsDays);
                db.ForecastRuns.RemoveRange(db.ForecastRuns.Where(r => r.CompanyId == companyId && r.CreatedDate < cutoff));
                db.SaveChanges();

                return Json(new { success = true, runId = run.Id, count = items.Count });
            }
            catch (Exception ex)
            {
                return Fail("Tahminler kaydedilirken hata: " + ErrorLog.Hide(ex));
            }
        }

        // Sayfa için son çalışma: rapor, ürün bazında tahminler, geçen haftanın aynı günü gerçekleşen satış
        // ve maliyet kartı olan ürünler için önerilen tahmine göre malzeme ihtiyacı.
        [HttpGet]
        public JsonResult GetLatest()
        {
            try
            {
                int companyId = CurrentCompanyId;
                var run = db.ForecastRuns.Where(r => r.CompanyId == companyId).OrderByDescending(r => r.CreatedDate).FirstOrDefault();
                if (run == null)
                    return Json(new { success = true, data = (object)null }, JsonRequestBehavior.AllowGet);

                var rows = db.SalesForecasts.Where(f => f.RunId == run.Id).ToList();
                var productIds = rows.Select(r => r.ProductId).Distinct().ToList();
                var products = db.AppProducts
                    .Where(p => p.CompanyId == companyId && productIds.Contains(p.ProductId))
                    .Select(p => new { p.ProductId, p.ProductName, p.Price, p.IsActive, p.IsAvailable, Category = p.AppCategories.CategoryName, ByPiece = p.AppCategories.SoldByPiece })
                    .ToList()
                    .ToDictionary(p => p.ProductId);

                // Geçen haftanın aynı günü gerçekleşen satış (karşılaştırma için)
                DateTime lastWeek = run.ForecastDate.AddDays(-7), lastWeekEnd = lastWeek.AddDays(1);
                var lastWeekSales = db.AppOrderDetails
                    .Where(d => d.AppOrders.CompanyId == companyId && d.AppOrders.Status != "İptal" && !d.IsReturned
                             && d.CreatedDate >= lastWeek && d.CreatedDate < lastWeekEnd)
                    .GroupBy(d => d.ProductId)
                    .Select(g => new { ProductId = g.Key, Quantity = g.Sum(x => x.Quantity) })
                    .ToList()
                    .ToDictionary(x => x.ProductId, x => x.Quantity);

                string recommended = run.RecommendedMethod ?? "gecen_hafta";
                var forecasts = rows
                    .Where(r => products.ContainsKey(r.ProductId))
                    .GroupBy(r => r.ProductId)
                    .Select(g =>
                    {
                        var p = products[g.Key];
                        var byMethod = g.ToDictionary(x => x.Method, x => (decimal?)x.Predicted);
                        decimal? rec;
                        byMethod.TryGetValue(recommended, out rec);
                        int lw;
                        return new
                        {
                            productId = p.ProductId,
                            name = p.ProductName,
                            category = p.Category,
                            byPiece = p.ByPiece,   // içecek gibi: "adet" gösterilir, porsiyon toplamına girmez
                            price = p.Price,
                            isActive = p.IsActive,
                            isAvailable = p.IsAvailable,
                            methods = byMethod,
                            recommended = rec,
                            quantity = ForecastSummary.Quantity(run.RecommendedMethod, byMethod, Methods),   // ekranda gösterilen tam sayı
                            lastWeekActual = lastWeekSales.TryGetValue(p.ProductId, out lw) ? lw : 0
                        };
                    })
                    .OrderByDescending(x => x.quantity ?? 0)
                    .ThenBy(x => x.name)
                    .ToList();

                var summary = ForecastSummary.Total(forecasts.Select(f => new ForecastSummary.Line
                {
                    Quantity = f.quantity,
                    LastWeek = f.lastWeekActual,
                    Price = f.price,
                    ByPiece = f.byPiece
                }));

                // Malzeme ihtiyacı: önerilen tahmin × maliyet kartındaki miktar ÷ kartın porsiyon sayısı
                var recipes = db.CostRecipes.Where(r => r.CompanyId == companyId && r.ProductId.HasValue && productIds.Contains(r.ProductId.Value)).ToList();
                var recipeIds = recipes.Select(r => r.Id).ToList();
                var recipeItems = db.CostRecipeItems.Where(i => recipeIds.Contains(i.RecipeId)).ToList();
                var ingredientIds = recipeItems.Select(i => i.IngredientId).Distinct().ToList();
                var ingredients = db.CostIngredients.Where(i => i.CompanyId == companyId && ingredientIds.Contains(i.Id)).ToList().ToDictionary(i => i.Id);
                var recByProduct = forecasts.ToDictionary(f => f.productId, f => f.recommended ?? 0);

                var needs = new Dictionary<int, decimal>();
                var needProducts = new Dictionary<int, HashSet<string>>();
                foreach (var r in recipes)
                {
                    decimal portions = recByProduct[r.ProductId.Value];
                    if (portions <= 0) continue;
                    foreach (var it in recipeItems.Where(i => i.RecipeId == r.Id && ingredients.ContainsKey(i.IngredientId)))
                    {
                        var ing = ingredients[it.IngredientId];
                        // Kartta g / ml / adet; ihtiyaç alış biriminde (kg / lt / adet), fire dahil
                        decimal perPortion = (ing.Unit == "adet" ? it.Quantity : it.Quantity / 1000m) / Math.Max(r.Yield, 1);
                        decimal gross = perPortion / (1 - Math.Min(ing.WastePercent, 90m) / 100m);
                        needs[ing.Id] = (needs.ContainsKey(ing.Id) ? needs[ing.Id] : 0) + gross * portions;
                        if (!needProducts.ContainsKey(ing.Id)) needProducts[ing.Id] = new HashSet<string>();
                        needProducts[ing.Id].Add(products[r.ProductId.Value].ProductName);
                    }
                }

                var ingredientNeeds = needs
                    .Select(n => new
                    {
                        name = ingredients[n.Key].Name,
                        unit = ingredients[n.Key].Unit,
                        quantity = Math.Round(n.Value, 3),
                        cost = Math.Round(n.Value * ingredients[n.Key].UnitPrice, 2),
                        products = needProducts[n.Key].OrderBy(x => x).ToList()
                    })
                    .OrderByDescending(n => n.cost)
                    .ToList();

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        runId = run.Id,
                        createdDate = run.CreatedDate.ToString("yyyy-MM-ddTHH:mm:ss"),
                        forecastDate = run.ForecastDate.ToString("yyyy-MM-dd"),
                        today = DateTime.Today.ToString("yyyy-MM-dd"),
                        isStale = run.ForecastDate < DateTime.Today,
                        historyDays = run.HistoryDays,
                        dataLevel = run.DataLevel,
                        recommendedMethod = run.RecommendedMethod,
                        summary,
                        trust = ForecastSummary.Measure(run.ReportJson, run.RecommendedMethod),
                        report = run.ReportJson,   // yalnız webdeki "Teknik ayrıntılar" için
                        forecasts,
                        ingredientNeeds,
                        recipeProductCount = recipes.Count
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Tahminler yüklenirken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        private JsonResult Fail(string message)
        {
            return Json(new { success = false, message });
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }
}
