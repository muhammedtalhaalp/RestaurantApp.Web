-- 030: Yönetim paneli (/Panel): paket, ödeme, not, duyuru ve destek talebi
-- Companies.PlanKey: satılan paket (Helpers/ProductInfo.Plans anahtarı). Yalnız bilgidir, özellik açıp kapatmaz.
-- CompanyPayments: işletmenin LezzetPOS'a ödedikleri. Companies'e bağlı DEĞİLDİR ve adı kopyalar: işletme silinse de
--   kendi gelir kaydımız kalır.
-- CompanyNotes: yalnız panelde görünen notlar; RemindOn günü gelince "İlgilenmen gerekenler"de çıkar.
-- Announcements: işletme ekranlarının üstündeki duyuru şeridi (CompanyId NULL = bütün işletmeler).
-- SupportTickets / SupportMessages: işletmeden panele destek talebi. UserId'ye FK yoktur: kullanıcı silinebilsin.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH('dbo.Companies', 'PlanKey') IS NULL
    ALTER TABLE dbo.Companies ADD PlanKey NVARCHAR(30) NULL;
GO

IF OBJECT_ID(N'dbo.CompanyPayments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CompanyPayments
    (
        Id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CompanyPayments PRIMARY KEY,
        CompanyId    INT            NOT NULL,
        CompanyName  NVARCHAR(150)  NOT NULL,
        PaidDate     DATETIME       NOT NULL,
        Amount       DECIMAL(18,2)  NOT NULL,
        Method       NVARCHAR(20)   NOT NULL,
        PlanKey      NVARCHAR(30)   NULL,
        UsageEndsAt  DATETIME       NULL,
        Note         NVARCHAR(300)  NULL,
        CreatedDate  DATETIME       NOT NULL
    );
    CREATE INDEX IX_CompanyPayments_CompanyId ON dbo.CompanyPayments (CompanyId, PaidDate);
END
GO

IF OBJECT_ID(N'dbo.CompanyNotes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CompanyNotes
    (
        Id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CompanyNotes PRIMARY KEY,
        CompanyId    INT             NOT NULL CONSTRAINT FK_CompanyNotes_Companies REFERENCES dbo.Companies (Id),
        Text         NVARCHAR(1000)  NOT NULL,
        RemindOn     DATETIME        NULL,
        CreatedDate  DATETIME        NOT NULL
    );
    CREATE INDEX IX_CompanyNotes_CompanyId ON dbo.CompanyNotes (CompanyId);
END
GO

IF OBJECT_ID(N'dbo.Announcements', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Announcements
    (
        Id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Announcements PRIMARY KEY,
        CompanyId    INT            NULL CONSTRAINT FK_Announcements_Companies REFERENCES dbo.Companies (Id),
        Text         NVARCHAR(300)  NOT NULL,
        AdminsOnly   BIT            NOT NULL,
        EndsAt       DATETIME       NOT NULL,
        CreatedDate  DATETIME       NOT NULL
    );
END
GO

IF OBJECT_ID(N'dbo.SupportTickets', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SupportTickets
    (
        Id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SupportTickets PRIMARY KEY,
        CompanyId       INT            NOT NULL CONSTRAINT FK_SupportTickets_Companies REFERENCES dbo.Companies (Id),
        UserId          INT            NOT NULL,
        UserName        NVARCHAR(100)  NOT NULL,
        UserRole        NVARCHAR(30)   NULL,
        Subject         NVARCHAR(120)  NOT NULL,
        Status          NVARCHAR(20)   NOT NULL,   -- bekliyor | cevaplandi | kapandi
        HasUnreadReply  BIT            NOT NULL,   -- talebi açan kişi cevabı henüz görmedi
        CreatedDate     DATETIME       NOT NULL,
        UpdatedDate     DATETIME       NOT NULL
    );
    CREATE INDEX IX_SupportTickets_CompanyId ON dbo.SupportTickets (CompanyId, UserId);
END
GO

IF OBJECT_ID(N'dbo.SupportMessages', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SupportMessages
    (
        Id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SupportMessages PRIMARY KEY,
        TicketId     INT             NOT NULL CONSTRAINT FK_SupportMessages_SupportTickets REFERENCES dbo.SupportTickets (Id) ON DELETE CASCADE,
        FromPanel    BIT             NOT NULL,
        AuthorName   NVARCHAR(100)   NOT NULL,
        Text         NVARCHAR(2000)  NOT NULL,
        CreatedDate  DATETIME        NOT NULL
    );
    CREATE INDEX IX_SupportMessages_TicketId ON dbo.SupportMessages (TicketId);
END
GO
