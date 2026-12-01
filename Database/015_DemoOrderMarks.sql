-- Otomatik üretilen demo siparişlerin işareti (tools/demo-orders).
-- Demo siparişler ekranlarda ve raporlarda gerçek sipariş gibi görünür; bu tablo yalnızca hangilerinin üretildiğini
-- tutar. Böylece ileride gerçek veriyle ölçüm yapılırken ayrılabilir ya da `demo_orders.py --sil` ile topluca silinebilir.
-- Uygulama bu tabloyu kullanmaz (EDMX'te yoktur). Sipariş silinince işaret de silinir.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF OBJECT_ID(N'dbo.DemoOrderMarks', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DemoOrderMarks
    (
        OrderId     INT       NOT NULL CONSTRAINT PK_DemoOrderMarks PRIMARY KEY,
        CompanyId   INT       NOT NULL,
        OrderDay    DATE      NOT NULL,
        Slot        INT       NOT NULL,   -- günün planındaki sıra; gün içinde saati gelen siparişler sırayla eklenir
        CreatedDate DATETIME  NOT NULL CONSTRAINT DF_DemoOrderMarks_CreatedDate DEFAULT (GETDATE())
    );
END
GO

IF OBJECT_ID(N'dbo.FK_DemoOrderMarks_AppOrders', N'F') IS NULL
    ALTER TABLE dbo.DemoOrderMarks
        ADD CONSTRAINT FK_DemoOrderMarks_AppOrders FOREIGN KEY (OrderId) REFERENCES dbo.AppOrders (OrderId) ON DELETE CASCADE;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_DemoOrderMarks_Company_Day_Slot' AND object_id = OBJECT_ID(N'dbo.DemoOrderMarks'))
    CREATE UNIQUE INDEX UX_DemoOrderMarks_Company_Day_Slot ON dbo.DemoOrderMarks (CompanyId, OrderDay, Slot);
GO
