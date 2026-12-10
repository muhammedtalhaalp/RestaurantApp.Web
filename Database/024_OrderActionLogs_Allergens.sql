-- 024: İşlem kaydı (ikram, indirim, iade, silinen ürün, sipariş iptali) ve ürün alerjenleri
-- OrderActionLogs: adisyonun tutarını düşüren her işlemi kimin, ne zaman, neden yaptığını tutar (Helpers/ActionLog).
--   Gün Sonu sayfasında gösterilir; uygulamada silinemez. Masadaki indirim toplamı da buradan okunur.
-- AppProducts.Allergens: virgülle ayrılmış alerjen anahtarları (Helpers/Allergens). NULL = henüz kontrol edilmedi,
--   boş metin = kontrol edildi, alerjen yok.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF OBJECT_ID(N'dbo.OrderActionLogs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrderActionLogs
    (
        Id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_OrderActionLogs PRIMARY KEY,
        CompanyId      INT            NOT NULL CONSTRAINT FK_OrderActionLogs_Companies REFERENCES dbo.Companies (Id),
        OrderId        INT            NOT NULL,
        OrderDetailId  INT            NULL,
        Kind           NVARCHAR(30)   NOT NULL,
        Place          NVARCHAR(60)   NULL,
        ProductName    NVARCHAR(150)  NULL,
        Quantity       INT            NOT NULL,
        UnitPrice      DECIMAL(18, 2) NOT NULL,
        Amount         DECIMAL(18, 2) NOT NULL,
        Reason         NVARCHAR(250)  NULL,
        UserId         INT            NOT NULL,
        UserName       NVARCHAR(100)  NOT NULL,
        CreatedDate    DATETIME       NOT NULL,
        IsUndone       BIT            NOT NULL CONSTRAINT DF_OrderActionLogs_IsUndone DEFAULT (0)
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_OrderActionLogs_Company_Date' AND object_id = OBJECT_ID(N'dbo.OrderActionLogs'))
    CREATE INDEX IX_OrderActionLogs_Company_Date ON dbo.OrderActionLogs (CompanyId, CreatedDate);
GO

IF COL_LENGTH(N'dbo.AppProducts', N'Allergens') IS NULL
    ALTER TABLE dbo.AppProducts ADD Allergens NVARCHAR(200) NULL;
GO
