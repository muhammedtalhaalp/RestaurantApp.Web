-- 023: Adetle satılan kategoriler (içecekler, paketli ürünler)
-- AppCategories.SoldByPiece = 1 olan kategorinin ürünleri mutfakta hazırlanmaz, tane olarak satılır:
--  * "en çok satan" listelerine (Ciro ve Grafikler, Mutfak Performansı, QR menü "Popüler") girmez,
--  * porsiyon sayılarına (Mutfak Performansı "Çıkan Porsiyon", maliyetteki aylık porsiyon, satış tahmini toplamı) eklenmez,
--  * satış tahmininde "adet" olarak gösterilir.
-- Menü Yönetimi > Kategoriler'den değiştirilir (CategoryController.SetSoldByPiece). Mevcut kategorilerden adında
-- "içecek" geçenler işaretlenir. Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.AppCategories', N'SoldByPiece') IS NULL
BEGIN
    ALTER TABLE dbo.AppCategories
        ADD SoldByPiece BIT NOT NULL CONSTRAINT DF_AppCategories_SoldByPiece DEFAULT (0);

    EXEC (N'UPDATE dbo.AppCategories SET SoldByPiece = 1
            WHERE CategoryName LIKE N''%içecek%'' OR CategoryName LIKE N''%İçecek%'' OR CategoryName LIKE N''%icecek%''');
END
GO
