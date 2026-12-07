-- 021: Kategorilerin elle sıralanması
-- AppCategories.SortOrder: şirket içinde kategorinin sırası (küçük olan önce). Menü Yönetimi > Kategoriler'den
-- sürükleyerek değiştirilir (CategoryController.Reorder). POS, QR menü, mobil uygulama ve reçeteler bu sırayı kullanır.
-- Mevcut kategoriler eklenme sırasıyla (CategoryId) numaralanır; yani ilk çalıştırmada görünen sıra değişmez.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.AppCategories', N'SortOrder') IS NULL
    ALTER TABLE dbo.AppCategories
        ADD SortOrder INT NOT NULL CONSTRAINT DF_AppCategories_SortOrder DEFAULT (0);
GO

-- Hiç sıralanmamış (hepsi 0) şirketlerin kategorilerini eklenme sırasıyla numarala
;WITH unsorted AS (
    SELECT CompanyId FROM dbo.AppCategories GROUP BY CompanyId HAVING MAX(SortOrder) = 0
), numbered AS (
    SELECT c.CategoryId, ROW_NUMBER() OVER (PARTITION BY c.CompanyId ORDER BY c.CategoryId) AS rn
    FROM dbo.AppCategories c
    WHERE EXISTS (SELECT 1 FROM unsorted u WHERE u.CompanyId = c.CompanyId OR (u.CompanyId IS NULL AND c.CompanyId IS NULL))
)
UPDATE c SET SortOrder = n.rn
FROM dbo.AppCategories c JOIN numbered n ON n.CategoryId = c.CategoryId;
GO
