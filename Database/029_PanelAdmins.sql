-- 029: Sistem yönetim paneli (/Panel) hesapları
-- PanelAdmins: LezzetPOS'u işleten kişinin hesabı. İşletme kullanıcılarından (AppUsers) bilerek ayrıdır: "Admin" rolü
--   her işletmenin kendi yöneticisidir. Kimlerin girebileceğini Secrets.config'teki PanelAdminEmails belirler; buradaki
--   satır yalnız o adresin şifresini tutar ve ilk girişte e-posta koduyla kendiliğinden oluşur.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF OBJECT_ID(N'dbo.PanelAdmins', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PanelAdmins
    (
        Id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PanelAdmins PRIMARY KEY,
        Email          NVARCHAR(150)  NOT NULL CONSTRAINT UQ_PanelAdmins_Email UNIQUE,
        PasswordHash   NVARCHAR(250)  NOT NULL,
        CreatedDate    DATETIME       NOT NULL,
        LastLoginDate  DATETIME       NULL
    );
END
GO
