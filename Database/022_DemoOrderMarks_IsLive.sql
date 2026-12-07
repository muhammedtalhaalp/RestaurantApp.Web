-- 022: Demo siparişler gün içinde canlı yazılır (tools/demo-orders)
-- DemoOrderMarks.IsLive = 1: sipariş henüz bitmedi; açıldığı saatte "Hazırlanıyor" olarak yazıldı ve sonraki çalışmalarda
-- planına göre ilerletiliyor (Hazır, Servis Edildi, Yolda...). Bitince son hâline getirilir ve 0 olur.
-- Uygulama bu tabloyu kullanmaz. Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.DemoOrderMarks', N'IsLive') IS NULL
    ALTER TABLE dbo.DemoOrderMarks
        ADD IsLive BIT NOT NULL CONSTRAINT DF_DemoOrderMarks_IsLive DEFAULT (0);
GO
