# 04 – Veritabanı Tasarımı

Uygulamanın tüm verisi sunucudaki SQL Server veritabanında (`RestaurantAppDB`) tutulur. Web paneli ve mobil
uygulama aynı veritabanını aynı sunucu kodu üzerinden kullanır; telefon veritabanına doğrudan bağlanmaz.

Bu doküman 2026-12-08 tarihinde **canlı veritabanından okunarak** yazılmıştır (sütunlar, tipler, yabancı
anahtarlar, benzersiz indeksler). Şema değiştikçe güncellenir (bölüm 9).

## 1. Genel kurallar

| Kural | Açıklama |
|---|---|
| Çok kiracılık | Her restoran bir `Companies` kaydıdır. Restorana ait her tablo `CompanyId` taşır ya da `CompanyId` taşıyan bir tabloya bağlıdır. |
| Birincil anahtar | Her tabloda otomatik artan `int` (`Id` ya da `<Tablo>Id`). İstisna: `CostSettings` (birincil anahtar `CompanyId`, restoran başına tek satır). |
| Para | `decimal(18,2)`; oranlar `decimal(5,2)` (ör. komisyon %). |
| Tarih | `datetime`, sunucu yerel saati (Türkiye). İş günü gibi yalnız tarih olan alanlar `date`. |
| Metin | `nvarchar` (Türkçe karakterler). Durum değerleri Türkçe sabit metindir (bölüm 5). |
| Silme | Geçmişe bağlı kayıtlar silinmez, pasif yapılır (`IsActive = 0`). Bkz. bölüm 6. |
| Erişim | Entity Framework 6, veritabanı öncelikli model (`Data/Model1.edmx`). |

## 2. Tablolar

Toplam **34 uygulama tablosu** vardır (geliştirme aracı olan `DemoOrderMarks` sayılmamıştır). Mobil sütunu,
tablonun mobil uygulamada nasıl kullanıldığını gösterir: **D** = mobil ekranlar doğrudan okur/yazar,
**S** = sunucu kendi içinde kullanır (mobilin isteği sırasında),
**W** = yalnızca web modüllerinde.

| # | Tablo | Amaç | Sütun | Mobil |
|---|---|---|---|---|
| 1 | `Companies` | Restoran (kiracı), deneme süresi, gün sonu ayarı | 6 | S |
| 2 | `AppUsers` | Personel ve yöneticiler, rol, şifre özeti, avatar | 12 | D (profil, personel) |
| 3 | `AppCategories` | Menü kategorileri ve sırası | 5 | D (menü) |
| 4 | `AppProducts` | Ürünler, fiyat, satışta mı | 9 | D (menü, raporlarda ürün adları) |
| 5 | `AppTables` | Masalar, bölüm, doluluk | 13 | D (masalar) |
| 6 | `AppOrders` | Siparişler (masa ve paket), ödemeler, kurye | 33 | D (garson, kurye, ciro, gün sonu, mutfak raporları, kurye geçmişi) |
| 7 | `AppOrderDetails` | Sipariş kalemleri, mutfak durumu, iade | 9 | D |
| 8 | `UserDevices` | Bildirim alacak cihazlar (FID) | 6 | D (giriş / çıkış) |
| 9 | `DailyClosings` | Gün sonu kasa kapanışları | 20 | D (gün sonu) |
| 10 | `ChannelSettings` | Paket platformlarının komisyon oranları | 5 | S (ciroda kanal komisyonu) |
| 11 | `ProductStockEvents` | "Tükendi / satışa açıldı" geçmişi | 5 | S (satış tahmini stoksuz günleri ayıklar) |
| 12 | `HygieneViolations` | Hijyen kamerasının bulduğu ihlaller | 6 | W |
| 13 | `FloorPlanSections` | Salon bölümleri ve yayımlanmış kroki | 8 | S (masa bölümleri) |
| 14 | `FloorPlanElements` | Kroki çizim öğeleri (duvar, kapı…) | 11 | W |
| 15 | `CostIngredients` | Maliyet: malzemeler ve alış fiyatları | 7 | S (tahmindeki malzeme ihtiyacı) |
| 16 | `CostRecipes` | Maliyet kartları (ürüne bağlı) | 7 | S (tahmindeki malzeme ihtiyacı) |
| 17 | `CostRecipeItems` | Kart başına malzeme miktarları | 4 | S (tahmindeki malzeme ihtiyacı) |
| 18 | `CostExpenses` | Aylık sabit giderler | 5 | W |
| 19 | `CostSettings` | KDV, kâr oranı, ambalaj maliyeti | 6 | W |
| 20 | `ForecastRuns` | Satış tahmini çalışmaları | 8 | S (satış tahmini) |
| 21 | `SalesForecasts` | Ürün başına tahmin değerleri | 5 | S (satış tahmini) |
| 22 | `Notifications` | Bildirim geçmişi | 10 | D (Bildirimler, ana ekrandaki zil) |
| 23 | `ReceiptSettings` | Hangi fişlerin basılacağı (adisyon, paket, mutfak), kâğıt genişliği | 9 | S (garsonun siparişi mutfak fişine gider mi) |
| 24 | `ReceiptPrinters` | Fiş yazıcıları ve her birinin bastığı fişler | 10 | S (mutfak fişinin gideceği yazıcılar) |
| 25 | `PrintJobs` | Basılmayı bekleyen fişler | 11 | S (garsonun siparişinin mutfak fişi) |
| 26 | `PrintAgents` | Yazıcı programının kurulu olduğu bilgisayarlar | 7 | W |
| 27 | `OrderActionLogs` | Hesabı düşüren işlemlerin kaydı (ikram, indirim, iade, iptal) | 15 | W |
| 28 | `ActivityLogs` | Sistem kayıtları: kim, ne zaman, ne yaptı | 15 | S (mobildeki giriş, sipariş, teslimat, personel işlemleri de yazılır) |
| 29 | `PanelAdmins` | LezzetPOS yönetim paneline girebilenler | 5 | W |
| 30 | `CompanyPayments` | Restoranların LezzetPOS'a ödemeleri | 10 | W |
| 31 | `CompanyNotes` | Yönetim panelinde restoranlar hakkında notlar | 5 | W |
| 32 | `Announcements` | Restoranlara duyurular | 6 | W |
| 33 | `SupportTickets` | Destek talepleri | 10 | W |
| 34 | `SupportMessages` | Destek talebi mesajları | 6 | W |

