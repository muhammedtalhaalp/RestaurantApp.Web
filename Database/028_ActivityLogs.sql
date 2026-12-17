-- 028: Sistem kayıtları (Helpers/ActivityLog; yalnız sistem yönetim panelinde görünür, /Panel/Logs)
-- ActivityLogs: giriş, sipariş, ödeme, mutfak, menü, personel ve ayar işlemlerini kimin, ne zaman, hangi cihazdan
--   yaptığını ve oluşan hataları tutar. CompanyId boşsa işletmesi bilinmeyen kayıttır (ör. kayıtlı olmayan hesapla giriş). Uygulamada değiştirilemez ve silinemez. Kullanıcı silinse de kayıt kalsın diye ad ve rol kopyalanır,
--   UserId'ye yabancı anahtar konmaz. Adisyonu düşüren işlemler ayrıca OrderActionLogs'ta da durur (indirim hesabı oradan okunur).
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF OBJECT_ID(N'dbo.ActivityLogs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ActivityLogs
    (
        Id           BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ActivityLogs PRIMARY KEY,
        CompanyId    INT            NULL CONSTRAINT FK_ActivityLogs_Companies REFERENCES dbo.Companies (Id),
        UserId       INT            NULL,
        UserName     NVARCHAR(100)  NOT NULL,
        UserRole     NVARCHAR(30)   NULL,
        Category     NVARCHAR(20)   NOT NULL,
        Action       NVARCHAR(80)   NOT NULL,
        Place        NVARCHAR(60)   NULL,
        OrderId      INT            NULL,
        Detail       NVARCHAR(600)  NULL,
        Amount       DECIMAL(18, 2) NULL,
        IsAlert      BIT            NOT NULL CONSTRAINT DF_ActivityLogs_IsAlert DEFAULT (0),
        Device       NVARCHAR(60)   NULL,
        IpAddress    NVARCHAR(45)   NULL,
        CreatedDate  DATETIME       NOT NULL
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ActivityLogs_Company_Date' AND object_id = OBJECT_ID(N'dbo.ActivityLogs'))
    CREATE INDEX IX_ActivityLogs_Company_Date ON dbo.ActivityLogs (CompanyId, CreatedDate);
GO

-- Bütün işletmeler bir arada, tarihe göre
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ActivityLogs_Date' AND object_id = OBJECT_ID(N'dbo.ActivityLogs'))
    CREATE INDEX IX_ActivityLogs_Date ON dbo.ActivityLogs (CreatedDate);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ActivityLogs_OrderId' AND object_id = OBJECT_ID(N'dbo.ActivityLogs'))
    CREATE INDEX IX_ActivityLogs_OrderId ON dbo.ActivityLogs (OrderId) WHERE OrderId IS NOT NULL;
GO
