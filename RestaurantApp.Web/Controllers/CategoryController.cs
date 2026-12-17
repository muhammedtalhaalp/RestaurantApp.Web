using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;
using System;
using System.Linq;
using System.Web.Mvc;

namespace RestaurantApp.Web.Controllers
{
    [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
    public class CategoryController : TenantController
    {
        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

       
        [HttpGet]
        public JsonResult GetCategories()
        {
            try
            {
                int targetCompanyId = CurrentCompanyId;

                // Restoranın belirlediği sıra (Kategoriler penceresinde sürükleyerek); POS, mobil ve menü tablosu bu sırayı kullanır
                var categories = db.AppCategories
                    .Where(c => c.CompanyId == targetCompanyId)
                    .OrderBy(c => c.SortOrder).ThenBy(c => c.CategoryId)
                    .Select(c => new
                    {
                        c.CategoryId,
                        c.CategoryName,
                        c.CompanyId,
                        c.IsActive,
                        c.SortOrder,
                        // İçecek gibi adetle satılan kategori: en çok satanlara ve porsiyon sayılarına girmez
                        c.SoldByPiece,
                        // Kategoriye bağlı bütün ürünler (satışa kapalı olanlar dahil); ürünü olan kategori silinemez
                        productCount = c.AppProducts.Count()
                    }).ToList();

                return Json(new { success = true, data = categories }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Kategoriler yüklenirken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult ToggleCategoryStatus(int categoryId)
        {
            try
            {
                var category = db.AppCategories.FirstOrDefault(c => c.CategoryId == categoryId && c.CompanyId == CurrentCompanyId);
                if (category == null)
                {
                    return Json(new { success = false, message = "Kategori bulunamadı." });
                }

                category.IsActive = !category.IsActive;
                Log(db, ActivityLog.Menu, category.IsActive ? "Kategoriyi açtı" : "Kategoriyi kapattı", category.CategoryName);
                db.SaveChanges();

                CacheHelper.Remove("AllCategories");

                string statusMessage = category.IsActive ? "Kategori aktif edildi." : "Kategori donduruldu / pasife alındı.";
                return Json(new { success = true, isActive = category.IsActive, message = statusMessage });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) });
            }
        }

        
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult Create(string categoryName)
        {
            string error;
            categoryName = CleanName(categoryName, out error);
            if (error != null)
            {
                return Json(new { success = false, message = error });
            }

            int targetCompanyId = CurrentCompanyId;
            if (NameTaken(targetCompanyId, categoryName, 0))
            {
                return Json(new { success = false, message = $"“{categoryName}” adında bir kategori zaten var." });
            }

            // Yeni kategori listenin sonuna eklenir
            int nextOrder = (db.AppCategories.Where(c => c.CompanyId == targetCompanyId).Max(c => (int?)c.SortOrder) ?? 0) + 1;

            AppCategories category = new AppCategories
            {
                CategoryName = categoryName,
                CompanyId = targetCompanyId,
                IsActive = true,
                SortOrder = nextOrder,
                // Adında "içecek" geçen kategori baştan adetle satılan olarak işaretlenir; Kategoriler penceresinden değiştirilebilir
                SoldByPiece = LooksLikeDrinks(categoryName)
            };

            db.AppCategories.Add(category);
            Log(db, ActivityLog.Menu, "Kategori ekledi", categoryName);
            db.SaveChanges();

            CacheHelper.Remove("AllCategories");

            return Json(new { success = true, message = "Kategori başarıyla eklendi.", categoryId = category.CategoryId });
        }

        // Kategorinin ürünleri tane olarak mı satılır (içecek, paketli ürün)? Bu ürünler "en çok satan" listelerine
        // ve porsiyon sayılarına girmez, satış tahmininde "adet" olarak görünür.
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult SetSoldByPiece(int categoryId, bool soldByPiece)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var category = db.AppCategories.FirstOrDefault(c => c.CategoryId == categoryId && c.CompanyId == companyId);
                if (category == null) return Json(new { success = false, message = "Kategori bulunamadı." });

                category.SoldByPiece = soldByPiece;
                Log(db, ActivityLog.Menu, "Kategoriyi düzenledi", $"{category.CategoryName} · {(soldByPiece ? "adetle satılır" : "porsiyonla satılır")}");
                db.SaveChanges();

                CacheHelper.Remove("AllCategories");
                CacheHelper.Remove($"Company_Products_{companyId}");

                return Json(new
                {
                    success = true,
                    soldByPiece,
                    message = soldByPiece ? "Bu kategorinin ürünleri artık adetle sayılacak." : "Bu kategorinin ürünleri artık porsiyon olarak sayılacak."
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Kategori güncellenirken hata: " + ErrorLog.Hide(ex) });
            }
        }

        private static bool LooksLikeDrinks(string name)
        {
            string n = (name ?? "").ToLower(new System.Globalization.CultureInfo("tr-TR"));
            return n.Contains("içecek") || n.Contains("icecek");
        }

        // Kategori adını değiştirir. Ürünler kategoriye id ile bağlı olduğu için her ekranda yeni ad görünür.
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult Rename(int categoryId, string categoryName)
        {
            try
            {
                string error;
                categoryName = CleanName(categoryName, out error);
                if (error != null) return Json(new { success = false, message = error });

                int companyId = CurrentCompanyId;
                var category = db.AppCategories.FirstOrDefault(c => c.CategoryId == categoryId && c.CompanyId == companyId);
                if (category == null) return Json(new { success = false, message = "Kategori bulunamadı." });
                if (NameTaken(companyId, categoryName, categoryId))
                    return Json(new { success = false, message = $"“{categoryName}” adında başka bir kategori var." });

                Log(db, ActivityLog.Menu, "Kategori adını değiştirdi", $"{category.CategoryName} → {categoryName}");
                category.CategoryName = categoryName;
                db.SaveChanges();

                CacheHelper.Remove("AllCategories");
                CacheHelper.Remove($"Company_Products_{companyId}");

                return Json(new { success = true, message = "Kategori adı güncellendi.", categoryName });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Kategori adı değiştirilirken hata: " + ErrorLog.Hide(ex) });
            }
        }

        // Kategorilerin yeni sırası: şirketin bütün kategori id'leri, en üstteki önce. Eksik veya başka şirkete ait id varsa reddedilir.
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult Reorder(int[] categoryIds)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var categories = db.AppCategories.Where(c => c.CompanyId == companyId).ToList();

                if (categoryIds == null || categoryIds.Length != categories.Count || categoryIds.Distinct().Count() != categoryIds.Length
                    || categoryIds.Any(id => categories.All(c => c.CategoryId != id)))
                {
                    return Json(new { success = false, message = "Kategori listesi değişmiş. Pencereyi kapatıp yeniden açın." });
                }

                for (int i = 0; i < categoryIds.Length; i++)
                {
                    categories.First(c => c.CategoryId == categoryIds[i]).SortOrder = i + 1;
                }
                Log(db, ActivityLog.Menu, "Kategori sırasını değiştirdi", string.Join(", ", categories.OrderBy(c => c.SortOrder).Select(c => c.CategoryName)));
                db.SaveChanges();

                CacheHelper.Remove("AllCategories");
                CacheHelper.Remove($"Company_Products_{companyId}");

                return Json(new { success = true, message = "Kategori sırası kaydedildi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Sıra kaydedilirken hata: " + ErrorLog.Hide(ex) });
            }
        }