Ders şartı olan en az 15 tablo karşılanmaktadır. Mobil ekranlar 34 tablonun 22'sini doğrudan ya da sunucu
üzerinden kullanır. Yalnız web'de kalanlar: hijyen, kroki öğeleri, aylık giderler, maliyet ayarları, yazıcı
programları, hesap işlem kaydı, LezzetPOS yönetim paneli ve destek tabloları. 23–34 numaralı tablolar bu doküman
ilk yazıldıktan sonra web için eklendi (`Database/026`–`030`); 2026-12-24 teslim kontrolünde listeye işlendi.
Bildirim geçmişi için `Notifications` tablosu bu proje için eklenmiştir (`Database/033_Notifications.sql`).

## 3. ER diyagramı (mobil kapsamındaki tablolar)

```mermaid
erDiagram
    Companies ||--o{ AppUsers : "çalışanları"
    Companies ||--o{ AppCategories : ""
    Companies ||--o{ AppProducts : ""
    Companies ||--o{ AppTables : ""
    Companies ||--o{ AppOrders : ""
    Companies ||--o{ DailyClosings : ""
    Companies ||--o{ ChannelSettings : ""
    Companies ||--o{ ProductStockEvents : ""
    AppCategories ||--o{ AppProducts : "içerir"
    AppProducts ||--o{ AppOrderDetails : "satılır"
    AppProducts ||--o{ ProductStockEvents : "stok geçmişi"
    AppOrders ||--|{ AppOrderDetails : "kalemleri"
    AppUsers ||--o{ AppOrders : "açan (UserId)"
    AppUsers |o--o{ AppOrders : "kurye (CourierId)"
    AppTables |o..o{ AppOrders : "masa (TableId, FK yok)"
    AppUsers ||--o{ UserDevices : "cihazları"
    AppUsers |o..o{ DailyClosings : "kapatan (FK yok)"
    AppUsers ||--o{ Notifications : "alıcı"

    Companies {
        int Id PK
        nvarchar Name
        datetime TrialEndsAt "NULL = süresiz"
        nvarchar DayEndMode "elle / sabit"
        int DayEndMinutes
    }
    AppUsers {
        int UserId PK
        int CompanyId FK
        nvarchar FullName
        nvarchar Email
        nvarchar PasswordHash "PBKDF2"
        nvarchar Role
        bit IsActive
        bit MustChangePassword
        nvarchar AvatarKey
    }
    AppCategories {
        int CategoryId PK
        int CompanyId FK
        nvarchar CategoryName
        bit IsActive
        int SortOrder
        bit SoldByPiece
    }
    AppProducts {
        int ProductId PK
        int CompanyId FK
        int CategoryId FK
        nvarchar ProductName
        decimal Price
        bit IsActive
        bit IsAvailable "tükendi değil"
    }
    AppTables {
        int TableId PK
        int CompanyId FK
        nvarchar TableNumber
        nvarchar Section
        nvarchar Status "Bos / Dolu"
    }
    AppOrders {
        int OrderId PK
        int CompanyId FK
        int UserId FK
        int TableId
        int CourierId FK
        nvarchar OrderType "Masa / PaketServis"
        nvarchar Status
        decimal TotalAmount "kalan borç"
        datetime CreatedDate
    }
    AppOrderDetails {
        int OrderDetailId PK
        int OrderId FK
        int ProductId FK
        int Quantity
        decimal UnitPrice
        nvarchar ReturnReason "mutfak durumu"
        int PaidQuantity
    }
    UserDevices {
        int Id PK
        int UserId FK
        nvarchar Token "FID, benzersiz"
        nvarchar Platform
    }
    DailyClosings {
        int Id PK
        int CompanyId FK
        date BusinessDate
        decimal ExpectedCash
        decimal CountedCash
        decimal Difference
    }
    ChannelSettings {
        int Id PK
        int CompanyId FK
        nvarchar Channel
        decimal CommissionRate
    }
    ProductStockEvents {
        int Id PK
        int CompanyId FK
        int ProductId FK
        bit IsAvailable
        datetime CreatedDate
    }
    Notifications {
        int Id PK
        int CompanyId FK
        int UserId FK
        nvarchar Title
        bit IsRead
    }
```

