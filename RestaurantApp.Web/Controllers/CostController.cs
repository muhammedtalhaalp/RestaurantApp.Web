using System;
using System.Collections.Generic;
using System.Linq;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // MALİYET HESAPLAMA (Views/Cost/Index.cshtml + cost-calculation.js)
    // Malzemeler (alış fiyatı + fire), maliyet kartları (porsiyon başına gramaj), aylık giderler ve ayarlar burada tutulur.
    // Hesaplamanın kendisi sayfada (cost-calculation.js, CostCalc) yapılır; sunucu kayıtları, şirket kontrolünü
    // ve son 30 günün gerçek satış adetlerini sağlar. Fiyatlar yalnızca menüye ekle / menü fiyatını güncelle ile değişir.
    [JwtAuthorize(Roles = "Admin")]
    public class CostController : TenantController
    {
        // kg ve lt fiyatı girilen malzemeler kartta g / ml, adet olanlar adet olarak kullanılır
        private static readonly HashSet<string> Units = new HashSet<string> { "kg", "lt", "adet" };
        private const int SalesDays = 30;

        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        public ActionResult Index()
        {
            return View();
        }

        public class RecipeItemModel
        {
            public int IngredientId { get; set; }
            public decimal Quantity { get; set; }
        }

        public class RecipeModel
        {
            public int Id { get; set; }
            public string Name { get; set; }
            public int? ProductId { get; set; }
            public int Yield { get; set; }
            public decimal? ProfitPercent { get; set; }
            public List<RecipeItemModel> Items { get; set; }
        }

        // Sayfanın ihtiyaç duyduğu her şey tek çağrıda
        [HttpGet]
        public JsonResult GetData()
        {
            try
            {
                int companyId = CurrentCompanyId;
                var settings = GetOrCreateSettings(companyId, false);

                DateTime since = DateTime.Now.AddDays(-SalesDays);
                var soldLines = db.AppOrderDetails
                    .Where(d => d.AppOrders.CompanyId == companyId && d.AppOrders.Status != "İptal"
                             && !d.IsReturned && d.CreatedDate >= since)
                    .GroupBy(d => new { d.ProductId, d.AppProducts.AppCategories.SoldByPiece })
                    .Select(g => new { productId = g.Key.ProductId, quantity = g.Sum(x => x.Quantity), byPiece = g.Key.SoldByPiece })
                    .ToList();

                var ingredients = db.CostIngredients.Where(i => i.CompanyId == companyId).OrderBy(i => i.Name).ToList();
                var recipes = db.CostRecipes.Where(r => r.CompanyId == companyId).OrderBy(r => r.Name).ToList();
                var recipeIds = recipes.Select(r => r.Id).ToList();
                var items = db.CostRecipeItems.Where(i => recipeIds.Contains(i.RecipeId)).ToList();

                var products = db.AppProducts
                    .Where(p => p.CompanyId == companyId)
                    .OrderBy(p => p.ProductName)
                    .Select(p => new { p.ProductId, p.ProductName, p.Price, p.CategoryId, p.IsActive, p.Description })
                    .ToList()
                    .Select(p => new
                    {
                        productId = p.ProductId,
                        name = p.ProductName,
                        price = p.Price,
                        categoryId = p.CategoryId,
                        isActive = p.IsActive,
                        // Mutfak reçetesindeki malzemeler: kart bunlardan doldurulabilir
                        recipeText = ProductDescription.Ingredients(p.Description)
                    })
                    .ToList();

                var savedRates = db.ChannelSettings.Where(c => c.CompanyId == companyId).ToList();
                var channels = DeliveryOptions.Platforms.Select(ch => new
                {
                    key = ch,
                    label = DeliveryOptions.ChannelLabel(ch),
                    commissionRate = savedRates.Where(r => r.Channel == ch).Select(r => r.CommissionRate).FirstOrDefault()
                }).ToList();

                var categories = db.AppCategories
                    .Where(c => c.CompanyId == companyId)
                    .OrderBy(c => c.SortOrder).ThenBy(c => c.CategoryId)
                    .Select(c => new { categoryId = c.CategoryId, name = c.CategoryName, isActive = c.IsActive })
                    .ToList();

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        settings = new
                        {
                            vatPercent = settings.VatPercent,
                            defaultProfitPercent = settings.DefaultProfitPercent,
                            monthlyPortions = settings.MonthlyPortions,
                            packagingCost = settings.PackagingCost
                        },
                        // Paket servis platformlarının komisyon oranları (Paket Servis > Komisyon Oranları); platform fiyatı önerisi için
                        channels = channels,
                        sales = new
                        {
                            days = SalesDays,
                            // Gider payı porsiyona bölünür; içecek gibi adetle satılanlar porsiyon sayılmaz
                            totalPortions = soldLines.Where(s => !s.byPiece).Sum(s => s.quantity),
                            byProduct = soldLines
                        },
                        expenses = db.CostExpenses.Where(e => e.CompanyId == companyId)
                            .OrderBy(e => e.SortOrder).ThenBy(e => e.Id)
                            .Select(e => new { id = e.Id, name = e.Name, monthlyAmount = e.MonthlyAmount })
                            .ToList(),
                        ingredients = ingredients.Select(i => new
                        {
                            id = i.Id,
                            name = i.Name,
                            unit = i.Unit,
                            unitPrice = i.UnitPrice,
                            wastePercent = i.WastePercent,
                            updatedDate = i.UpdatedDate.ToString("dd.MM.yyyy"),
                            usedIn = items.Where(x => x.IngredientId == i.Id).Select(x => x.RecipeId).Distinct().Count()
                        }),
                        recipes = recipes.Select(r => new
                        {
                            id = r.Id,
                            name = r.Name,
                            productId = r.ProductId,
                            yield = r.Yield,
                            profitPercent = r.ProfitPercent,
                            updatedDate = r.UpdatedDate.ToString("dd.MM.yyyy"),
                            items = items.Where(x => x.RecipeId == r.Id).OrderBy(x => x.Id)
                                .Select(x => new { ingredientId = x.IngredientId, quantity = x.Quantity })
                        }),
                        products = products,
                        categories = categories
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Maliyet verileri yüklenirken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        #region MALZEMELER

        [HttpPost]
        public JsonResult SaveIngredient(int id, string name, string unit, decimal unitPrice, decimal wastePercent)
        {
            try
            {
                int companyId = CurrentCompanyId;
                name = (name ?? "").Trim();
                unit = (unit ?? "").Trim().ToLowerInvariant();

                if (name.Length == 0 || name.Length > 100) return Fail("Malzeme adı 1-100 karakter olmalı.");
                if (!Units.Contains(unit)) return Fail("Birim kg, lt veya adet olmalı.");
                if (unitPrice < 0 || unitPrice > 1000000) return Fail("Geçerli bir fiyat girin.");
                if (wastePercent < 0 || wastePercent > 90) return Fail("Fire oranı %0 ile %90 arasında olmalı.");

                if (db.CostIngredients.Any(i => i.CompanyId == companyId && i.Id != id && i.Name == name))
                    return Fail($"“{name}” adında bir malzeme zaten var.");

                CostIngredients ing;
                if (id > 0)
                {
                    ing = db.CostIngredients.FirstOrDefault(i => i.Id == id && i.CompanyId == companyId);
                    if (ing == null) return Fail("Malzeme bulunamadı.");

                    // Birim değişirse kartlardaki gramajların anlamı değişir (500 g -> 500 adet), bu yüzden kullanılıyorsa engellenir
                    if (ing.Unit != unit && db.CostRecipeItems.Any(x => x.IngredientId == ing.Id))
                        return Fail("Bu malzeme maliyet kartlarında kullanılıyor, birimi değiştirilemez. Yeni bir malzeme olarak ekleyin.");
                }
                else
                {
                    ing = new CostIngredients { CompanyId = companyId };
                    db.CostIngredients.Add(ing);
                }

                if (id > 0)
                {
                    string changes = ActivityText.Join(
                        ActivityText.Change("Ad", ing.Name, name),
                        ActivityText.Change("Birim", ing.Unit, unit),
                        ActivityText.Change("Alış fiyatı", ing.UnitPrice, Math.Round(unitPrice, 2)),
                        ActivityText.Change("Fire", ing.WastePercent, Math.Round(wastePercent, 2), " %"));
                    if (changes != null) Log(db, ActivityLog.Menu, "Malzemeyi düzenledi", ActivityText.Join(ing.Name, changes));
                }
                else
                {
                    Log(db, ActivityLog.Menu, "Malzeme ekledi", $"{name} · {unitPrice:N2} ₺ / {unit}");
                }

                ing.Name = name;
                ing.Unit = unit;
                ing.UnitPrice = Math.Round(unitPrice, 2);
                ing.WastePercent = Math.Round(wastePercent, 2);
                ing.UpdatedDate = DateTime.Now;
                db.SaveChanges();

                return Json(new { success = true, id = ing.Id, message = id > 0 ? "Malzeme güncellendi." : "Malzeme eklendi." });
            }
            catch (Exception ex)
            {
                return Fail("Malzeme kaydedilirken hata: " + ErrorLog.Hide(ex));
            }
        }

        [HttpPost]
        public JsonResult DeleteIngredient(int id)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var ing = db.CostIngredients.FirstOrDefault(i => i.Id == id && i.CompanyId == companyId);
                if (ing == null) return Fail("Malzeme bulunamadı.");

                var usedIn = (from x in db.CostRecipeItems
                              join r in db.CostRecipes on x.RecipeId equals r.Id
                              where x.IngredientId == id && r.CompanyId == companyId
                              select r.Name).Distinct().ToList();
                if (usedIn.Count > 0)
                    return Fail($"“{ing.Name}” şu kartlarda kullanılıyor: {string.Join(", ", usedIn)}. Önce kartlardan çıkarın.");

                Log(db, ActivityLog.Menu, "Malzemeyi sildi", ing.Name, alert: true);
                db.CostIngredients.Remove(ing);
                db.SaveChanges();
                return Json(new { success = true, message = "Malzeme silindi." });
            }
            catch (Exception ex)
            {
                return Fail("Malzeme silinirken hata: " + ErrorLog.Hide(ex));
            }
        }

        #endregion

        #region MALİYET KARTLARI

        [HttpPost]
        public JsonResult SaveRecipe(RecipeModel model)
        {
            try
            {
                int companyId = CurrentCompanyId;
                if (model == null) return Fail("Geçersiz istek.");

                string name = (model.Name ?? "").Trim();
                if (name.Length == 0 || name.Length > 150) return Fail("Kart adı 1-150 karakter olmalı.");
                if (model.Yield < 1 || model.Yield > 1000) return Fail("Porsiyon sayısı 1 ile 1000 arasında olmalı.");
                if (model.ProfitPercent.HasValue && (model.ProfitPercent < 0 || model.ProfitPercent > 500))
                    return Fail("Kâr oranı %0 ile %500 arasında olmalı.");

                var lines = (model.Items ?? new List<RecipeItemModel>()).Where(i => i != null).ToList();
                if (lines.Count == 0) return Fail("En az bir malzeme ekleyin.");
                if (lines.Any(i => i.Quantity <= 0 || i.Quantity > 1000000)) return Fail("Miktarlar sıfırdan büyük olmalı.");

                // Malzemeler ve bağlanan ürün bu restorana ait olmalı
                var ingIds = lines.Select(i => i.IngredientId).Distinct().ToList();
                int own = db.CostIngredients.Count(i => ingIds.Contains(i.Id) && i.CompanyId == companyId);
                if (own != ingIds.Count) return Fail("Geçersiz malzeme seçimi.");

                if (model.ProductId.HasValue)
                {
                    int pid = model.ProductId.Value;
                    if (!db.AppProducts.Any(p => p.ProductId == pid && p.CompanyId == companyId))
                        return Fail("Geçersiz ürün seçimi.");
                    if (db.CostRecipes.Any(r => r.CompanyId == companyId && r.ProductId == pid && r.Id != model.Id))
                        return Fail("Bu ürünün zaten bir maliyet kartı var.");
                }

                CostRecipes recipe;
                if (model.Id > 0)
                {
                    recipe = db.CostRecipes.FirstOrDefault(r => r.Id == model.Id && r.CompanyId == companyId);
                    if (recipe == null) return Fail("Maliyet kartı bulunamadı.");
                    db.CostRecipeItems.RemoveRange(db.CostRecipeItems.Where(x => x.RecipeId == recipe.Id));
                }
                else
                {
                    recipe = new CostRecipes { CompanyId = companyId };
                    db.CostRecipes.Add(recipe);
                }

                recipe.Name = name;
                Log(db, ActivityLog.Menu, model.Id > 0 ? "Maliyet kartını düzenledi" : "Maliyet kartı ekledi", $"{name} · {lines.Count} malzeme · {model.Yield} porsiyon");
                recipe.ProductId = model.ProductId;
                recipe.Yield = model.Yield;
                recipe.ProfitPercent = model.ProfitPercent.HasValue ? Math.Round(model.ProfitPercent.Value, 2) : (decimal?)null;
                recipe.UpdatedDate = DateTime.Now;
                db.SaveChanges();

                // Aynı malzeme iki satırda yazıldıysa birleştirilir
                foreach (var g in lines.GroupBy(i => i.IngredientId))
                {
                    db.CostRecipeItems.Add(new CostRecipeItems
                    {
                        RecipeId = recipe.Id,
                        IngredientId = g.Key,
                        Quantity = Math.Round(g.Sum(x => x.Quantity), 3)
                    });
                }
                db.SaveChanges();

                return Json(new { success = true, id = recipe.Id, message = "Maliyet kartı kaydedildi." });
            }
            catch (Exception ex)
            {
                return Fail("Maliyet kartı kaydedilirken hata: " + ErrorLog.Hide(ex));
            }
        }

        [HttpPost]
        public JsonResult DeleteRecipe(int id)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var recipe = db.CostRecipes.FirstOrDefault(r => r.Id == id && r.CompanyId == companyId);
                if (recipe == null) return Fail("Maliyet kartı bulunamadı.");

                db.CostRecipeItems.RemoveRange(db.CostRecipeItems.Where(x => x.RecipeId == recipe.Id));
                db.CostRecipes.Remove(recipe);
                Log(db, ActivityLog.Menu, "Maliyet kartını sildi", recipe.Name, alert: true);
                db.SaveChanges();
                return Json(new { success = true, message = "Maliyet kartı silindi. Menüdeki ürün etkilenmedi." });
            }
            catch (Exception ex)
            {
                return Fail("Maliyet kartı silinirken hata: " + ErrorLog.Hide(ex));
            }
        }

        // Karttan yeni menü ürünü oluşturur ve kartı ona bağlar
        [HttpPost]
        public JsonResult AddToMenu(int recipeId, string productName, int categoryId, decimal price)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var recipe = db.CostRecipes.FirstOrDefault(r => r.Id == recipeId && r.CompanyId == companyId);
                if (recipe == null) return Fail("Maliyet kartı bulunamadı.");
                if (recipe.ProductId.HasValue && db.AppProducts.Any(p => p.ProductId == recipe.ProductId && p.CompanyId == companyId))
                    return Fail("Bu kart zaten bir menü ürününe bağlı.");

                productName = (productName ?? "").Trim();
                if (productName.Length == 0) return Fail("Ürün adı boş geçilemez.");
                if (price <= 0 || price > 1000000) return Fail("Geçerli bir satış fiyatı girin.");
                if (!db.AppCategories.Any(c => c.CategoryId == categoryId && c.CompanyId == companyId))
                    return Fail("Geçersiz kategori seçimi.");

                var product = new AppProducts
                {
                    CompanyId = companyId,
                    CategoryId = categoryId,
                    ProductName = productName,
                    Price = Math.Round(price, 2),
                    ImageUrl = "/Content/images/default-food.png",
                    IsActive = true,
                    IsAvailable = true
                };
                db.AppProducts.Add(product);
                Log(db, ActivityLog.Menu, "Ürün ekledi", productName + " · maliyet kartından", amount: product.Price);
                db.SaveChanges();

                recipe.ProductId = product.ProductId;
                recipe.UpdatedDate = DateTime.Now;
                db.SaveChanges();

                CacheHelper.Remove($"Company_Products_{companyId}");
                return Json(new { success = true, productId = product.ProductId, message = $"“{productName}” menüye eklendi. Görsel ve açıklamayı Menü Yönetimi'nden ekleyebilirsiniz." });
            }
            catch (Exception ex)
            {
                return Fail("Ürün menüye eklenirken hata: " + ErrorLog.Hide(ex));
            }
        }

        // Karta bağlı ürünün menü fiyatını değiştirir
        [HttpPost]
        public JsonResult UpdateMenuPrice(int recipeId, decimal price)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var recipe = db.CostRecipes.FirstOrDefault(r => r.Id == recipeId && r.CompanyId == companyId);
                if (recipe == null || !recipe.ProductId.HasValue) return Fail("Kart bir menü ürününe bağlı değil.");
                if (price <= 0 || price > 1000000) return Fail("Geçerli bir satış fiyatı girin.");

                var product = db.AppProducts.FirstOrDefault(p => p.ProductId == recipe.ProductId && p.CompanyId == companyId);
                if (product == null) return Fail("Bağlı ürün bulunamadı.");

                string changed = ActivityText.Change("Fiyat", product.Price, Math.Round(price, 2));
                if (changed != null) Log(db, ActivityLog.Menu, "Ürünü düzenledi", ActivityText.Join(product.ProductName, changed));
                product.Price = Math.Round(price, 2);
                db.SaveChanges();

                CacheHelper.Remove($"Company_Products_{companyId}");
                return Json(new { success = true, message = $"“{product.ProductName}” menü fiyatı güncellendi." });
            }
            catch (Exception ex)
            {
                return Fail("Fiyat güncellenirken hata: " + ErrorLog.Hide(ex));
            }
        }

        #endregion

        #region GİDERLER VE AYARLAR

        [HttpPost]
        public JsonResult SaveExpense(int id, string name, decimal monthlyAmount)
        {
            try
            {
                int companyId = CurrentCompanyId;
                name = (name ?? "").Trim();
                if (name.Length == 0 || name.Length > 100) return Fail("Gider adı 1-100 karakter olmalı.");
                if (monthlyAmount < 0 || monthlyAmount > 100000000) return Fail("Geçerli bir tutar girin.");

                CostExpenses exp;
                if (id > 0)
                {
                    exp = db.CostExpenses.FirstOrDefault(e => e.Id == id && e.CompanyId == companyId);
                    if (exp == null) return Fail("Gider bulunamadı.");
                }
                else
                {
                    int next = (db.CostExpenses.Where(e => e.CompanyId == companyId).Max(e => (int?)e.SortOrder) ?? 0) + 1;
                    exp = new CostExpenses { CompanyId = companyId, SortOrder = next };
                    db.CostExpenses.Add(exp);
                }

                if (id > 0)
                {
                    string changes = ActivityText.Join(ActivityText.Change("Ad", exp.Name, name), ActivityText.Change("Aylık tutar", exp.MonthlyAmount, Math.Round(monthlyAmount, 2)));
                    if (changes != null) Log(db, ActivityLog.Menu, "Gideri düzenledi", ActivityText.Join(exp.Name, changes));
                }
                else
                {
                    Log(db, ActivityLog.Menu, "Gider ekledi", name, amount: Math.Round(monthlyAmount, 2));
                }
                exp.Name = name;
                exp.MonthlyAmount = Math.Round(monthlyAmount, 2);
                db.SaveChanges();
                return Json(new { success = true, id = exp.Id });
            }
            catch (Exception ex)
            {
                return Fail("Gider kaydedilirken hata: " + ErrorLog.Hide(ex));
            }
        }

        [HttpPost]
        public JsonResult DeleteExpense(int id)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var exp = db.CostExpenses.FirstOrDefault(e => e.Id == id && e.CompanyId == companyId);
                if (exp == null) return Fail("Gider bulunamadı.");
                Log(db, ActivityLog.Menu, "Gideri sildi", exp.Name, amount: exp.MonthlyAmount, alert: true);
                db.CostExpenses.Remove(exp);
                db.SaveChanges();
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                return Fail("Gider silinirken hata: " + ErrorLog.Hide(ex));
            }
        }

        // monthlyPortions boş gelirse son 30 günün gerçek satışı kullanılır
        [HttpPost]
        public JsonResult SaveSettings(decimal vatPercent, decimal defaultProfitPercent, int? monthlyPortions, decimal packagingCost = 0)
        {
            try
            {
                if (vatPercent < 0 || vatPercent > 50) return Fail("KDV oranı %0 ile %50 arasında olmalı.");
                if (defaultProfitPercent < 0 || defaultProfitPercent > 500) return Fail("Kâr oranı %0 ile %500 arasında olmalı.");
                if (monthlyPortions.HasValue && (monthlyPortions < 1 || monthlyPortions > 10000000))
                    return Fail("Aylık porsiyon sayısı 1 veya daha büyük olmalı.");
                if (packagingCost < 0 || packagingCost > 10000) return Fail("Ambalaj maliyeti 0 ile 10.000 ₺ arasında olmalı.");

                var s = GetOrCreateSettings(CurrentCompanyId, true);
                string changes = ActivityText.Join(
                    ActivityText.Change("KDV", s.VatPercent, Math.Round(vatPercent, 2), " %"),
                    ActivityText.Change("Kâr", s.DefaultProfitPercent, Math.Round(defaultProfitPercent, 2), " %"),
                    ActivityText.Change("Aylık porsiyon", s.MonthlyPortions?.ToString() ?? "gerçek satış", monthlyPortions?.ToString() ?? "gerçek satış"),
                    ActivityText.Change("Ambalaj", s.PackagingCost, Math.Round(packagingCost, 2)));
                if (changes != null) Log(db, ActivityLog.Settings, "Maliyet ayarlarını değiştirdi", changes);
                s.VatPercent = Math.Round(vatPercent, 2);
                s.DefaultProfitPercent = Math.Round(defaultProfitPercent, 2);
                s.MonthlyPortions = monthlyPortions;
                s.PackagingCost = Math.Round(packagingCost, 2);
                s.UpdatedDate = DateTime.Now;
                db.SaveChanges();
                return Json(new { success = true, message = "Ayarlar kaydedildi." });
            }
            catch (Exception ex)
            {
                return Fail("Ayarlar kaydedilirken hata: " + ErrorLog.Hide(ex));
            }
        }

        #endregion

        // Kayıt yoksa varsayılanlar (KDV %10, kâr %25); attach=true ise kaydedilmek üzere eklenir
        private CostSettings GetOrCreateSettings(int companyId, bool attach)
        {
            var s = db.CostSettings.FirstOrDefault(x => x.CompanyId == companyId);
            if (s != null) return s;

            s = new CostSettings { CompanyId = companyId, VatPercent = 10, DefaultProfitPercent = 25, UpdatedDate = DateTime.Now };
            if (attach) db.CostSettings.Add(s);
            return s;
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
