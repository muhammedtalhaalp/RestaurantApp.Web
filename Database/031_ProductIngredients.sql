-- 031: QR menüde gösterilen "İçindekiler" metni
-- AppProducts.Ingredients: virgülle ayrılmış malzeme adları, miktarsız (Helpers/IngredientText).
--   NULL = henüz onaylanmadı (menüde gösterilmez), boş = onaylandı ama malzeme yazılmadı.
-- Mutfak reçetesinden önerilir; reçetenin kendisi müşteriye gitmez.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.AppProducts', N'Ingredients') IS NULL
    ALTER TABLE dbo.AppProducts ADD Ingredients NVARCHAR(1000) NULL;
GO