        private const int MaxNameLength = 100;

        private static string CleanName(string name, out string error)
        {
            name = (name ?? "").Trim();
            error = name.Length == 0 ? "Kategori adı boş olamaz."
                  : name.Length > MaxNameLength ? $"Kategori adı en fazla {MaxNameLength} karakter olabilir."
                  : null;
            return name;
        }

        // Aynı şirkette aynı adlı (büyük/küçük harf farkı gözetmeden) başka kategori var mı
        private bool NameTaken(int companyId, string name, int exceptId)
        {
            string lower = name.ToLower();
            return db.AppCategories.Any(c => c.CompanyId == companyId && c.CategoryId != exceptId && c.CategoryName.ToLower() == lower);
        }

        // Yalnızca boş kategori silinir. Ürünler kategoriye bağlıdır (FK, silinince işlem yok) ve geçmiş
        // siparişlerde kullanılır; ürünü olan kategori önce boşaltılmalı ya da pasife alınmalıdır.
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult Delete(int id)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var category = db.AppCategories.FirstOrDefault(c => c.CategoryId == id && c.CompanyId == companyId);
                if (category == null)
                {
                    return Json(new { success = false, message = "Kategori bulunamadı." });
                }

                int productCount = db.AppProducts.Count(p => p.CategoryId == id);
                if (productCount > 0)
                {
                    return Json(new
                    {
                        success = false,
                        message = $"“{category.CategoryName}” kategorisinde {productCount} ürün var. Önce ürünleri başka kategoriye taşıyın ya da silin. Menüden kaldırmak için kategoriyi pasife alabilirsiniz."
                    });
                }

                Log(db, ActivityLog.Menu, "Kategoriyi sildi", category.CategoryName, alert: true);
                db.AppCategories.Remove(category);
                db.SaveChanges();

                CacheHelper.Remove("AllCategories");

                return Json(new { success = true, message = $"“{category.CategoryName}” kategorisi silindi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Kategori silinirken hata: " + ErrorLog.Hide(ex) });
            }
        }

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