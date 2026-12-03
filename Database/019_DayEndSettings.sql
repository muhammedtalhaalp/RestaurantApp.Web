-- Gün sonu ne zaman alınır? (Gün Sonu sayfası, yalnızca yönetici değiştirir)
--   DayEndMode = 'elle'  : gün, kasa kapatıldığı anda biter; rapor önceki kapanıştan bu kapanışa kadardır.
--   DayEndMode = 'sabit' : her gün DayEndMinutes saatinde (gece yarısından dakika; 1320 = 22:00) biter.
--                          12:00 ve öncesi bir saat (ör. 02:00) gecenin devamı sayılır: 3 Aralık = 3 Ara 02:00 – 4 Ara 02:00.
--                          Sonrası (ör. 22:00): 3 Aralık = 2 Ara 22:00 – 3 Ara 22:00.
-- Her kapanış kapsadığı zaman aralığını (PeriodStart, PeriodEnd) saklar.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.Companies', N'DayEndMode') IS NULL
    ALTER TABLE dbo.Companies ADD DayEndMode NVARCHAR(10) NOT NULL CONSTRAINT DF_Companies_DayEndMode DEFAULT (N'elle');
GO
IF COL_LENGTH(N'dbo.Companies', N'DayEndMinutes') IS NULL
    ALTER TABLE dbo.Companies ADD DayEndMinutes INT NOT NULL CONSTRAINT DF_Companies_DayEndMinutes DEFAULT (0);
GO
IF COL_LENGTH(N'dbo.DailyClosings', N'PeriodStart') IS NULL
    ALTER TABLE dbo.DailyClosings ADD PeriodStart DATETIME NULL;
GO
IF COL_LENGTH(N'dbo.DailyClosings', N'PeriodEnd') IS NULL
    ALTER TABLE dbo.DailyClosings ADD PeriodEnd DATETIME NULL;
GO
