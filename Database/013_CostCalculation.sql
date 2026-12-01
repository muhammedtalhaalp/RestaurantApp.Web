-- Maliyet Hesaplama modülü (Admin > Maliyet Hesaplama).
-- CostIngredients : malzemeler ve alış fiyatları (kg / lt / adet başına), fire oranı.
-- CostRecipes     : maliyet kartları (bir ürünün porsiyon maliyeti). ProductId doluysa menüdeki ürüne bağlıdır.
-- CostRecipeItems : kartın malzemeleri; Quantity g / ml / adet cinsindendir.
-- CostExpenses    : aylık sabit giderler (kira, elektrik, su, doğalgaz, personel...).
-- CostSettings    : şirket başına KDV, varsayılan kâr oranı ve elle girilen aylık porsiyon sayısı.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF OBJECT_ID(N'dbo.CostIngredients', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CostIngredients
    (
        Id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CostIngredients PRIMARY KEY,
        CompanyId    INT            NOT NULL,
        Name         NVARCHAR(100)  NOT NULL,
        Unit         NVARCHAR(10)   NOT NULL,
        UnitPrice    DECIMAL(18,2)  NOT NULL,
        WastePercent DECIMAL(5,2)   NOT NULL CONSTRAINT DF_CostIngredients_WastePercent DEFAULT (0),
        UpdatedDate  DATETIME       NOT NULL
    );
END
GO

IF OBJECT_ID(N'dbo.FK_CostIngredients_Companies', N'F') IS NULL
    ALTER TABLE dbo.CostIngredients
        ADD CONSTRAINT FK_CostIngredients_Companies FOREIGN KEY (CompanyId) REFERENCES dbo.Companies (Id);
GO

IF OBJECT_ID(N'dbo.CostRecipes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CostRecipes
    (
        Id            INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CostRecipes PRIMARY KEY,
        CompanyId     INT            NOT NULL,
        Name          NVARCHAR(150)  NOT NULL,
        ProductId     INT            NULL,
        Yield         INT            NOT NULL CONSTRAINT DF_CostRecipes_Yield DEFAULT (1),
        ProfitPercent DECIMAL(5,2)   NULL,
        UpdatedDate   DATETIME       NOT NULL
    );
END
GO

IF OBJECT_ID(N'dbo.FK_CostRecipes_Companies', N'F') IS NULL
    ALTER TABLE dbo.CostRecipes
        ADD CONSTRAINT FK_CostRecipes_Companies FOREIGN KEY (CompanyId) REFERENCES dbo.Companies (Id);
GO

IF OBJECT_ID(N'dbo.FK_CostRecipes_AppProducts', N'F') IS NULL
    ALTER TABLE dbo.CostRecipes
        ADD CONSTRAINT FK_CostRecipes_AppProducts FOREIGN KEY (ProductId) REFERENCES dbo.AppProducts (ProductId);
GO

IF OBJECT_ID(N'dbo.CostRecipeItems', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CostRecipeItems
    (
        Id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CostRecipeItems PRIMARY KEY,
        RecipeId     INT            NOT NULL,
        IngredientId INT            NOT NULL,
        Quantity     DECIMAL(18,3)  NOT NULL
    );
END
GO

IF OBJECT_ID(N'dbo.FK_CostRecipeItems_CostRecipes', N'F') IS NULL
    ALTER TABLE dbo.CostRecipeItems
        ADD CONSTRAINT FK_CostRecipeItems_CostRecipes FOREIGN KEY (RecipeId) REFERENCES dbo.CostRecipes (Id) ON DELETE CASCADE;
GO

IF OBJECT_ID(N'dbo.FK_CostRecipeItems_CostIngredients', N'F') IS NULL
    ALTER TABLE dbo.CostRecipeItems
        ADD CONSTRAINT FK_CostRecipeItems_CostIngredients FOREIGN KEY (IngredientId) REFERENCES dbo.CostIngredients (Id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CostRecipeItems_RecipeId' AND object_id = OBJECT_ID(N'dbo.CostRecipeItems'))
    CREATE INDEX IX_CostRecipeItems_RecipeId ON dbo.CostRecipeItems (RecipeId);
GO

IF OBJECT_ID(N'dbo.CostExpenses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CostExpenses
    (
        Id            INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CostExpenses PRIMARY KEY,
        CompanyId     INT            NOT NULL,
        Name          NVARCHAR(100)  NOT NULL,
        MonthlyAmount DECIMAL(18,2)  NOT NULL,
        SortOrder     INT            NOT NULL CONSTRAINT DF_CostExpenses_SortOrder DEFAULT (0)
    );
END
GO

IF OBJECT_ID(N'dbo.FK_CostExpenses_Companies', N'F') IS NULL
    ALTER TABLE dbo.CostExpenses
        ADD CONSTRAINT FK_CostExpenses_Companies FOREIGN KEY (CompanyId) REFERENCES dbo.Companies (Id);
GO

IF OBJECT_ID(N'dbo.CostSettings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CostSettings
    (
        CompanyId            INT           NOT NULL CONSTRAINT PK_CostSettings PRIMARY KEY,
        MonthlyPortions      INT           NULL,
        DefaultProfitPercent DECIMAL(5,2)  NOT NULL CONSTRAINT DF_CostSettings_Profit DEFAULT (25),
        VatPercent           DECIMAL(5,2)  NOT NULL CONSTRAINT DF_CostSettings_Vat DEFAULT (10),
        UpdatedDate          DATETIME      NOT NULL
    );
END
GO

IF OBJECT_ID(N'dbo.FK_CostSettings_Companies', N'F') IS NULL
    ALTER TABLE dbo.CostSettings
        ADD CONSTRAINT FK_CostSettings_Companies FOREIGN KEY (CompanyId) REFERENCES dbo.Companies (Id);
GO
