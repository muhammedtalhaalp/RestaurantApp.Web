-- 027: Yazıcı programı (tools/print-agent) ve fiş yazıcıları
-- ReceiptSettings.PrintBill / PrintDelivery / PrintKitchen: işletmenin kullandığı fişler. Kapalı fişin düğmesi ve sorusu görünmez.
-- PrintAgents: yazıcı programının kurulu olduğu bilgisayarlar. TokenHash = programa verilen anahtarın SHA-256 özeti.
-- ReceiptPrinters: o bilgisayarlardaki yazıcılar ve hangi fişi basacakları. SystemName = Windows'taki adı, Label = restoranın verdiği ad.
-- PrintJobs: basılacak fişler. Status: 0 bekliyor, 1 basıldı, 2 basılamadı, 3 süresi geçti. Basılınca Content boşaltılır
--   (paket fişinde müşteri adresi vardır), eski satırlar program sorarken silinir.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.ReceiptSettings', N'PrintBill') IS NULL
    ALTER TABLE dbo.ReceiptSettings ADD PrintBill BIT NOT NULL CONSTRAINT DF_ReceiptSettings_PrintBill DEFAULT (1);
IF COL_LENGTH(N'dbo.ReceiptSettings', N'PrintDelivery') IS NULL
    ALTER TABLE dbo.ReceiptSettings ADD PrintDelivery BIT NOT NULL CONSTRAINT DF_ReceiptSettings_PrintDelivery DEFAULT (1);
IF COL_LENGTH(N'dbo.ReceiptSettings', N'PrintKitchen') IS NULL
    ALTER TABLE dbo.ReceiptSettings ADD PrintKitchen BIT NOT NULL CONSTRAINT DF_ReceiptSettings_PrintKitchen DEFAULT (1);
GO

IF OBJECT_ID(N'dbo.PrintAgents', N'U') IS NULL
    CREATE TABLE dbo.PrintAgents
    (
        AgentId      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PrintAgents PRIMARY KEY,
        CompanyId    INT           NOT NULL CONSTRAINT FK_PrintAgents_Companies REFERENCES dbo.Companies (Id),
        ComputerName NVARCHAR(100) NOT NULL,
        TokenHash    CHAR(64)      NOT NULL,
        Version      NVARCHAR(20)  NULL,
        CreatedDate  DATETIME      NOT NULL,
        LastSeenDate DATETIME      NOT NULL
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_PrintAgents_TokenHash')
    CREATE UNIQUE INDEX UX_PrintAgents_TokenHash ON dbo.PrintAgents (TokenHash);
GO

IF OBJECT_ID(N'dbo.ReceiptPrinters', N'U') IS NULL
    CREATE TABLE dbo.ReceiptPrinters
    (
        PrinterId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReceiptPrinters PRIMARY KEY,
        AgentId       INT           NOT NULL CONSTRAINT FK_ReceiptPrinters_PrintAgents REFERENCES dbo.PrintAgents (AgentId) ON DELETE CASCADE,
        CompanyId     INT           NOT NULL CONSTRAINT FK_ReceiptPrinters_Companies REFERENCES dbo.Companies (Id),
        SystemName    NVARCHAR(200) NOT NULL,
        Label         NVARCHAR(40)  NOT NULL,
        Paper         INT           NOT NULL CONSTRAINT CK_ReceiptPrinters_Paper CHECK (Paper IN (58, 80)),
        PrintBill     BIT           NOT NULL,
        PrintDelivery BIT           NOT NULL,
        PrintKitchen  BIT           NOT NULL,
        CreatedDate   DATETIME      NOT NULL,
        CONSTRAINT UX_ReceiptPrinters_Agent_Name UNIQUE (AgentId, SystemName)
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ReceiptPrinters_CompanyId')
    CREATE INDEX IX_ReceiptPrinters_CompanyId ON dbo.ReceiptPrinters (CompanyId);
GO

IF OBJECT_ID(N'dbo.PrintJobs', N'U') IS NULL
    CREATE TABLE dbo.PrintJobs
    (
        JobId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PrintJobs PRIMARY KEY,
        CompanyId   INT           NOT NULL CONSTRAINT FK_PrintJobs_Companies REFERENCES dbo.Companies (Id),
        PrinterId   INT           NOT NULL CONSTRAINT FK_PrintJobs_ReceiptPrinters REFERENCES dbo.ReceiptPrinters (PrinterId) ON DELETE CASCADE,
        Kind        NVARCHAR(10)  NOT NULL,
        Content     NVARCHAR(MAX) NULL,
        Status      INT           NOT NULL,
        Attempts    INT           NOT NULL,
        Error       NVARCHAR(200) NULL,
        CreatedDate DATETIME      NOT NULL,
        ExpiresDate DATETIME      NOT NULL,
        PrintedDate DATETIME      NULL
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PrintJobs_Printer_Status')
    CREATE INDEX IX_PrintJobs_Printer_Status ON dbo.PrintJobs (PrinterId, Status);
GO
