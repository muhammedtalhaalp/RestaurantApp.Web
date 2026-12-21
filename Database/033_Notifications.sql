-- 033: Bildirim geçmişi (mobil uygulamanın Bildirimler ekranı, NTF-03/04).
-- Helpers/PushNotifier telefona gönderdiği her bildirimi buraya da yazar; telefon kapalıyken ya da Firebase anahtarı
-- yokken de kayıt düşer. Kullanıcı yalnız kendi satırlarını görür (NotificationController).
-- OrderId'ye FK yoktur: demo siparişleri silinebilsin; açılırken sipariş yoksa uygulama sade bir mesaj verir.
-- 30 günden eski satırlar yeni bildirim yazılırken silinir.
-- Tekrar çalıştırılabilir. sqlcmd ile -I parametresiyle çalıştırın.

SET QUOTED_IDENTIFIER ON;
GO

USE RestaurantAppDB;
GO

IF OBJECT_ID(N'dbo.Notifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Notifications
    (
        Id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Notifications PRIMARY KEY,
        CompanyId    INT            NOT NULL CONSTRAINT FK_Notifications_Companies REFERENCES dbo.Companies (Id),
        UserId       INT            NOT NULL CONSTRAINT FK_Notifications_AppUsers REFERENCES dbo.AppUsers (UserId) ON DELETE CASCADE,
        Type         NVARCHAR(30)   NOT NULL,
        Title        NVARCHAR(100)  NOT NULL,
        Body         NVARCHAR(300)  NOT NULL,
        OrderId      INT            NULL,
        IsRead       BIT            NOT NULL CONSTRAINT DF_Notifications_IsRead DEFAULT (0),
        CreatedDate  DATETIME       NOT NULL CONSTRAINT DF_Notifications_CreatedDate DEFAULT (GETDATE()),
        ReadDate     DATETIME       NULL
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Notifications_UserId' AND object_id = OBJECT_ID(N'dbo.Notifications'))
    CREATE INDEX IX_Notifications_UserId ON dbo.Notifications (UserId, IsRead, CreatedDate DESC);
GO
