-- Gün sonu kasa kapanışı (Gün Sonu sayfası, DailyReportController).
-- Rapor her gün için siparişlerden canlı hesaplanır; bu tablo yalnızca "Günü kapat" ile kaydedilen kasa sayımını
-- ve o anki rakamların fotoğrafını (snapshot) tutar. Böylece sonradan değişen siparişler eski kapanışı bozmaz,
-- rapor "kapanıştan sonra değişti" uyarısı verebilir. Her işletme için gün başına tek kayıt.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF OBJECT_ID(N'dbo.DailyClosings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DailyClosings
    (
        Id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyClosings PRIMARY KEY,
        CompanyId       INT            NOT NULL CONSTRAINT FK_DailyClosings_Companies REFERENCES dbo.Companies (Id),
        BusinessDate    DATE           NOT NULL,
        OpeningCash     DECIMAL(18, 2) NOT NULL,   -- günün başında kasada bırakılan para (bozuk para)
        ExpectedCash    DECIMAL(18, 2) NOT NULL,   -- açılış + gün içinde kasaya giren nakit (kapanış anında)
        CountedCash     DECIMAL(18, 2) NOT NULL,   -- kasiyerin saydığı nakit
        Difference      DECIMAL(18, 2) NOT NULL,   -- sayılan - beklenen (eksi = kasa açığı)
        GrossSales      DECIMAL(18, 2) NOT NULL,
        CashTotal       DECIMAL(18, 2) NOT NULL,
        CardTotal       DECIMAL(18, 2) NOT NULL,
        MealCardTotal   DECIMAL(18, 2) NOT NULL,
        OnlineTotal     DECIMAL(18, 2) NOT NULL,
        OrderCount      INT            NOT NULL,
        Note            NVARCHAR(500)  NULL,
        ClosedByUserId  INT            NOT NULL,
        ClosedByName    NVARCHAR(100)  NOT NULL,
        ClosedAt        DATETIME       NOT NULL,
        UpdatedAt       DATETIME       NULL
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_DailyClosings_Company_Date' AND object_id = OBJECT_ID(N'dbo.DailyClosings'))
    CREATE UNIQUE INDEX UX_DailyClosings_Company_Date ON dbo.DailyClosings (CompanyId, BusinessDate);
GO
