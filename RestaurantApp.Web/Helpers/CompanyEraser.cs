using System;
using System.Collections.Generic;
using System.Data.Entity;
using System.IO;
using System.Linq;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Helpers
{
    // Bir işletmenin bütün verisini siler (yönetim paneli). Geri alınamaz. Kalan tek şey LezzetPOS'un kendi gelir kaydıdır
    // (CompanyPayments). CompanyId taşıyan yeni bir tablo buraya eklenmeli (tests: CompanyEraserTests).
    public static class CompanyEraser
    {
        // Sıra önemlidir: bağlı satırlar önce. Yazmayanlar üst tabloyla birlikte silinir (ON DELETE CASCADE):
        // CostRecipeItems, SalesForecasts, SupportMessages, UserDevices, DemoOrderMarks.
        private static readonly string[] Steps =
        {
            "DELETE d FROM dbo.AppOrderDetails d JOIN dbo.AppOrders o ON o.OrderId = d.OrderId WHERE o.CompanyId = @p0",
            "DELETE FROM dbo.OrderActionLogs WHERE CompanyId = @p0",
            "DELETE FROM dbo.AppOrders WHERE CompanyId = @p0",
            "DELETE FROM dbo.DailyClosings WHERE CompanyId = @p0",
            "DELETE FROM dbo.ForecastRuns WHERE CompanyId = @p0",
            "DELETE FROM dbo.ProductStockEvents WHERE CompanyId = @p0",
            "DELETE FROM dbo.CostRecipes WHERE CompanyId = @p0",
            "DELETE FROM dbo.CostIngredients WHERE CompanyId = @p0",
            "DELETE FROM dbo.CostExpenses WHERE CompanyId = @p0",
            "DELETE FROM dbo.CostSettings WHERE CompanyId = @p0",
            "DELETE FROM dbo.AppProducts WHERE CompanyId = @p0",
            "DELETE FROM dbo.AppCategories WHERE CompanyId = @p0",
            "DELETE FROM dbo.AppTables WHERE CompanyId = @p0",
            "DELETE FROM dbo.FloorPlanElements WHERE CompanyId = @p0",
            "DELETE FROM dbo.FloorPlanSections WHERE CompanyId = @p0",
            "DELETE FROM dbo.HygieneViolations WHERE CompanyId = @p0",
            "DELETE FROM dbo.ChannelSettings WHERE CompanyId = @p0",
            "DELETE FROM dbo.PrintJobs WHERE CompanyId = @p0",
            "DELETE FROM dbo.ReceiptPrinters WHERE CompanyId = @p0",
            "DELETE FROM dbo.PrintAgents WHERE CompanyId = @p0",
            "DELETE FROM dbo.ReceiptSettings WHERE CompanyId = @p0",
            "DELETE FROM dbo.SupportTickets WHERE CompanyId = @p0",
            "DELETE FROM dbo.CompanyNotes WHERE CompanyId = @p0",
            "DELETE FROM dbo.Announcements WHERE CompanyId = @p0",
            "DELETE FROM dbo.ActivityLogs WHERE CompanyId = @p0",
            "DELETE FROM dbo.Notifications WHERE CompanyId = @p0",
            "DELETE FROM dbo.AppUsers WHERE CompanyId = @p0",
            "DELETE FROM dbo.Companies WHERE Id = @p0"
        };

        // Çağıranın transaction'ı içinde çalışır
        public static void DeleteRows(RestaurantAppDBEntities db, int companyId)
        {
            db.Database.CommandTimeout = 300;
            foreach (string sql in Steps) db.Database.ExecuteSqlCommand(TransactionalBehavior.DoNotEnsureTransaction, sql, companyId);
        }

        private const string ProductImages = "/Content/images/products/";

        // Ürün fotoğrafları ve logo. Satırlar silinmeden önce okunur; başka işletmenin de kullandığı görsel listeye girmez
        public static List<string> ProductImageNames(RestaurantAppDBEntities db, int companyId)
        {
            var logo = db.Companies.Where(c => c.Id == companyId && c.LogoUrl != null).Select(c => c.LogoUrl).ToList();
            return db.AppProducts.Where(p => p.CompanyId == companyId && p.ImageUrl.StartsWith(ProductImages)
                    && !db.AppProducts.Any(x => x.ImageUrl == p.ImageUrl && x.CompanyId != companyId))
                .Select(p => p.ImageUrl).Distinct().ToList().Concat(logo).Select(Path.GetFileName).ToList();
        }

        // Veritabanı silindikten sonra çağrılır. Silinemeyen dosya/klasör sayısını döndürür.
        public static int DeleteFiles(string productFolder, IEnumerable<string> productImages, string hygieneFolder)
        {
            int failed = 0;
            foreach (string name in productImages) if (!Try(() => File.Delete(Path.Combine(productFolder, name)))) failed++;
            if (Directory.Exists(hygieneFolder) && !Try(() => Directory.Delete(hygieneFolder, true))) failed++;
            return failed;
        }

        private static bool Try(Action delete)
        {
            try { delete(); return true; }
            catch (Exception) { return false; }
        }
    }
}
