-- 025: Sık sorgulanan iki yere indeks
-- IX_AppOrderDetails_OrderId: sipariş kalemleri hep sipariş numarasıyla okunur (masa ekranı, mutfak, raporlar).
--   Yabancı anahtar SQL Server'da kendiliğinden indeks oluşturmaz; indeks yoksa her okuma tüm kalemleri tarar.
-- IX_AppOrders_TableId_Status: masa ekranları masadaki açık siparişi (Status ne Tamamlandı ne İptal) sık sık arar.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AppOrderDetails_OrderId' AND object_id = OBJECT_ID(N'dbo.AppOrderDetails'))
    CREATE INDEX IX_AppOrderDetails_OrderId ON dbo.AppOrderDetails (OrderId);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AppOrders_TableId_Status' AND object_id = OBJECT_ID(N'dbo.AppOrders'))
    CREATE INDEX IX_AppOrders_TableId_Status ON dbo.AppOrders (TableId, Status);
GO
