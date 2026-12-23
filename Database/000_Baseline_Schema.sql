-- 000: Boş bir SQL Server'a LezzetPOS veritabanını sıfırdan kurar (yeni sunucu, canlıya alma).
-- Tabloların bugünkü hâlidir; bu betikten sonra diğer numaralı betikleri çalıştırmaya gerek yoktur,
-- çalıştırılırsa da hepsi "zaten var" diyerek hiçbir şey değiştirmez.
-- DemoOrderMarks bilerek yoktur: yalnız geliştirme bilgisayarındaki demo sipariş aracının tablosudur (015, 022).
-- Bu dosya elle düzenlenmez: tools/db-schema/semayi-yaz.ps1 geliştirme veritabanından üretir.
-- Tekrar çalıştırılabilir. Çalıştırma: sqlcmd -S .\SQLEXPRESS -E -I -i Database/000_Baseline_Schema.sql

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF DB_ID(N'RestaurantAppDB') IS NULL
    CREATE DATABASE RestaurantAppDB COLLATE Turkish_CI_AS;   -- Türkçe sıralama ve karşılaştırma (İptal, Şef…)
GO

USE RestaurantAppDB;
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ActivityLogs]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[ActivityLogs](
	[Id] [bigint] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NULL,
	[UserId] [int] NULL,
	[UserName] [nvarchar](100) NOT NULL,
	[UserRole] [nvarchar](30) NULL,
	[Category] [nvarchar](20) NOT NULL,
	[Action] [nvarchar](80) NOT NULL,
	[Place] [nvarchar](60) NULL,
	[OrderId] [int] NULL,
	[Detail] [nvarchar](600) NULL,
	[Amount] [decimal](18, 2) NULL,
	[IsAlert] [bit] NOT NULL,
	[Device] [nvarchar](60) NULL,
	[IpAddress] [nvarchar](45) NULL,
	[CreatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_ActivityLogs] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_ActivityLogs_IsAlert]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[ActivityLogs] ADD  CONSTRAINT [DF_ActivityLogs_IsAlert]  DEFAULT ((0)) FOR [IsAlert]
END

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[ActivityLogs]') AND name = N'IX_ActivityLogs_Company_Date')
CREATE NONCLUSTERED INDEX [IX_ActivityLogs_Company_Date] ON [dbo].[ActivityLogs]
(
	[CompanyId] ASC,
	[CreatedDate] ASC
)
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[ActivityLogs]') AND name = N'IX_ActivityLogs_Date')
CREATE NONCLUSTERED INDEX [IX_ActivityLogs_Date] ON [dbo].[ActivityLogs]
(
	[CreatedDate] ASC
)
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[ActivityLogs]') AND name = N'IX_ActivityLogs_OrderId')
CREATE NONCLUSTERED INDEX [IX_ActivityLogs_OrderId] ON [dbo].[ActivityLogs]
(
	[OrderId] ASC
)
WHERE ([OrderId] IS NOT NULL)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[Announcements]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[Announcements](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NULL,
	[Text] [nvarchar](300) NOT NULL,
	[AdminsOnly] [bit] NOT NULL,
	[EndsAt] [datetime] NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_Announcements] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AppCategories]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[AppCategories](
	[CategoryId] [int] IDENTITY(1,1) NOT NULL,
	[CategoryName] [nvarchar](100) NOT NULL,
	[IsActive] [bit] NOT NULL,
	[CompanyId] [int] NULL,
	[SortOrder] [int] NOT NULL,
	[SoldByPiece] [bit] NOT NULL,
PRIMARY KEY CLUSTERED 
(
	[CategoryId] ASC
)
)
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppCategories]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppCategories]'), N'IsActive', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppCategories] ADD DEFAULT ((1)) FOR [IsActive]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_AppCategories_SortOrder]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[AppCategories] ADD  CONSTRAINT [DF_AppCategories_SortOrder]  DEFAULT ((0)) FOR [SortOrder]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_AppCategories_SoldByPiece]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[AppCategories] ADD  CONSTRAINT [DF_AppCategories_SoldByPiece]  DEFAULT ((0)) FOR [SoldByPiece]
END

GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AppOrderDetails]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[AppOrderDetails](
	[OrderDetailId] [int] IDENTITY(1,1) NOT NULL,
	[OrderId] [int] NOT NULL,
	[ProductId] [int] NOT NULL,
	[Quantity] [int] NOT NULL,
	[UnitPrice] [decimal](18, 2) NOT NULL,
	[IsReturned] [bit] NOT NULL,
	[ReturnReason] [nvarchar](500) NULL,
	[PaidQuantity] [int] NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
	[KitchenPrintedQuantity] [int] NOT NULL,
PRIMARY KEY CLUSTERED 
(
	[OrderDetailId] ASC
)
)
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppOrderDetails]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppOrderDetails]'), N'IsReturned', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppOrderDetails] ADD DEFAULT ((0)) FOR [IsReturned]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_AppOrderDetails_PaidQuantity]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[AppOrderDetails] ADD  CONSTRAINT [DF_AppOrderDetails_PaidQuantity]  DEFAULT ((0)) FOR [PaidQuantity]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_AppOrderDetails_CreatedDate]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[AppOrderDetails] ADD  CONSTRAINT [DF_AppOrderDetails_CreatedDate]  DEFAULT (getdate()) FOR [CreatedDate]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_AppOrderDetails_KitchenPrinted]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[AppOrderDetails] ADD  CONSTRAINT [DF_AppOrderDetails_KitchenPrinted]  DEFAULT ((0)) FOR [KitchenPrintedQuantity]
END

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[AppOrderDetails]') AND name = N'IX_AppOrderDetails_OrderId')
CREATE NONCLUSTERED INDEX [IX_AppOrderDetails_OrderId] ON [dbo].[AppOrderDetails]
(
	[OrderId] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AppOrders]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[AppOrders](
	[OrderId] [int] IDENTITY(1,1) NOT NULL,
	[UserId] [int] NOT NULL,
	[TableId] [int] NULL,
	[OrderType] [nvarchar](20) NOT NULL,
	[Status] [nvarchar](20) NOT NULL,
	[TotalAmount] [decimal](18, 2) NOT NULL,
	[DeliveryAddress] [nvarchar](500) NULL,
	[Latitude] [decimal](9, 6) NULL,
	[Longitude] [decimal](9, 6) NULL,
	[CreatedDate] [datetime] NOT NULL,
	[OrderNote] [nvarchar](500) NULL,
	[DeliveredDate] [datetime] NULL,
	[CompletedDate] [datetime] NULL,
	[CashAmount] [decimal](18, 2) NULL,
	[CreditCardAmount] [decimal](18, 2) NULL,
	[MealCardAmount] [decimal](18, 2) NULL,
	[PaymentType] [nvarchar](50) NULL,
	[IsPriority] [bit] NOT NULL,
	[CompanyId] [int] NOT NULL,
	[OrderChannel] [nvarchar](30) NULL,
	[CustomerName] [nvarchar](100) NULL,
	[CustomerPhone] [nvarchar](30) NULL,
	[ExternalOrderNo] [nvarchar](50) NULL,
	[DeliveryPaymentPlan] [nvarchar](20) NULL,
	[OnlineAmount] [decimal](18, 2) NULL,
	[ChangeFor] [decimal](18, 2) NULL,
	[OutForDeliveryDate] [datetime] NULL,
	[CancelReason] [nvarchar](250) NULL,
	[CourierId] [int] NULL,
	[CourierAssignedDate] [datetime] NULL,
	[CourierSettledDate] [datetime] NULL,
	[CommissionRate] [decimal](5, 2) NULL,
	[ReadyDate] [datetime] NULL,
PRIMARY KEY CLUSTERED 
(
	[OrderId] ASC
)
)
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppOrders]'), N'Status', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppOrders] ADD DEFAULT ('Bekliyor') FOR [Status]
END

GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppOrders]'), N'TotalAmount', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppOrders] ADD DEFAULT ((0)) FOR [TotalAmount]
END

GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppOrders]'), N'CreatedDate', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppOrders] ADD DEFAULT (getdate()) FOR [CreatedDate]
END

GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppOrders]'), N'IsPriority', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppOrders] ADD DEFAULT ((0)) FOR [IsPriority]
END

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[AppOrders]') AND name = N'IX_AppOrders_CompanyId_CreatedDate')
CREATE NONCLUSTERED INDEX [IX_AppOrders_CompanyId_CreatedDate] ON [dbo].[AppOrders]
(
	[CompanyId] ASC,
	[CreatedDate] ASC
)
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[AppOrders]') AND name = N'IX_AppOrders_CourierId')
CREATE NONCLUSTERED INDEX [IX_AppOrders_CourierId] ON [dbo].[AppOrders]
(
	[CourierId] ASC
)
WHERE ([CourierId] IS NOT NULL)
GO
SET ANSI_PADDING ON

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[AppOrders]') AND name = N'IX_AppOrders_TableId_Status')
CREATE NONCLUSTERED INDEX [IX_AppOrders_TableId_Status] ON [dbo].[AppOrders]
(
	[TableId] ASC,
	[Status] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AppProducts]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[AppProducts](
	[ProductId] [int] IDENTITY(1,1) NOT NULL,
	[CategoryId] [int] NOT NULL,
	[ProductName] [nvarchar](100) NOT NULL,
	[Price] [decimal](18, 2) NOT NULL,
	[ImageUrl] [nvarchar](250) NULL,
	[IsActive] [bit] NOT NULL,
	[CompanyId] [int] NULL,
	[IsAvailable] [bit] NOT NULL,
	[Description] [nvarchar](max) NULL,
	[Allergens] [nvarchar](200) NULL,
	[Ingredients] [nvarchar](1000) NULL,
PRIMARY KEY CLUSTERED 
(
	[ProductId] ASC
)
) TEXTIMAGE_ON [PRIMARY]
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppProducts]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppProducts]'), N'IsActive', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppProducts] ADD DEFAULT ((1)) FOR [IsActive]
END

GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppProducts]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppProducts]'), N'IsAvailable', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppProducts] ADD DEFAULT ((1)) FOR [IsAvailable]
END

GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AppTables]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[AppTables](
	[TableId] [int] IDENTITY(1,1) NOT NULL,
	[TableNumber] [nvarchar](20) NOT NULL,
	[Status] [nvarchar](20) NOT NULL,
	[IsActive] [bit] NOT NULL,
	[Section] [nvarchar](50) NULL,
	[Shape] [nvarchar](20) NULL,
	[PosX] [int] NULL,
	[PosY] [int] NULL,
	[Width] [int] NULL,
	[Height] [int] NULL,
	[CompanyId] [int] NOT NULL,
	[CameraStatus] [nvarchar](20) NULL,
	[CameraStatusDate] [datetime] NULL,
PRIMARY KEY CLUSTERED 
(
	[TableId] ASC
)
)
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppTables]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppTables]'), N'Status', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppTables] ADD DEFAULT ('Bos') FOR [Status]
END

GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppTables]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppTables]'), N'IsActive', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppTables] ADD DEFAULT ((1)) FOR [IsActive]
END

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[AppTables]') AND name = N'IX_AppTables_CompanyId')
CREATE NONCLUSTERED INDEX [IX_AppTables_CompanyId] ON [dbo].[AppTables]
(
	[CompanyId] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AppUsers]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[AppUsers](
	[UserId] [int] IDENTITY(1,1) NOT NULL,
	[CompanyName] [nvarchar](150) NOT NULL,
	[FullName] [nvarchar](100) NOT NULL,
	[Username] [nvarchar](50) NOT NULL,
	[Email] [nvarchar](150) NOT NULL,
	[PasswordHash] [nvarchar](250) NOT NULL,
	[Role] [nvarchar](20) NOT NULL,
	[IsActive] [bit] NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
	[CompanyId] [int] NOT NULL,
	[MustChangePassword] [bit] NOT NULL,
	[AvatarKey] [nvarchar](10) NULL,
PRIMARY KEY CLUSTERED 
(
	[UserId] ASC
)
)
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppUsers]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppUsers]'), N'IsActive', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppUsers] ADD DEFAULT ((1)) FOR [IsActive]
END

GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[AppUsers]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[AppUsers]'), N'CreatedDate', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[AppUsers] ADD DEFAULT (getdate()) FOR [CreatedDate]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_AppUsers_MustChangePassword]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[AppUsers] ADD  CONSTRAINT [DF_AppUsers_MustChangePassword]  DEFAULT ((0)) FOR [MustChangePassword]
END

GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ChannelSettings]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[ChannelSettings](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[Channel] [nvarchar](30) NOT NULL,
	[CommissionRate] [decimal](5, 2) NOT NULL,
	[UpdatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_ChannelSettings] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
),
 CONSTRAINT [UQ_ChannelSettings_Company_Channel] UNIQUE NONCLUSTERED 
(
	[CompanyId] ASC,
	[Channel] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_ChannelSettings_CommissionRate]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[ChannelSettings] ADD  CONSTRAINT [DF_ChannelSettings_CommissionRate]  DEFAULT ((0)) FOR [CommissionRate]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_ChannelSettings_UpdatedDate]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[ChannelSettings] ADD  CONSTRAINT [DF_ChannelSettings_UpdatedDate]  DEFAULT (getdate()) FOR [UpdatedDate]
END

