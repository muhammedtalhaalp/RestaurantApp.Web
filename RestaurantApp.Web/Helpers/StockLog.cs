using System;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Helpers
{
    // Ürünün satışa açılıp kapatılmasını ProductStockEvents'e yazar (Database/014).
    // Satış tahmini aracı bu kayıtla ürünün sunulmadığı ya da tükendiği günleri işaretler; o günlerin satışı
    // gerçek talebi göstermediği için değerlendirmede ayrı tutulur. IsAvailable'ı değiştiren her yer bunu çağırmalı.
    public static class StockLog
    {
        // IsAvailable değiştirildikten sonra, SaveChanges'ten önce çağrılır; değişmediyse bir şey yazmaz
        public static void RecordIfChanged(RestaurantAppDBEntities db, AppProducts product, bool wasAvailable)
        {
            if (product == null || !product.CompanyId.HasValue || product.IsAvailable == wasAvailable) return;

            db.ProductStockEvents.Add(new ProductStockEvents
            {
                CompanyId = product.CompanyId.Value,
                ProductId = product.ProductId,
                IsAvailable = product.IsAvailable,
                CreatedDate = DateTime.Now
            });
        }
    }
}
