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

                var categories = db.AppCategories
                    .Where(c => c.CompanyId == targetCompanyId)
                    .Select(c => new
                    {
                        c.CategoryId,
                        c.CategoryName,
                        c.CompanyId,
                        c.IsActive,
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
            if (string.IsNullOrWhiteSpace(categoryName))
            {
                return Json(new { success = false, message = "Kategori adı boş olamaz." });
            }

            int targetCompanyId = CurrentCompanyId;

            AppCategories category = new AppCategories
            {
                CategoryName = categoryName,
                CompanyId = targetCompanyId,
                IsActive = true
            };

            db.AppCategories.Add(category);
            db.SaveChanges();

            CacheHelper.Remove("AllCategories");

            return Json(new { success = true, message = "Kategori başarıyla eklendi.", categoryId = category.CategoryId });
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