Web'e özel tablolar arasındaki ilişkiler: `CostRecipes → AppProducts`, `CostRecipeItems → CostRecipes / CostIngredients`,
`SalesForecasts → ForecastRuns / AppProducts`; diğerleri yalnızca `Companies`'e bağlıdır.

## 4. Mobil kapsamındaki tabloların alanları

Tip kısaltmaları: `nvarchar(n)`, `decimal(p,s)`. **Z** = zorunlu (NOT NULL).

### 4.1 `Companies`
| Alan | Tip | Z | Açıklama |
|---|---|---|---|
| Id | int | ✔ | Birincil anahtar |
| Name | nvarchar(100) | ✔ | Restoran adı |
| CreatedDate | datetime | | Kayıt tarihi |
| TrialEndsAt | datetime | | Deneme süresinin bitişi; NULL = sınırsız (ücretli ya da eski restoran) |
| DayEndMode | nvarchar(10) | ✔ | `elle` (kasa kapanınca) / `sabit` (her gün sabit saatte) |
| DayEndMinutes | int | ✔ | `sabit` modda günün bittiği saat, gece yarısından itibaren dakika |

### 4.2 `AppUsers`
| Alan | Tip | Z | Açıklama |
|---|---|---|---|
| UserId | int | ✔ | Birincil anahtar |
| CompanyId | int | ✔ | → `Companies.Id` |
| FullName | nvarchar(100) | ✔ | Ad soyad |
| Username | nvarchar(50) | ✔ | Giriş adı (e-postayla aynı tutulur) |
| Email | nvarchar(150) | ✔ | E-posta; sistem genelinde tekil (kodda denetlenir) |
| PasswordHash | nvarchar(250) | ✔ | `PBKDF2$iterasyon$tuz$özet` |
| Role | nvarchar(20) | ✔ | `Admin`, `Kasiyer`, `Garson`, `Kurye`, `Mutfak Şefi`, `Mutfak` |
| IsActive | bit | ✔ | 0 = pasif; giriş yapamaz, listelerde görünmez |
| CreatedDate | datetime | ✔ | |
| MustChangePassword | bit | ✔ | 1 = geçici şifre; kullanıcı kendi şifresini belirlemeden ilerleyemez |
| CompanyName | nvarchar(150) | ✔ | Eski sürümden kalan kopya alan; doğru kaynak `Companies.Name` |
| AvatarKey | nvarchar(10) | | Seçilen hazır avatar (`a01` … `a30`, resimler uygulamada); NULL = baş harfler (`Database/034`) |

