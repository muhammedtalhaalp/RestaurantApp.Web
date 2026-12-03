-- Personel hesabı yönetici tarafından 6 haneli geçici şifreyle açılır. Bu işaret 1 iken kullanıcı ilk girişte
-- kendi şifresini belirlemeden başka sayfaya geçemez (JwtAuthorizeAttribute + Auth/SetPassword).
-- Mevcut hesaplar 0 ile başlar (etkilenmez). Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF COL_LENGTH(N'dbo.AppUsers', N'MustChangePassword') IS NULL
    ALTER TABLE dbo.AppUsers ADD MustChangePassword BIT NOT NULL
        CONSTRAINT DF_AppUsers_MustChangePassword DEFAULT (0);
GO