GO
IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE object_id = OBJECT_ID(N'[dbo].[CK_ChannelSettings_CommissionRate]') AND parent_object_id = OBJECT_ID(N'[dbo].[ChannelSettings]'))
ALTER TABLE [dbo].[ChannelSettings]  WITH CHECK ADD  CONSTRAINT [CK_ChannelSettings_CommissionRate] CHECK  (([CommissionRate]>=(0) AND [CommissionRate]<=(100)))
GO
IF  EXISTS (SELECT * FROM sys.check_constraints WHERE object_id = OBJECT_ID(N'[dbo].[CK_ChannelSettings_CommissionRate]') AND parent_object_id = OBJECT_ID(N'[dbo].[ChannelSettings]'))
ALTER TABLE [dbo].[ChannelSettings] CHECK CONSTRAINT [CK_ChannelSettings_CommissionRate]
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[Companies]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[Companies](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[Name] [nvarchar](100) NOT NULL,
	[CreatedDate] [datetime] NULL,
	[TrialEndsAt] [datetime] NULL,
	[DayEndMode] [nvarchar](10) NOT NULL,
	[DayEndMinutes] [int] NOT NULL,
	[PlanKey] [nvarchar](30) NULL,
	[LogoUrl] [nvarchar](250) NULL,
PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[Companies]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[Companies]'), N'CreatedDate', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[Companies] ADD DEFAULT (getdate()) FOR [CreatedDate]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_Companies_DayEndMode]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[Companies] ADD  CONSTRAINT [DF_Companies_DayEndMode]  DEFAULT (N'elle') FOR [DayEndMode]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_Companies_DayEndMinutes]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[Companies] ADD  CONSTRAINT [DF_Companies_DayEndMinutes]  DEFAULT ((0)) FOR [DayEndMinutes]
END

GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[CompanyNotes]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[CompanyNotes](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[Text] [nvarchar](1000) NOT NULL,
	[RemindOn] [datetime] NULL,
	[CreatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_CompanyNotes] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[CompanyNotes]') AND name = N'IX_CompanyNotes_CompanyId')
CREATE NONCLUSTERED INDEX [IX_CompanyNotes_CompanyId] ON [dbo].[CompanyNotes]
(
	[CompanyId] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[CompanyPayments]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[CompanyPayments](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[CompanyName] [nvarchar](150) NOT NULL,
	[PaidDate] [datetime] NOT NULL,
	[Amount] [decimal](18, 2) NOT NULL,
	[Method] [nvarchar](20) NOT NULL,
	[PlanKey] [nvarchar](30) NULL,
	[UsageEndsAt] [datetime] NULL,
	[Note] [nvarchar](300) NULL,
	[CreatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_CompanyPayments] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[CompanyPayments]') AND name = N'IX_CompanyPayments_CompanyId')
CREATE NONCLUSTERED INDEX [IX_CompanyPayments_CompanyId] ON [dbo].[CompanyPayments]
(
	[CompanyId] ASC,
	[PaidDate] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[CostExpenses]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[CostExpenses](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[Name] [nvarchar](100) NOT NULL,
	[MonthlyAmount] [decimal](18, 2) NOT NULL,
	[SortOrder] [int] NOT NULL,
 CONSTRAINT [PK_CostExpenses] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_CostExpenses_SortOrder]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[CostExpenses] ADD  CONSTRAINT [DF_CostExpenses_SortOrder]  DEFAULT ((0)) FOR [SortOrder]
END

GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[CostIngredients]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[CostIngredients](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[Name] [nvarchar](100) NOT NULL,
	[Unit] [nvarchar](10) NOT NULL,
	[UnitPrice] [decimal](18, 2) NOT NULL,
	[WastePercent] [decimal](5, 2) NOT NULL,
	[UpdatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_CostIngredients] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_CostIngredients_WastePercent]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[CostIngredients] ADD  CONSTRAINT [DF_CostIngredients_WastePercent]  DEFAULT ((0)) FOR [WastePercent]
END

GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[CostRecipeItems]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[CostRecipeItems](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[RecipeId] [int] NOT NULL,
	[IngredientId] [int] NOT NULL,
	[Quantity] [decimal](18, 3) NOT NULL,
 CONSTRAINT [PK_CostRecipeItems] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[CostRecipeItems]') AND name = N'IX_CostRecipeItems_RecipeId')
CREATE NONCLUSTERED INDEX [IX_CostRecipeItems_RecipeId] ON [dbo].[CostRecipeItems]
(
	[RecipeId] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[CostRecipes]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[CostRecipes](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[Name] [nvarchar](150) NOT NULL,
	[ProductId] [int] NULL,
	[Yield] [int] NOT NULL,
	[ProfitPercent] [decimal](5, 2) NULL,
	[UpdatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_CostRecipes] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_CostRecipes_Yield]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[CostRecipes] ADD  CONSTRAINT [DF_CostRecipes_Yield]  DEFAULT ((1)) FOR [Yield]
END

GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[CostSettings]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[CostSettings](
	[CompanyId] [int] NOT NULL,
	[MonthlyPortions] [int] NULL,
	[DefaultProfitPercent] [decimal](5, 2) NOT NULL,
	[VatPercent] [decimal](5, 2) NOT NULL,
	[UpdatedDate] [datetime] NOT NULL,
	[PackagingCost] [decimal](10, 2) NOT NULL,
 CONSTRAINT [PK_CostSettings] PRIMARY KEY CLUSTERED 
(
	[CompanyId] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_CostSettings_Profit]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[CostSettings] ADD  CONSTRAINT [DF_CostSettings_Profit]  DEFAULT ((25)) FOR [DefaultProfitPercent]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_CostSettings_Vat]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[CostSettings] ADD  CONSTRAINT [DF_CostSettings_Vat]  DEFAULT ((10)) FOR [VatPercent]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_CostSettings_Packaging]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[CostSettings] ADD  CONSTRAINT [DF_CostSettings_Packaging]  DEFAULT ((0)) FOR [PackagingCost]
END

GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DailyClosings]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[DailyClosings](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[BusinessDate] [date] NOT NULL,
	[OpeningCash] [decimal](18, 2) NOT NULL,
	[ExpectedCash] [decimal](18, 2) NOT NULL,
	[CountedCash] [decimal](18, 2) NOT NULL,
	[Difference] [decimal](18, 2) NOT NULL,
	[GrossSales] [decimal](18, 2) NOT NULL,
	[CashTotal] [decimal](18, 2) NOT NULL,
	[CardTotal] [decimal](18, 2) NOT NULL,
	[MealCardTotal] [decimal](18, 2) NOT NULL,
	[OnlineTotal] [decimal](18, 2) NOT NULL,
	[OrderCount] [int] NOT NULL,
	[Note] [nvarchar](500) NULL,
	[ClosedByUserId] [int] NOT NULL,
	[ClosedByName] [nvarchar](100) NOT NULL,
	[ClosedAt] [datetime] NOT NULL,
	[UpdatedAt] [datetime] NULL,
	[PeriodStart] [datetime] NULL,
	[PeriodEnd] [datetime] NULL,
 CONSTRAINT [PK_DailyClosings] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[DailyClosings]') AND name = N'UX_DailyClosings_Company_Date')
CREATE UNIQUE NONCLUSTERED INDEX [UX_DailyClosings_Company_Date] ON [dbo].[DailyClosings]
(
	[CompanyId] ASC,
	[BusinessDate] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[FloorPlanElements]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[FloorPlanElements](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[Section] [nvarchar](50) NOT NULL,
	[ElementType] [nvarchar](30) NOT NULL,
	[Label] [nvarchar](60) NULL,
	[PosX] [int] NOT NULL,
	[PosY] [int] NOT NULL,
	[Width] [int] NOT NULL,
	[Height] [int] NOT NULL,
	[Rotation] [int] NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_FloorPlanElements] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_FloorPlanElements_Rotation]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[FloorPlanElements] ADD  CONSTRAINT [DF_FloorPlanElements_Rotation]  DEFAULT ((0)) FOR [Rotation]
END

GO
SET ANSI_PADDING ON

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[FloorPlanElements]') AND name = N'IX_FloorPlanElements_Company_Section')
CREATE NONCLUSTERED INDEX [IX_FloorPlanElements_Company_Section] ON [dbo].[FloorPlanElements]
(
	[CompanyId] ASC,
	[Section] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[FloorPlanSections]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[FloorPlanSections](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[Section] [nvarchar](50) NOT NULL,
	[SortOrder] [int] NOT NULL,
	[IsPublished] [bit] NOT NULL,
	[PublishedJson] [nvarchar](max) NULL,
	[PublishedDate] [datetime] NULL,
	[UpdatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_FloorPlanSections] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
) TEXTIMAGE_ON [PRIMARY]
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_FloorPlanSections_SortOrder]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[FloorPlanSections] ADD  CONSTRAINT [DF_FloorPlanSections_SortOrder]  DEFAULT ((0)) FOR [SortOrder]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_FloorPlanSections_IsPublished]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[FloorPlanSections] ADD  CONSTRAINT [DF_FloorPlanSections_IsPublished]  DEFAULT ((0)) FOR [IsPublished]
END

GO
SET ANSI_PADDING ON

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[FloorPlanSections]') AND name = N'UX_FloorPlanSections_Company_Section')
CREATE UNIQUE NONCLUSTERED INDEX [UX_FloorPlanSections_Company_Section] ON [dbo].[FloorPlanSections]
(
	[CompanyId] ASC,
	[Section] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ForecastRuns]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[ForecastRuns](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
	[ForecastDate] [date] NOT NULL,
	[HistoryDays] [int] NOT NULL,
	[DataLevel] [nvarchar](20) NOT NULL,
	[RecommendedMethod] [nvarchar](30) NULL,
	[ReportJson] [nvarchar](max) NULL,
 CONSTRAINT [PK_ForecastRuns] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
) TEXTIMAGE_ON [PRIMARY]
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[ForecastRuns]') AND name = N'IX_ForecastRuns_Company_Created')
CREATE NONCLUSTERED INDEX [IX_ForecastRuns_Company_Created] ON [dbo].[ForecastRuns]
(
	[CompanyId] ASC,
	[CreatedDate] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[HygieneViolations]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[HygieneViolations](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[ViolationType] [nvarchar](100) NOT NULL,
	[DetectedAt] [datetime] NULL,
	[IsResolved] [bit] NULL,
	[CompanyId] [int] NOT NULL,
	[ImageFileName] [nvarchar](100) NULL,
PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[HygieneViolations]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[HygieneViolations]'), N'DetectedAt', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[HygieneViolations] ADD DEFAULT (getdate()) FOR [DetectedAt]
END

GO
IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[HygieneViolations]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[HygieneViolations]'), N'IsResolved', 'ColumnId'))
BEGIN
ALTER TABLE [dbo].[HygieneViolations] ADD DEFAULT ((0)) FOR [IsResolved]
END

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[HygieneViolations]') AND name = N'IX_HygieneViolations_CompanyId')
CREATE NONCLUSTERED INDEX [IX_HygieneViolations_CompanyId] ON [dbo].[HygieneViolations]
(
	[CompanyId] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[Notifications]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[Notifications](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[UserId] [int] NOT NULL,
	[Type] [nvarchar](30) NOT NULL,
	[Title] [nvarchar](100) NOT NULL,
	[Body] [nvarchar](300) NOT NULL,
	[OrderId] [int] NULL,
	[IsRead] [bit] NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
	[ReadDate] [datetime] NULL,
 CONSTRAINT [PK_Notifications] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_Notifications_IsRead]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[Notifications] ADD  CONSTRAINT [DF_Notifications_IsRead]  DEFAULT ((0)) FOR [IsRead]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_Notifications_CreatedDate]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[Notifications] ADD  CONSTRAINT [DF_Notifications_CreatedDate]  DEFAULT (getdate()) FOR [CreatedDate]
END

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[Notifications]') AND name = N'IX_Notifications_UserId')
CREATE NONCLUSTERED INDEX [IX_Notifications_UserId] ON [dbo].[Notifications]
(
	[UserId] ASC,
	[IsRead] ASC,
	[CreatedDate] DESC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[OrderActionLogs]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[OrderActionLogs](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[OrderId] [int] NOT NULL,
	[OrderDetailId] [int] NULL,
	[Kind] [nvarchar](30) NOT NULL,
	[Place] [nvarchar](60) NULL,
	[ProductName] [nvarchar](150) NULL,
	[Quantity] [int] NOT NULL,
	[UnitPrice] [decimal](18, 2) NOT NULL,
	[Amount] [decimal](18, 2) NOT NULL,
	[Reason] [nvarchar](250) NULL,
	[UserId] [int] NOT NULL,
	[UserName] [nvarchar](100) NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
	[IsUndone] [bit] NOT NULL,
 CONSTRAINT [PK_OrderActionLogs] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_OrderActionLogs_IsUndone]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[OrderActionLogs] ADD  CONSTRAINT [DF_OrderActionLogs_IsUndone]  DEFAULT ((0)) FOR [IsUndone]
END

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[OrderActionLogs]') AND name = N'IX_OrderActionLogs_Company_Date')
CREATE NONCLUSTERED INDEX [IX_OrderActionLogs_Company_Date] ON [dbo].[OrderActionLogs]
(
	[CompanyId] ASC,
	[CreatedDate] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[PanelAdmins]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[PanelAdmins](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[Email] [nvarchar](150) NOT NULL,
	[PasswordHash] [nvarchar](250) NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
	[LastLoginDate] [datetime] NULL,
 CONSTRAINT [PK_PanelAdmins] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
),
 CONSTRAINT [UQ_PanelAdmins_Email] UNIQUE NONCLUSTERED 
(
	[Email] ASC
)
)
END
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[PrintAgents]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[PrintAgents](
	[AgentId] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[ComputerName] [nvarchar](100) NOT NULL,
	[TokenHash] [char](64) NOT NULL,
	[Version] [nvarchar](20) NULL,
	[CreatedDate] [datetime] NOT NULL,
	[LastSeenDate] [datetime] NOT NULL,
 CONSTRAINT [PK_PrintAgents] PRIMARY KEY CLUSTERED 
(
	[AgentId] ASC
)
)
END
GO
SET ANSI_PADDING ON

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[PrintAgents]') AND name = N'UX_PrintAgents_TokenHash')
CREATE UNIQUE NONCLUSTERED INDEX [UX_PrintAgents_TokenHash] ON [dbo].[PrintAgents]
(
	[TokenHash] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[PrintJobs]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[PrintJobs](
	[JobId] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[PrinterId] [int] NOT NULL,
	[Kind] [nvarchar](10) NOT NULL,
	[Content] [nvarchar](max) NULL,
	[Status] [int] NOT NULL,
	[Attempts] [int] NOT NULL,
	[Error] [nvarchar](200) NULL,
	[CreatedDate] [datetime] NOT NULL,
	[ExpiresDate] [datetime] NOT NULL,
	[PrintedDate] [datetime] NULL,
 CONSTRAINT [PK_PrintJobs] PRIMARY KEY CLUSTERED 
(
	[JobId] ASC
)
) TEXTIMAGE_ON [PRIMARY]
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[PrintJobs]') AND name = N'IX_PrintJobs_Printer_Status')
CREATE NONCLUSTERED INDEX [IX_PrintJobs_Printer_Status] ON [dbo].[PrintJobs]
(
	[PrinterId] ASC,
	[Status] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ProductStockEvents]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[ProductStockEvents](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[ProductId] [int] NOT NULL,
	[IsAvailable] [bit] NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_ProductStockEvents] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[ProductStockEvents]') AND name = N'IX_ProductStockEvents_Company_Date')
CREATE NONCLUSTERED INDEX [IX_ProductStockEvents_Company_Date] ON [dbo].[ProductStockEvents]
(
	[CompanyId] ASC,
	[CreatedDate] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ReceiptPrinters]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[ReceiptPrinters](
	[PrinterId] [int] IDENTITY(1,1) NOT NULL,
	[AgentId] [int] NOT NULL,
	[CompanyId] [int] NOT NULL,
	[SystemName] [nvarchar](200) NOT NULL,
	[Label] [nvarchar](40) NOT NULL,
	[Paper] [int] NOT NULL,
	[PrintBill] [bit] NOT NULL,
	[PrintDelivery] [bit] NOT NULL,
	[PrintKitchen] [bit] NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_ReceiptPrinters] PRIMARY KEY CLUSTERED 
(
	[PrinterId] ASC
),
 CONSTRAINT [UX_ReceiptPrinters_Agent_Name] UNIQUE NONCLUSTERED 
(
	[AgentId] ASC,
	[SystemName] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.check_constraints WHERE object_id = OBJECT_ID(N'[dbo].[CK_ReceiptPrinters_Paper]') AND parent_object_id = OBJECT_ID(N'[dbo].[ReceiptPrinters]'))
ALTER TABLE [dbo].[ReceiptPrinters]  WITH CHECK ADD  CONSTRAINT [CK_ReceiptPrinters_Paper] CHECK  (([Paper]=(80) OR [Paper]=(58)))
GO
IF  EXISTS (SELECT * FROM sys.check_constraints WHERE object_id = OBJECT_ID(N'[dbo].[CK_ReceiptPrinters_Paper]') AND parent_object_id = OBJECT_ID(N'[dbo].[ReceiptPrinters]'))
ALTER TABLE [dbo].[ReceiptPrinters] CHECK CONSTRAINT [CK_ReceiptPrinters_Paper]
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[ReceiptPrinters]') AND name = N'IX_ReceiptPrinters_CompanyId')
CREATE NONCLUSTERED INDEX [IX_ReceiptPrinters_CompanyId] ON [dbo].[ReceiptPrinters]
(
	[CompanyId] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[ReceiptSettings]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[ReceiptSettings](
	[CompanyId] [int] NOT NULL,
	[Title] [nvarchar](80) NULL,
	[Address] [nvarchar](200) NULL,
	[Phone] [nvarchar](30) NULL,
	[FooterNote] [nvarchar](200) NULL,
	[UpdatedDate] [datetime] NOT NULL,
	[PrintBill] [bit] NOT NULL,
	[PrintDelivery] [bit] NOT NULL,
	[PrintKitchen] [bit] NOT NULL,
 CONSTRAINT [PK_ReceiptSettings] PRIMARY KEY CLUSTERED 
(
	[CompanyId] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_ReceiptSettings_PrintBill]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[ReceiptSettings] ADD  CONSTRAINT [DF_ReceiptSettings_PrintBill]  DEFAULT ((1)) FOR [PrintBill]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_ReceiptSettings_PrintDelivery]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[ReceiptSettings] ADD  CONSTRAINT [DF_ReceiptSettings_PrintDelivery]  DEFAULT ((1)) FOR [PrintDelivery]
END

GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[DF_ReceiptSettings_PrintKitchen]') AND type = 'D')
BEGIN
ALTER TABLE [dbo].[ReceiptSettings] ADD  CONSTRAINT [DF_ReceiptSettings_PrintKitchen]  DEFAULT ((1)) FOR [PrintKitchen]
END

GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[SalesForecasts]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[SalesForecasts](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[RunId] [int] NOT NULL,
	[ProductId] [int] NOT NULL,
	[Method] [nvarchar](30) NOT NULL,
	[Predicted] [decimal](9, 2) NOT NULL,
 CONSTRAINT [PK_SalesForecasts] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[SalesForecasts]') AND name = N'IX_SalesForecasts_RunId')
CREATE NONCLUSTERED INDEX [IX_SalesForecasts_RunId] ON [dbo].[SalesForecasts]
(
	[RunId] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[SupportMessages]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[SupportMessages](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[TicketId] [int] NOT NULL,
	[FromPanel] [bit] NOT NULL,
	[AuthorName] [nvarchar](100) NOT NULL,
	[Text] [nvarchar](2000) NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_SupportMessages] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[SupportMessages]') AND name = N'IX_SupportMessages_TicketId')
CREATE NONCLUSTERED INDEX [IX_SupportMessages_TicketId] ON [dbo].[SupportMessages]
(
	[TicketId] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[SupportTickets]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[SupportTickets](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[CompanyId] [int] NOT NULL,
	[UserId] [int] NOT NULL,
	[UserName] [nvarchar](100) NOT NULL,
	[UserRole] [nvarchar](30) NULL,
	[Subject] [nvarchar](120) NOT NULL,
	[Status] [nvarchar](20) NOT NULL,
	[HasUnreadReply] [bit] NOT NULL,
	[CreatedDate] [datetime] NOT NULL,
	[UpdatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_SupportTickets] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[SupportTickets]') AND name = N'IX_SupportTickets_CompanyId')
CREATE NONCLUSTERED INDEX [IX_SupportTickets_CompanyId] ON [dbo].[SupportTickets]
(
	[CompanyId] ASC,
	[UserId] ASC
)
GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[UserDevices]') AND type in (N'U'))
BEGIN
CREATE TABLE [dbo].[UserDevices](
	[Id] [int] IDENTITY(1,1) NOT NULL,
	[UserId] [int] NOT NULL,
	[Token] [nvarchar](400) NOT NULL,
	[Platform] [nvarchar](20) NOT NULL,
	[AppName] [nvarchar](40) NULL,
	[UpdatedDate] [datetime] NOT NULL,
 CONSTRAINT [PK_UserDevices] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)
)
END
GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[UserDevices]') AND name = N'IX_UserDevices_UserId')
CREATE NONCLUSTERED INDEX [IX_UserDevices_UserId] ON [dbo].[UserDevices]
(
	[UserId] ASC
)
GO
SET ANSI_PADDING ON

GO
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE object_id = OBJECT_ID(N'[dbo].[UserDevices]') AND name = N'UX_UserDevices_Token')
CREATE UNIQUE NONCLUSTERED INDEX [UX_UserDevices_Token] ON [dbo].[UserDevices]
(
	[Token] ASC
)
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ActivityLogs_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ActivityLogs]'))
ALTER TABLE [dbo].[ActivityLogs]  WITH CHECK ADD  CONSTRAINT [FK_ActivityLogs_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ActivityLogs_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ActivityLogs]'))
ALTER TABLE [dbo].[ActivityLogs] CHECK CONSTRAINT [FK_ActivityLogs_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_Announcements_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[Announcements]'))
ALTER TABLE [dbo].[Announcements]  WITH CHECK ADD  CONSTRAINT [FK_Announcements_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_Announcements_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[Announcements]'))
ALTER TABLE [dbo].[Announcements] CHECK CONSTRAINT [FK_Announcements_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppCategories_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppCategories]'))
ALTER TABLE [dbo].[AppCategories]  WITH CHECK ADD  CONSTRAINT [FK_AppCategories_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppCategories_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppCategories]'))
ALTER TABLE [dbo].[AppCategories] CHECK CONSTRAINT [FK_AppCategories_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrderDetails_AppOrders]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrderDetails]'))
ALTER TABLE [dbo].[AppOrderDetails]  WITH CHECK ADD  CONSTRAINT [FK_AppOrderDetails_AppOrders] FOREIGN KEY([OrderId])
REFERENCES [dbo].[AppOrders] ([OrderId])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrderDetails_AppOrders]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrderDetails]'))
ALTER TABLE [dbo].[AppOrderDetails] CHECK CONSTRAINT [FK_AppOrderDetails_AppOrders]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrderDetails_AppProducts]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrderDetails]'))
ALTER TABLE [dbo].[AppOrderDetails]  WITH CHECK ADD  CONSTRAINT [FK_AppOrderDetails_AppProducts] FOREIGN KEY([ProductId])
REFERENCES [dbo].[AppProducts] ([ProductId])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrderDetails_AppProducts]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrderDetails]'))
ALTER TABLE [dbo].[AppOrderDetails] CHECK CONSTRAINT [FK_AppOrderDetails_AppProducts]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrders_AppUsers]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]'))
ALTER TABLE [dbo].[AppOrders]  WITH CHECK ADD  CONSTRAINT [FK_AppOrders_AppUsers] FOREIGN KEY([UserId])
REFERENCES [dbo].[AppUsers] ([UserId])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrders_AppUsers]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]'))
ALTER TABLE [dbo].[AppOrders] CHECK CONSTRAINT [FK_AppOrders_AppUsers]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrders_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]'))
ALTER TABLE [dbo].[AppOrders]  WITH CHECK ADD  CONSTRAINT [FK_AppOrders_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrders_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]'))
ALTER TABLE [dbo].[AppOrders] CHECK CONSTRAINT [FK_AppOrders_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrders_Courier]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]'))
ALTER TABLE [dbo].[AppOrders]  WITH CHECK ADD  CONSTRAINT [FK_AppOrders_Courier] FOREIGN KEY([CourierId])
REFERENCES [dbo].[AppUsers] ([UserId])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppOrders_Courier]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppOrders]'))
ALTER TABLE [dbo].[AppOrders] CHECK CONSTRAINT [FK_AppOrders_Courier]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppProducts_AppCategories]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppProducts]'))
ALTER TABLE [dbo].[AppProducts]  WITH CHECK ADD  CONSTRAINT [FK_AppProducts_AppCategories] FOREIGN KEY([CategoryId])
REFERENCES [dbo].[AppCategories] ([CategoryId])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppProducts_AppCategories]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppProducts]'))
ALTER TABLE [dbo].[AppProducts] CHECK CONSTRAINT [FK_AppProducts_AppCategories]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppProducts_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppProducts]'))
ALTER TABLE [dbo].[AppProducts]  WITH CHECK ADD  CONSTRAINT [FK_AppProducts_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppProducts_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppProducts]'))
ALTER TABLE [dbo].[AppProducts] CHECK CONSTRAINT [FK_AppProducts_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppTables_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppTables]'))
ALTER TABLE [dbo].[AppTables]  WITH CHECK ADD  CONSTRAINT [FK_AppTables_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppTables_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppTables]'))
ALTER TABLE [dbo].[AppTables] CHECK CONSTRAINT [FK_AppTables_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppUsers_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppUsers]'))
ALTER TABLE [dbo].[AppUsers]  WITH CHECK ADD  CONSTRAINT [FK_AppUsers_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_AppUsers_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[AppUsers]'))
ALTER TABLE [dbo].[AppUsers] CHECK CONSTRAINT [FK_AppUsers_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ChannelSettings_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ChannelSettings]'))
ALTER TABLE [dbo].[ChannelSettings]  WITH CHECK ADD  CONSTRAINT [FK_ChannelSettings_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ChannelSettings_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ChannelSettings]'))
ALTER TABLE [dbo].[ChannelSettings] CHECK CONSTRAINT [FK_ChannelSettings_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CompanyNotes_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CompanyNotes]'))
ALTER TABLE [dbo].[CompanyNotes]  WITH CHECK ADD  CONSTRAINT [FK_CompanyNotes_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CompanyNotes_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CompanyNotes]'))
ALTER TABLE [dbo].[CompanyNotes] CHECK CONSTRAINT [FK_CompanyNotes_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostExpenses_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostExpenses]'))
ALTER TABLE [dbo].[CostExpenses]  WITH CHECK ADD  CONSTRAINT [FK_CostExpenses_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostExpenses_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostExpenses]'))
ALTER TABLE [dbo].[CostExpenses] CHECK CONSTRAINT [FK_CostExpenses_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostIngredients_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostIngredients]'))
ALTER TABLE [dbo].[CostIngredients]  WITH CHECK ADD  CONSTRAINT [FK_CostIngredients_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostIngredients_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostIngredients]'))
ALTER TABLE [dbo].[CostIngredients] CHECK CONSTRAINT [FK_CostIngredients_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostRecipeItems_CostIngredients]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostRecipeItems]'))
ALTER TABLE [dbo].[CostRecipeItems]  WITH CHECK ADD  CONSTRAINT [FK_CostRecipeItems_CostIngredients] FOREIGN KEY([IngredientId])
REFERENCES [dbo].[CostIngredients] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostRecipeItems_CostIngredients]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostRecipeItems]'))
ALTER TABLE [dbo].[CostRecipeItems] CHECK CONSTRAINT [FK_CostRecipeItems_CostIngredients]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostRecipeItems_CostRecipes]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostRecipeItems]'))
ALTER TABLE [dbo].[CostRecipeItems]  WITH CHECK ADD  CONSTRAINT [FK_CostRecipeItems_CostRecipes] FOREIGN KEY([RecipeId])
REFERENCES [dbo].[CostRecipes] ([Id])
ON DELETE CASCADE
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostRecipeItems_CostRecipes]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostRecipeItems]'))
ALTER TABLE [dbo].[CostRecipeItems] CHECK CONSTRAINT [FK_CostRecipeItems_CostRecipes]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostRecipes_AppProducts]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostRecipes]'))
ALTER TABLE [dbo].[CostRecipes]  WITH CHECK ADD  CONSTRAINT [FK_CostRecipes_AppProducts] FOREIGN KEY([ProductId])
REFERENCES [dbo].[AppProducts] ([ProductId])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostRecipes_AppProducts]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostRecipes]'))
ALTER TABLE [dbo].[CostRecipes] CHECK CONSTRAINT [FK_CostRecipes_AppProducts]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostRecipes_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostRecipes]'))
ALTER TABLE [dbo].[CostRecipes]  WITH CHECK ADD  CONSTRAINT [FK_CostRecipes_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostRecipes_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostRecipes]'))
ALTER TABLE [dbo].[CostRecipes] CHECK CONSTRAINT [FK_CostRecipes_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostSettings_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostSettings]'))
ALTER TABLE [dbo].[CostSettings]  WITH CHECK ADD  CONSTRAINT [FK_CostSettings_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_CostSettings_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[CostSettings]'))
ALTER TABLE [dbo].[CostSettings] CHECK CONSTRAINT [FK_CostSettings_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_DailyClosings_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[DailyClosings]'))
ALTER TABLE [dbo].[DailyClosings]  WITH CHECK ADD  CONSTRAINT [FK_DailyClosings_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_DailyClosings_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[DailyClosings]'))
ALTER TABLE [dbo].[DailyClosings] CHECK CONSTRAINT [FK_DailyClosings_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_FloorPlanElements_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[FloorPlanElements]'))
ALTER TABLE [dbo].[FloorPlanElements]  WITH CHECK ADD  CONSTRAINT [FK_FloorPlanElements_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_FloorPlanElements_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[FloorPlanElements]'))
ALTER TABLE [dbo].[FloorPlanElements] CHECK CONSTRAINT [FK_FloorPlanElements_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_FloorPlanSections_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[FloorPlanSections]'))
ALTER TABLE [dbo].[FloorPlanSections]  WITH CHECK ADD  CONSTRAINT [FK_FloorPlanSections_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_FloorPlanSections_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[FloorPlanSections]'))
ALTER TABLE [dbo].[FloorPlanSections] CHECK CONSTRAINT [FK_FloorPlanSections_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ForecastRuns_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ForecastRuns]'))
ALTER TABLE [dbo].[ForecastRuns]  WITH CHECK ADD  CONSTRAINT [FK_ForecastRuns_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ForecastRuns_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ForecastRuns]'))
ALTER TABLE [dbo].[ForecastRuns] CHECK CONSTRAINT [FK_ForecastRuns_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_HygieneViolations_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[HygieneViolations]'))
ALTER TABLE [dbo].[HygieneViolations]  WITH CHECK ADD  CONSTRAINT [FK_HygieneViolations_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_HygieneViolations_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[HygieneViolations]'))
ALTER TABLE [dbo].[HygieneViolations] CHECK CONSTRAINT [FK_HygieneViolations_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_Notifications_AppUsers]') AND parent_object_id = OBJECT_ID(N'[dbo].[Notifications]'))
ALTER TABLE [dbo].[Notifications]  WITH CHECK ADD  CONSTRAINT [FK_Notifications_AppUsers] FOREIGN KEY([UserId])
REFERENCES [dbo].[AppUsers] ([UserId])
ON DELETE CASCADE
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_Notifications_AppUsers]') AND parent_object_id = OBJECT_ID(N'[dbo].[Notifications]'))
ALTER TABLE [dbo].[Notifications] CHECK CONSTRAINT [FK_Notifications_AppUsers]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_Notifications_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[Notifications]'))
ALTER TABLE [dbo].[Notifications]  WITH CHECK ADD  CONSTRAINT [FK_Notifications_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_Notifications_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[Notifications]'))
ALTER TABLE [dbo].[Notifications] CHECK CONSTRAINT [FK_Notifications_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_OrderActionLogs_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[OrderActionLogs]'))
ALTER TABLE [dbo].[OrderActionLogs]  WITH CHECK ADD  CONSTRAINT [FK_OrderActionLogs_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_OrderActionLogs_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[OrderActionLogs]'))
ALTER TABLE [dbo].[OrderActionLogs] CHECK CONSTRAINT [FK_OrderActionLogs_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_PrintAgents_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[PrintAgents]'))
ALTER TABLE [dbo].[PrintAgents]  WITH CHECK ADD  CONSTRAINT [FK_PrintAgents_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_PrintAgents_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[PrintAgents]'))
ALTER TABLE [dbo].[PrintAgents] CHECK CONSTRAINT [FK_PrintAgents_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_PrintJobs_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[PrintJobs]'))
ALTER TABLE [dbo].[PrintJobs]  WITH CHECK ADD  CONSTRAINT [FK_PrintJobs_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_PrintJobs_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[PrintJobs]'))
ALTER TABLE [dbo].[PrintJobs] CHECK CONSTRAINT [FK_PrintJobs_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_PrintJobs_ReceiptPrinters]') AND parent_object_id = OBJECT_ID(N'[dbo].[PrintJobs]'))
ALTER TABLE [dbo].[PrintJobs]  WITH CHECK ADD  CONSTRAINT [FK_PrintJobs_ReceiptPrinters] FOREIGN KEY([PrinterId])
REFERENCES [dbo].[ReceiptPrinters] ([PrinterId])
ON DELETE CASCADE
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_PrintJobs_ReceiptPrinters]') AND parent_object_id = OBJECT_ID(N'[dbo].[PrintJobs]'))
ALTER TABLE [dbo].[PrintJobs] CHECK CONSTRAINT [FK_PrintJobs_ReceiptPrinters]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ProductStockEvents_AppProducts]') AND parent_object_id = OBJECT_ID(N'[dbo].[ProductStockEvents]'))
ALTER TABLE [dbo].[ProductStockEvents]  WITH CHECK ADD  CONSTRAINT [FK_ProductStockEvents_AppProducts] FOREIGN KEY([ProductId])
REFERENCES [dbo].[AppProducts] ([ProductId])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ProductStockEvents_AppProducts]') AND parent_object_id = OBJECT_ID(N'[dbo].[ProductStockEvents]'))
ALTER TABLE [dbo].[ProductStockEvents] CHECK CONSTRAINT [FK_ProductStockEvents_AppProducts]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ProductStockEvents_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ProductStockEvents]'))
ALTER TABLE [dbo].[ProductStockEvents]  WITH CHECK ADD  CONSTRAINT [FK_ProductStockEvents_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ProductStockEvents_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ProductStockEvents]'))
ALTER TABLE [dbo].[ProductStockEvents] CHECK CONSTRAINT [FK_ProductStockEvents_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ReceiptPrinters_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ReceiptPrinters]'))
ALTER TABLE [dbo].[ReceiptPrinters]  WITH CHECK ADD  CONSTRAINT [FK_ReceiptPrinters_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ReceiptPrinters_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ReceiptPrinters]'))
ALTER TABLE [dbo].[ReceiptPrinters] CHECK CONSTRAINT [FK_ReceiptPrinters_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ReceiptPrinters_PrintAgents]') AND parent_object_id = OBJECT_ID(N'[dbo].[ReceiptPrinters]'))
ALTER TABLE [dbo].[ReceiptPrinters]  WITH CHECK ADD  CONSTRAINT [FK_ReceiptPrinters_PrintAgents] FOREIGN KEY([AgentId])
REFERENCES [dbo].[PrintAgents] ([AgentId])
ON DELETE CASCADE
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ReceiptPrinters_PrintAgents]') AND parent_object_id = OBJECT_ID(N'[dbo].[ReceiptPrinters]'))
ALTER TABLE [dbo].[ReceiptPrinters] CHECK CONSTRAINT [FK_ReceiptPrinters_PrintAgents]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ReceiptSettings_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ReceiptSettings]'))
ALTER TABLE [dbo].[ReceiptSettings]  WITH CHECK ADD  CONSTRAINT [FK_ReceiptSettings_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_ReceiptSettings_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[ReceiptSettings]'))
ALTER TABLE [dbo].[ReceiptSettings] CHECK CONSTRAINT [FK_ReceiptSettings_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_SalesForecasts_AppProducts]') AND parent_object_id = OBJECT_ID(N'[dbo].[SalesForecasts]'))
ALTER TABLE [dbo].[SalesForecasts]  WITH CHECK ADD  CONSTRAINT [FK_SalesForecasts_AppProducts] FOREIGN KEY([ProductId])
REFERENCES [dbo].[AppProducts] ([ProductId])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_SalesForecasts_AppProducts]') AND parent_object_id = OBJECT_ID(N'[dbo].[SalesForecasts]'))
ALTER TABLE [dbo].[SalesForecasts] CHECK CONSTRAINT [FK_SalesForecasts_AppProducts]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_SalesForecasts_ForecastRuns]') AND parent_object_id = OBJECT_ID(N'[dbo].[SalesForecasts]'))
ALTER TABLE [dbo].[SalesForecasts]  WITH CHECK ADD  CONSTRAINT [FK_SalesForecasts_ForecastRuns] FOREIGN KEY([RunId])
REFERENCES [dbo].[ForecastRuns] ([Id])
ON DELETE CASCADE
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_SalesForecasts_ForecastRuns]') AND parent_object_id = OBJECT_ID(N'[dbo].[SalesForecasts]'))
ALTER TABLE [dbo].[SalesForecasts] CHECK CONSTRAINT [FK_SalesForecasts_ForecastRuns]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_SupportMessages_SupportTickets]') AND parent_object_id = OBJECT_ID(N'[dbo].[SupportMessages]'))
ALTER TABLE [dbo].[SupportMessages]  WITH CHECK ADD  CONSTRAINT [FK_SupportMessages_SupportTickets] FOREIGN KEY([TicketId])
REFERENCES [dbo].[SupportTickets] ([Id])
ON DELETE CASCADE
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_SupportMessages_SupportTickets]') AND parent_object_id = OBJECT_ID(N'[dbo].[SupportMessages]'))
ALTER TABLE [dbo].[SupportMessages] CHECK CONSTRAINT [FK_SupportMessages_SupportTickets]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_SupportTickets_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[SupportTickets]'))
ALTER TABLE [dbo].[SupportTickets]  WITH CHECK ADD  CONSTRAINT [FK_SupportTickets_Companies] FOREIGN KEY([CompanyId])
REFERENCES [dbo].[Companies] ([Id])
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_SupportTickets_Companies]') AND parent_object_id = OBJECT_ID(N'[dbo].[SupportTickets]'))
ALTER TABLE [dbo].[SupportTickets] CHECK CONSTRAINT [FK_SupportTickets_Companies]
GO
IF NOT EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_UserDevices_AppUsers]') AND parent_object_id = OBJECT_ID(N'[dbo].[UserDevices]'))
ALTER TABLE [dbo].[UserDevices]  WITH CHECK ADD  CONSTRAINT [FK_UserDevices_AppUsers] FOREIGN KEY([UserId])
REFERENCES [dbo].[AppUsers] ([UserId])
ON DELETE CASCADE
GO
IF  EXISTS (SELECT * FROM sys.foreign_keys WHERE object_id = OBJECT_ID(N'[dbo].[FK_UserDevices_AppUsers]') AND parent_object_id = OBJECT_ID(N'[dbo].[UserDevices]'))
ALTER TABLE [dbo].[UserDevices] CHECK CONSTRAINT [FK_UserDevices_AppUsers]
GO
