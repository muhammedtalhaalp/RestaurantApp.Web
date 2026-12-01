-- Siparişin mutfakta tamamen hazır olduğu an (KitchenController: son ürün "Hazır" işaretlendiğinde).
-- Mutfak Performansı hazırlık süresini CreatedDate -> ReadyDate olarak ölçer; böylece garsonun servisi ve kuryenin yolu
-- mutfak süresine katılmaz. Bu alan olmayan eski siparişlerde masa siparişi DeliveredDate ile ölçülür, paket siparişi sayılmaz.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.AppOrders', N'ReadyDate') IS NULL
    ALTER TABLE dbo.AppOrders ADD ReadyDate DATETIME NULL;
GO