### 4.3 `AppCategories`
| Alan | Tip | Z | Açıklama |
|---|---|---|---|
| CategoryId | int | ✔ | Birincil anahtar |
| CompanyId | int | | → `Companies.Id` |
| CategoryName | nvarchar(100) | ✔ | Restoran içinde tekil (kodda denetlenir) |
| IsActive | bit | ✔ | Pasif kategorinin ürünleri sipariş edilemez |
| SortOrder | int | ✔ | Menüdeki sıra; tüm listeler bu sırayı kullanır |
| SoldByPiece | bit | ✔ | Adetle satılır (içecek, paketli ürün): en çok satanlara ve porsiyon sayılarına girmez, tahminde adet olarak gösterilir |

### 4.4 `AppProducts`
| Alan | Tip | Z | Açıklama |
|---|---|---|---|
| ProductId | int | ✔ | Birincil anahtar |
| CompanyId | int | | → `Companies.Id` |
| CategoryId | int | ✔ | → `AppCategories.CategoryId` |
| ProductName | nvarchar(100) | ✔ | |
| Price | decimal(18,2) | ✔ | Satış fiyatı (KDV dahil), 0–1.000.000 ₺ |
| ImageUrl | nvarchar(250) | | Sunucudaki görsel yolu |
| IsActive | bit | ✔ | 0 = menüden kaldırıldı (geçmiş siparişler için silinmez) |
| IsAvailable | bit | ✔ | 0 = "tükendi"; her değişiklik `ProductStockEvents`'e yazılır |
| Description | nvarchar(max) | | Düz metin **ya da** mutfak tarifi içeren JSON; mobil yalnızca açıklama metnini gösterir |

### 4.5 `AppTables`
| Alan | Tip | Z | Açıklama |
|---|---|---|---|
| TableId | int | ✔ | Birincil anahtar |
| CompanyId | int | ✔ | → `Companies.Id` |
| TableNumber | nvarchar(20) | ✔ | Masa adı ("Masa 5", "Bahçe 2") |
| Status | nvarchar(20) | ✔ | `Bos` / `Dolu` |
| IsActive | bit | ✔ | |
| Section | nvarchar(50) | | Bölüm (Salon, Bahçe, 1. Kat…) |
| Shape, PosX, PosY, Width, Height | nvarchar / int | | Kroki üzerindeki yeri (web) |
| CameraStatus, CameraStatusDate | nvarchar(20) / datetime | | Masa kamerasının tahmini (yalnız bilgi amaçlı, web) |

### 4.6 `AppOrders`
Alanlar gruplanarak verilmiştir.

| Grup | Alanlar | Açıklama |
|---|---|---|
| Kimlik | OrderId (PK), CompanyId → Companies, UserId → AppUsers (siparişi açan), TableId (masa; paket siparişte NULL) | |
| Tür ve durum | OrderType `Masa`/`PaketServis`, Status, IsPriority, OrderNote, CancelReason | Durum değerleri bölüm 5 |
| Tarihler | CreatedDate (açılış), ReadyDate (mutfak hazır), DeliveredDate (servis / teslim), OutForDeliveryDate (kurye yola çıktı), CompletedDate (kapandı) | |
| Tutarlar | **TotalAmount** = kalan ödenmemiş tutar; CashAmount, CreditCardAmount, MealCardAmount, OnlineAmount = tahsil edilenler; PaymentType; ChangeFor (para üstü için) | Sipariş değeri = ödenen + kalan |
| Paket servis | OrderChannel (`Telefon`, `GelAl`, `Yemeksepeti`, `Getir`, `Trendyol`, `Diger`), DeliveryPaymentPlan (`Online`, `KapidaNakit`, `KapidaKart`), CustomerName, CustomerPhone, DeliveryAddress, Latitude, Longitude, ExternalOrderNo, CommissionRate (o anki oranın kopyası) | |
| Kurye | CourierId → AppUsers, CourierAssignedDate, CourierSettledDate (kuryenin nakdi kasaya teslim ettiği an) | |

