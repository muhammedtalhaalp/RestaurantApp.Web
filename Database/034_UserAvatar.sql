-- 034: Kullanıcının seçtiği profil avatarı (mobil uygulama; resimler uygulamanın içindedir: a01 … a30).
-- NULL = avatar seçilmemiş, adın baş harfleri gösterilir.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.AppUsers', N'AvatarKey') IS NULL
    ALTER TABLE dbo.AppUsers ADD AvatarKey NVARCHAR(10) NULL;
GO
