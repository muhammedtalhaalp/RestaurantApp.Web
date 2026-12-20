-- 032: Restoranın kendi logosu (QR menünün açılışında ve üst çubuğunda). NULL = logo yüklenmemiş.
-- Dosya ürün fotoğraflarıyla aynı klasördedir: /Content/images/products/<guid>.<uzantı>
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.Companies', N'LogoUrl') IS NULL
    ALTER TABLE dbo.Companies ADD LogoUrl NVARCHAR(250) NULL;
GO