### 4.7 `AppOrderDetails`
| Alan | Tip | Z | Açıklama |
|---|---|---|---|
| OrderDetailId | int | ✔ | Birincil anahtar |
| OrderId | int | ✔ | → `AppOrders.OrderId` |
| ProductId | int | ✔ | → `AppProducts.ProductId` |
| Quantity | int | ✔ | 1–999 |
| UnitPrice | decimal(18,2) | ✔ | Sipariş anındaki fiyat (sunucu veritabanından alır) |
| IsReturned | bit | ✔ | İade edildi mi |
| ReturnReason | nvarchar(500) | | İade değilse **mutfak durumu**: NULL = hazırlanıyor, `Hazır`, `Servis Edildi`; iadeyse iade nedeni |
| PaidQuantity | int | ✔ | Ürün bazlı ödemede ödenmiş adet; ödenmiş kalem iade edilemez |
| CreatedDate | datetime | ✔ | Kalemin eklendiği an (mutfak bekleme süresi buradan ölçülür) |

Bu tabloda `CompanyId` yoktur; erişim her zaman şirketi denetlenmiş sipariş üzerinden yapılır.

### 4.8 `UserDevices`
| Alan | Tip | Z | Açıklama |
|---|---|---|---|
| Id | int | ✔ | Birincil anahtar |
| UserId | int | ✔ | → `AppUsers.UserId` (kullanıcı silinirse kayıt da silinir) |
| Token | nvarchar(400) | ✔ | Firebase Installation ID; **benzersiz** (aynı telefon başka kullanıcıyla girerse kayıt o kullanıcıya geçer) |
| Platform | nvarchar(20) | ✔ | `android` |
| AppName | nvarchar(40) | | Uygulama adı |
| UpdatedDate | datetime | ✔ | |

### 4.9 `DailyClosings`
| Alan | Tip | Z | Açıklama |
|---|---|---|---|
| Id | int | ✔ | Birincil anahtar |
| CompanyId, BusinessDate | int, date | ✔ | Restoran başına günde bir kapanış (**benzersiz** indeks) |
| OpeningCash, ExpectedCash, CountedCash, Difference | decimal(18,2) | ✔ | Kasa: açılış, beklenen, sayılan, fark |
| GrossSales, CashTotal, CardTotal, MealCardTotal, OnlineTotal, OrderCount | decimal / int | ✔ | Kapanış anındaki günün özeti (sonradan değişse de korunur) |
| PeriodStart, PeriodEnd | datetime | | Kapanışın kapsadığı zaman aralığı |
| ClosedByUserId, ClosedByName, ClosedAt, UpdatedAt, Note | | | Kim, ne zaman kapattı; not |

### 4.10 `ChannelSettings` ve `ProductStockEvents`
| Tablo | Alanlar | Kısıt |
|---|---|---|
| `ChannelSettings` | Id, CompanyId, Channel, CommissionRate, UpdatedDate | (CompanyId, Channel) **benzersiz**; CommissionRate 0–100 (**CHECK**) |
| `ProductStockEvents` | Id, CompanyId, ProductId → AppProducts, IsAvailable, CreatedDate | Her "tükendi / satışa açıldı" değişikliğinde bir satır |

## 5. Durum değerleri

Durumlar veritabanında Türkçe sabit metin olarak tutulur ve kodda birebir karşılaştırılır; yazımı değiştirilmez.

| Alan | Değerler |
|---|---|
| `AppOrders.Status` | `Hazırlanıyor` → `Hazır` → `Servis Edildi` → `Tamamlandı`; paket: `Hazırlanıyor` → `Yolda` → `Tamamlandı`; her ikisinde `İptal` |
| `AppOrderDetails.ReturnReason` (iade değilse) | NULL (hazırlanıyor), `Hazır`, `Servis Edildi` |
| `AppTables.Status` | `Bos`, `Dolu` |
| `AppUsers.Role` | `Admin`, `Kasiyer`, `Garson`, `Kurye`, `Mutfak Şefi`, `Mutfak` |

"Açık sipariş" = durumu `Tamamlandı` ve `İptal` dışında olan sipariş.

```mermaid
stateDiagram-v2
    [*] --> Hazırlanıyor: CreateOrder
    Hazırlanıyor --> Hazır: mutfak tüm kalemleri hazırladı
    Hazır --> ServisEdildi: garson "servis ettim" (masa)
    Hazır --> Yolda: kurye yola çıktı (paket)
    ServisEdildi --> Hazırlanıyor: masaya yeni ürün eklendi
    ServisEdildi --> Tamamlandı: ödeme alındı
    Yolda --> Tamamlandı: teslim + tahsilat
    Hazırlanıyor --> İptal
    Tamamlandı --> [*]
    İptal --> [*]
    state "Servis Edildi" as ServisEdildi
```

