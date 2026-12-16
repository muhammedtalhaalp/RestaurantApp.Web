-- 026: Fiş yazdırma
-- AppOrderDetails.KitchenPrintedQuantity: satırın mutfak fişi basılmış adedi. Quantity - KitchenPrintedQuantity = henüz basılmamış adet.
--   Mutfak fişini otomatik basan bilgisayar (Receipt/ClaimKitchenTickets) bu farkı basar ve sütunu Quantity'ye eşitler.
--   Eski satırlar basılmış sayılır; yoksa özellik ilk açıldığında geçmiş siparişler yazıcıdan çıkar.
-- ReceiptSettings: restoranın fiş üst ve alt bilgisi (şirket başına tek satır; satır yoksa başlıkta şirket adı kullanılır).
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.AppOrderDetails', N'KitchenPrintedQuantity') IS NULL
BEGIN
    ALTER TABLE dbo.AppOrderDetails
        ADD KitchenPrintedQuantity INT NOT NULL CONSTRAINT DF_AppOrderDetails_KitchenPrinted DEFAULT (0);
    EXEC(N'UPDATE dbo.AppOrderDetails SET KitchenPrintedQuantity = Quantity;');
END
GO

IF OBJECT_ID(N'dbo.ReceiptSettings', N'U') IS NULL
    CREATE TABLE dbo.ReceiptSettings
    (
        CompanyId   INT           NOT NULL CONSTRAINT PK_ReceiptSettings PRIMARY KEY
                                  CONSTRAINT FK_ReceiptSettings_Companies REFERENCES dbo.Companies (Id),
        Title       NVARCHAR(80)  NULL,
        Address     NVARCHAR(200) NULL,
        Phone       NVARCHAR(30)  NULL,
        FooterNote  NVARCHAR(200) NULL,
        UpdatedDate DATETIME      NOT NULL
    );
GO
