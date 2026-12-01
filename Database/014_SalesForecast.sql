-- Satış tahmini (M4) ve ürün stok kaydı.
-- ProductStockEvents : ürün satışa kapatıldığında / açıldığında bir satır. Tahmin aracı, ürünün sunulmadığı ya da
--                      tükendiği günleri bununla işaretler (bu günlerde satış gerçek talebi göstermez).
-- ForecastRuns       : tahmin aracının (tools/sales-forecast) her çalışması: veri yeterliliği, değerlendirme raporu.
-- SalesForecasts     : o çalışmada ürün bazında ertesi gün için her yöntemin tahmini (porsiyon).
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF OBJECT_ID(N'dbo.ProductStockEvents', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ProductStockEvents
    (
        Id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ProductStockEvents PRIMARY KEY,
        CompanyId   INT       NOT NULL,
        ProductId   INT       NOT NULL,
        IsAvailable BIT       NOT NULL,
        CreatedDate DATETIME  NOT NULL
    );
END
GO

IF OBJECT_ID(N'dbo.FK_ProductStockEvents_Companies', N'F') IS NULL
    ALTER TABLE dbo.ProductStockEvents
        ADD CONSTRAINT FK_ProductStockEvents_Companies FOREIGN KEY (CompanyId) REFERENCES dbo.Companies (Id);
GO

IF OBJECT_ID(N'dbo.FK_ProductStockEvents_AppProducts', N'F') IS NULL
    ALTER TABLE dbo.ProductStockEvents
        ADD CONSTRAINT FK_ProductStockEvents_AppProducts FOREIGN KEY (ProductId) REFERENCES dbo.AppProducts (ProductId);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ProductStockEvents_Company_Date' AND object_id = OBJECT_ID(N'dbo.ProductStockEvents'))
    CREATE INDEX IX_ProductStockEvents_Company_Date ON dbo.ProductStockEvents (CompanyId, CreatedDate);
GO

IF OBJECT_ID(N'dbo.ForecastRuns', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ForecastRuns
    (
        Id                INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ForecastRuns PRIMARY KEY,
        CompanyId         INT            NOT NULL,
        CreatedDate       DATETIME       NOT NULL,
        ForecastDate      DATE           NOT NULL,
        HistoryDays       INT            NOT NULL,
        DataLevel         NVARCHAR(20)   NOT NULL,   -- yok | basit | tam
        RecommendedMethod NVARCHAR(30)   NULL,
        ReportJson        NVARCHAR(MAX)  NULL
    );
END
GO

IF OBJECT_ID(N'dbo.FK_ForecastRuns_Companies', N'F') IS NULL
    ALTER TABLE dbo.ForecastRuns
        ADD CONSTRAINT FK_ForecastRuns_Companies FOREIGN KEY (CompanyId) REFERENCES dbo.Companies (Id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ForecastRuns_Company_Created' AND object_id = OBJECT_ID(N'dbo.ForecastRuns'))
    CREATE INDEX IX_ForecastRuns_Company_Created ON dbo.ForecastRuns (CompanyId, CreatedDate);
GO

IF OBJECT_ID(N'dbo.SalesForecasts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SalesForecasts
    (
        Id        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SalesForecasts PRIMARY KEY,
        RunId     INT            NOT NULL,
        ProductId INT            NOT NULL,
        Method    NVARCHAR(30)   NOT NULL,
        Predicted DECIMAL(9,2)   NOT NULL
    );
END
GO

IF OBJECT_ID(N'dbo.FK_SalesForecasts_ForecastRuns', N'F') IS NULL
    ALTER TABLE dbo.SalesForecasts
        ADD CONSTRAINT FK_SalesForecasts_ForecastRuns FOREIGN KEY (RunId) REFERENCES dbo.ForecastRuns (Id) ON DELETE CASCADE;
GO

IF OBJECT_ID(N'dbo.FK_SalesForecasts_AppProducts', N'F') IS NULL
    ALTER TABLE dbo.SalesForecasts
        ADD CONSTRAINT FK_SalesForecasts_AppProducts FOREIGN KEY (ProductId) REFERENCES dbo.AppProducts (ProductId);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_SalesForecasts_RunId' AND object_id = OBJECT_ID(N'dbo.SalesForecasts'))
    CREATE INDEX IX_SalesForecasts_RunId ON dbo.SalesForecasts (RunId);
GO