## 6. Veri bütünlüğü

### 6.1 Yabancı anahtarlar
Uygulama tablolarında 28 yabancı anahtar tanımlıdır (demo aracının tablosu hariç). Silme davranışları:

| Davranış | İlişkiler | Neden |
|---|---|---|
| **NO ACTION** (silme engellenir) | Restorana bağlı tüm tablolar, `AppProducts → AppCategories`, `AppOrderDetails → AppProducts / AppOrders`, `AppOrders → AppUsers` (açan ve kurye) | Geçmiş siparişlerin ve raporların bozulmaması için |
| **CASCADE** (birlikte silinir) | `UserDevices → AppUsers`, `CostRecipeItems → CostRecipes`, `SalesForecasts → ForecastRuns` | Ebeveyn olmadan anlamı olmayan alt kayıtlar |

### 6.2 Benzersiz indeksler ve kısıtlar
| Tablo | Kural |
|---|---|
| `DailyClosings` | (CompanyId, BusinessDate) benzersiz – günde bir kapanış |
| `ChannelSettings` | (CompanyId, Channel) benzersiz; CommissionRate 0–100 |
| `UserDevices` | Token benzersiz |
| `FloorPlanSections` | (CompanyId, Section) benzersiz |
| `AppOrders` | `CourierId` üzerinde filtreli indeks (yalnız kuryesi olan siparişler) |

### 6.3 Kodda uygulanan bütünlük kuralları
| Kural | Nerede |
|---|---|
| Siparişi olan personel silinmez, pasif yapılır | `AdminController.DeleteStaff` |
| Ürünü olan kategori silinmez (pasif ürünler dahil) | `CategoryController.Delete` |
| Kategori adı restoran içinde tekil | `CategoryController.Create / Rename` |
| E-posta sistem genelinde tekil | `AuthController` (kayıt, personel ekleme) |
| Satır fiyatı istemciden alınmaz; adet 1–999 | `OrderController.CreateOrder` |
| `TotalAmount` artımlı güncellenir (eklenen ürün +, ödeme / iade −); kalemlerden yeniden hesaplanmaz | `OrderController`, `TableController` |
| Ödenmiş kalem (`PaidQuantity > 0`) iade edilemez, azaltılamaz | `TableController` |
| Ürünün satış durumu değişince stok geçmişi yazılır | `StockLog.RecordIfChanged` |

### 6.4 Bilinen eksikler
Şema canlı veritabanından incelenirken aşağıdaki eksikler bulundu. Kod bu kuralları uyguladığı için bugün
veri bozulması yoktur, ancak veritabanı düzeyinde güvence de olmalıdır:

| No | Eksik | Risk | Öneri |
|---|---|---|---|
| VT-01 | `AppOrders.TableId` için yabancı anahtar yok | Silinmiş masaya bağlı sipariş kalabilir | `FK_AppOrders_AppTables` eklenmeli (önce sahipsiz kayıt kontrolü) |
| VT-02 | `DailyClosings.ClosedByUserId` için yabancı anahtar yok | Kapanışı yapan kullanıcı doğrulanmaz | FK eklenmeli; ad zaten `ClosedByName`'de kopyalı |
| VT-03 | `AppUsers.Email` üzerinde benzersiz indeks yok | Eşzamanlı iki kayıtta aynı e-posta oluşabilir | Benzersiz indeks eklenmeli |
| VT-04 | `AppCategories.CompanyId` ve `AppProducts.CompanyId` boş olabiliyor | Şirketsiz kayıt hiçbir restoranda görünmez | Boş kayıt yoksa NOT NULL yapılmalı |
| VT-05 | `AppUsers.CompanyName`, `Companies.Name`'in kopyası | Restoran adı değişirse tutarsızlık | Kullanımdan kaldırılmalı |

Bu düzeltmeler web uygulamasını da etkilediği için ayrı bir adımda, kendi komut kaydıyla yapılacaktır.

## 7. Mobil ekran × tablo × işlem (CRUD)

C = oluşturma, R = okuma, U = güncelleme, D = silme / pasif yapma. Tüm işlemler sunucu üzerinden yapılır.

