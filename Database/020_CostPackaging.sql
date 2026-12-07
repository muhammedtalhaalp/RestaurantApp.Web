-- 020: Maliyet Hesaplama - paket servis ambalaj maliyeti
-- CostSettings.PackagingCost: paket serviste porsiyon başına ambalaj (kutu, poşet, çatal-bıçak) maliyeti, ₺.
-- Platform fiyatı önerisinde maliyete eklenir (cost-calculation.js, CostCalc.channel). 0 = hesaba katılmaz.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.CostSettings', N'PackagingCost') IS NULL
    ALTER TABLE dbo.CostSettings
        ADD PackagingCost DECIMAL(10,2) NOT NULL CONSTRAINT DF_CostSettings_Packaging DEFAULT (0);
GO