| Ekran | Tablolar ve işlemler | Durum |
|---|---|---|
| Giriş, İlk şifre | AppUsers R/U, UserDevices C | ✅ |
| Profil | AppUsers R/U | ✅ |
| Masalar, Masa detayı | AppTables R, AppOrders R, AppOrderDetails R | ✅ |
| Menü ve sepet | AppCategories R, AppProducts R, AppOrders C/U, AppOrderDetails C, AppTables U, ReceiptSettings / ReceiptPrinters R, PrintJobs C (mutfak fişi açıksa), ActivityLogs C | ✅ |
| Hazır siparişler | AppOrders R/U, AppOrderDetails R/U | ✅ |
| Teslimatlarım | AppOrders R/U, AppOrderDetails U | ✅ |
| Kayıt | Companies C, AppUsers C | ✅ |
| Şifremi unuttum | AppUsers U | ✅ |
| Teslimat geçmişi | AppOrders R | ✅ |
| Admin ana ekranı, Ciro | AppOrders R, AppOrderDetails R, ChannelSettings R | ✅ |
| Gün sonu | AppOrders R, AppOrderDetails R, DailyClosings R, OrderActionLogs R, Companies R | ✅ |
| Satış tahmini | ForecastRuns R, SalesForecasts R, AppProducts R, CostRecipes / CostRecipeItems / CostIngredients R | ✅ |
| Mutfak performansı, Mutfak raporu | AppOrders R, AppOrderDetails R, AppProducts R, AppCategories R, AppTables R | ✅ |
| Personel listesi / formu | AppUsers C/R/U/D(pasif), AppOrders R, ActivityLogs C | ✅ |
| Bildirimler | Notifications C (sunucu bildirim gönderirken) / R / U / D | ✅ |
| Ayarlar | Telefonda saklanır; bildirimi kapatmak UserDevices D | ✅ |

## 8. Eklenen tablo: `Notifications` (NTF-03, NTF-04)

Sunucu (`Helpers/PushNotifier`) telefona gönderdiği her bildirimi bu tabloya da yazar. Betik:
`Database/033_Notifications.sql` (2026-12-21).

| Alan | Tip | Z | Açıklama |
|---|---|---|---|
| Id | int | ✔ | Birincil anahtar |
| CompanyId | int | ✔ | → `Companies.Id` |
| UserId | int | ✔ | → `AppUsers.UserId` (alıcı); CASCADE |
| Type | nvarchar(30) | ✔ | Kurye: `assigned`, `unassigned`, `ready`, `notReady`, `cancelled`; garson: `itemsReady`, `notReady` |
| Title | nvarchar(100) | ✔ | Bildirim başlığı |
| Body | nvarchar(300) | ✔ | Bildirim metni |
| OrderId | int | | İlgili sipariş (dokununca açılacak ekran için). FK yoktur: demo siparişleri silinebilsin; sipariş yoksa ekran sade bir mesaj verir |
| IsRead | bit | ✔ | Varsayılan 0 |
| CreatedDate | datetime | ✔ | Varsayılan GETDATE() |
| ReadDate | datetime | | |

- İndeks: (UserId, IsRead, CreatedDate DESC) – okunmamış sayısı ve liste için.
- 30 günden eski kayıtlar, kullanıcıya yeni bildirim yazılırken silinir (tablo sınırsız büyümez).
- Kullanıcı yalnızca kendi bildirimlerini görür; sorgu `UserId = token'daki kullanıcı` ve `CompanyId` ile süzülür.
- İşletme silinirken (`Helpers/CompanyEraser`) bu tablo da silinir.

## 9. Şema değişikliği süreci

1. Değişiklik önce bu dokümana yazılır (gerekçe, alanlar, kısıtlar).
2. `Database/NNN_Konu.sql` adında, **tekrar çalıştırılabilir** bir betik yazılır: her adım kendi varlığını kontrol
   eder (`IF COL_LENGTH(...) IS NULL`, `IF OBJECT_ID(...) IS NULL`).
3. Betik `sqlcmd -S .\SQLEXPRESS -E -I -i <dosya>` ile çalıştırılır (`-I` zorunludur: filtreli indeksler
   `QUOTED_IDENTIFIER ON` ister).
4. EDMX modeli ve üretilen sınıf güncellenir; proje derlenir.
5. Canlı sunucuda aynı betik dağıtım sırasında çalıştırılır.
