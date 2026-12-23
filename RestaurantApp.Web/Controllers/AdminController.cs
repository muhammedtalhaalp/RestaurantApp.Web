using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Web;
using System.Web.Mvc;

namespace RestaurantApp.Web.Controllers
{
    [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
    public class AdminController : TenantController
    {
        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();
        private const int MaxProductImageBytes = 5 * 1024 * 1024;

        // Ürün fotoğrafı yalnızca UploadProductImage'ın verdiği adres ya da varsayılan resim olabilir.
        // İstemcinin yazdığı başka bir adres (dış site, "javascript:", tırnaklı metin) kaydedilmez.
        private const string DefaultProductImage = "/Content/images/default-food.png";
        private static readonly System.Text.RegularExpressions.Regex ProductImagePath =
            new System.Text.RegularExpressions.Regex(@"^/Content/images/products/[A-Za-z0-9-]+\.(jpg|jpeg|png|gif|webp|jfif)$");

        private static bool IsValidProductImage(string url)
        {
            return url == DefaultProductImage || (url != null && ProductImagePath.IsMatch(url));
        }
        private const decimal MaxProductPrice = 1000000m;

        
        private static readonly string[] StaffRoles = { "Mutfak Şefi", "Mutfak", "Kasiyer", "Garson", "Kurye" };

        private bool IsOwnCategory(int categoryId)
        {
            int companyId = CurrentCompanyId;
            return db.AppCategories.Any(c => c.CategoryId == categoryId && c.CompanyId == companyId);
        }

        [JwtAuthorize(Roles = "Admin")]
        public ActionResult Index()
        {
            return View();
        }

        [JwtAuthorize(Roles = "Admin")]
        public ActionResult Dashboard()
        {
            return View();
        }

        [JwtAuthorize(Roles = "Admin")]
        public ActionResult FinancialReports()
        {
            return View();
        }

        [JwtAuthorize(Roles = "Admin")]
        public ActionResult StaffManagement()
        {
            return View();
        }

        // Eski adres; sayfa garson ve kasiyerle ortak oldu (Order/OrderTracking)
        public ActionResult OrderTracking()
        {
            return RedirectToAction("OrderTracking", "Order");
        }

        #region PERSONEL İŞLEMLERİ

        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult GetStaffList(bool includeInactive = false)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var allowedRoles = StaffRoles;

                // Varsayılan yalnız aktif personel; includeInactive ile işten ayrılanlar (pasife alınanlar) da gelir
                var staffList = db.AppUsers
                    .Where(u => u.CompanyId == companyId && (u.IsActive || includeInactive) && allowedRoles.Contains(u.Role))
                    .Select(u => new
                    {
                        id = u.UserId,
                        fullName = u.FullName,
                        email = u.Email,
                        role = u.Role,
                        avatar = u.AvatarKey,
                        isActive = u.IsActive
                    }).ToList();

                return Json(new { success = true, data = staffList }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Personeller yüklenirken hata oluştu: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        // Personel ekleme ve düzenleme formunun ortak denetimi; boşlukları kırpar, hata yoksa null döner
        private static string CheckStaffForm(ref string fullName, ref string email, string role)
        {
            fullName = (fullName ?? "").Trim();
            email = (email ?? "").Trim();
            if (fullName.Length == 0 || email.Length == 0 || string.IsNullOrWhiteSpace(role))
            {
                return "Lütfen tüm alanları eksiksiz doldurun.";
            }
            if (fullName.Length > 100 || email.Length > 150 || !System.Text.RegularExpressions.Regex.IsMatch(email, @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
            {
                return "Ad soyad ya da e-posta geçersiz.";
            }
            return StaffRoles.Contains(role) ? null : "Geçersiz personel rolü.";
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult AddStaff(string FullName, string Email, string Role)
        {
            try
            {
                string formError = CheckStaffForm(ref FullName, ref Email, Role);
                if (formError != null)
                {
                    return Json(new { success = false, message = formError });
                }

                bool isExist = db.AppUsers.Any(u => u.Email == Email || u.Username == Email);
                if (isExist)
                {
                    return Json(new { success = false, message = "Bu e-posta adresiyle zaten kayıtlı bir personel bulunmaktadır." });
                }

                string generatedPassword = PasswordHasher.GenerateNumericCode(6);

                // Personel, ekleyen Admin'in şirketine bağlanır
                int currentCompanyId = CurrentCompanyId;
                var company = db.Companies.FirstOrDefault(c => c.Id == currentCompanyId);
                string currentCompanyName = company != null ? company.Name : null;

                var newStaff = new AppUsers
                {
                    FullName = FullName,
                    Username = Email,
                    Email = Email,
                    PasswordHash = PasswordHasher.Hash(generatedPassword),
                    Role = Role,
                    IsActive = true,
                    CreatedDate = DateTime.Now,
                    CompanyId = currentCompanyId,
                    CompanyName = currentCompanyName,
                    // Geçici şifre e-postayla gider; personel ilk girişte kendi şifresini belirler
                    MustChangePassword = true
                };

                db.AppUsers.Add(newStaff);
                Log(db, ActivityLog.Staff, "Personel ekledi", $"{FullName} · {Role}");
                db.SaveChanges();

                bool mailSent = EmailHelper.SendWelcomeEmail(Email, FullName, generatedPassword, Role);

                if (mailSent)
                {
                    return Json(new { success = true, message = "Personel eklendi ve 6 haneli giriş şifresi e-posta adresine gönderildi." });
                }
                else
                {
                    return Json(new { success = true, message = "Personel kaydedildi fakat e-posta gönderilirken bir sorun oluştu. Geçici Şifre: " + generatedPassword });
                }
            }
            catch (System.Data.Entity.Validation.DbEntityValidationException dbEx)
            {
                var errorMessages = dbEx.EntityValidationErrors
                        .SelectMany(x => x.ValidationErrors)
                        .Select(x => x.PropertyName + ": " + x.ErrorMessage);

                string fullErrorMessage = string.Join(" | ", errorMessages);
                return Json(new { success = false, message = "Doğrulama Hatası: " + fullErrorMessage });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Personel eklenirken hata oluştu: " + ErrorLog.Hide(ex) });
            }
        }

        // Personelin adı, e-postası ve rolü. Yalnız personel rolleri (StaffRoles) düzenlenir: Admin hesapları bu
        // action'la bulunmaz, kimse Admin yapılamaz ve Admin kendi rolünü değiştiremez.
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult UpdateStaff(int id, string FullName, string Email, string Role)
        {
            try
            {
                string formError = CheckStaffForm(ref FullName, ref Email, Role);
                if (formError != null)
                {
                    return Json(new { success = false, message = formError });
                }

                var staff = db.AppUsers.FirstOrDefault(u => u.UserId == id && u.CompanyId == CurrentCompanyId && StaffRoles.Contains(u.Role));
                if (staff == null)
                {
                    return Json(new { success = false, message = "Personel bulunamadı." });
                }

                bool emailTaken = db.AppUsers.Any(u => u.UserId != staff.UserId && (u.Email == Email || u.Username == Email));
                if (emailTaken)
                {
                    return Json(new { success = false, message = "Bu e-posta adresi başka bir hesapta kullanılıyor." });
                }

                bool roleChanged = staff.Role != Role;
                string changes = ActivityText.Join(
                    ActivityText.Change("Ad", staff.FullName, FullName),
                    ActivityText.Change("E-posta", staff.Email, Email),
                    ActivityText.Change("Rol", staff.Role, Role));
                if (changes != null) Log(db, ActivityLog.Staff, "Personeli düzenledi", ActivityText.Join(staff.FullName, changes));
                // Kullanıcı adı e-postayla açılmışsa (AddStaff) birlikte değişir; giriş yeni e-postayla yapılır
                if (string.Equals(staff.Username, staff.Email, StringComparison.OrdinalIgnoreCase))
                {
                    staff.Username = Email;
                }
                staff.FullName = FullName;
                staff.Email = Email;
                staff.Role = Role;
                db.SaveChanges();

                // Rol değişince elindeki token en geç bir sonraki istekte geçersiz olur; yeni rolle yeniden giriş yapar
                UserStatus.Forget(staff.UserId);

                return Json(new
                {
                    success = true,
                    message = roleChanged
                        ? "Personel güncellendi. Rolü değiştiği için uygulamadan çıkış yapılacak; yeni rolüyle tekrar giriş yapmalı."
                        : "Personel bilgileri güncellendi."
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Personel güncellenirken hata oluştu: " + ErrorLog.Hide(ex) });
            }
        }

        // Pasife alınmış personeli yeniden etkinleştirir (DeleteStaff geçmiş siparişi olanı silmez, pasife alır)
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult ActivateStaff(int id)
        {
            try
            {
                var staff = db.AppUsers.FirstOrDefault(u => u.UserId == id && u.CompanyId == CurrentCompanyId && StaffRoles.Contains(u.Role));
                if (staff == null)
                {
                    return Json(new { success = false, message = "Personel bulunamadı." });
                }
                if (staff.IsActive)
                {
                    return Json(new { success = true, message = "Personel zaten aktif." });
                }

                staff.IsActive = true;
                Log(db, ActivityLog.Staff, "Personeli geri aldı", $"{staff.FullName} · {staff.Role}");
                db.SaveChanges();
                UserStatus.Forget(staff.UserId);
                return Json(new { success = true, message = "Personel yeniden aktif; eski şifresiyle giriş yapabilir." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Personel etkinleştirilirken hata oluştu: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult DeleteStaff(int id)
        {
            try
            {
                // Sadece kendi şirketindeki personel silinebilir (Admin hesapları bu ekrandan silinemez)
                var staff = db.AppUsers.FirstOrDefault(u => u.UserId == id && u.CompanyId == CurrentCompanyId && StaffRoles.Contains(u.Role));
                if (staff == null)
                {
                    return Json(new { success = false, message = "Silinmek istenen personel bulunamadı." });
                }

                // Siparişi açan veya teslim eden personel silinemez (geçmiş kayıtlar ona bağlı): pasife alınır,
                // böylece giriş yapamaz ve listede görünmez ama raporlar bozulmaz
                bool hasOrders = db.AppOrders.Any(o => o.UserId == id || o.CourierId == id);
                if (hasOrders)
                {
                    staff.IsActive = false;
                    Log(db, ActivityLog.Staff, "Personelin hesabını kapattı", $"{staff.FullName} · {staff.Role}", alert: true);
                    db.SaveChanges();
                    UserStatus.Forget(staff.UserId);
                    return Json(new { success = true, message = "Personelin hesabı kapatıldı, artık giriş yapamaz. Geçmiş siparişleri olduğu için adı raporlarda kalır." });
                }

                Log(db, ActivityLog.Staff, "Personeli sildi", $"{staff.FullName} · {staff.Role}", alert: true);
                db.AppUsers.Remove(staff);
                db.SaveChanges();
                UserStatus.Forget(id);

                return Json(new { success = true, message = "Personel başarıyla silindi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Personel silinirken hata oluştu: " + ErrorLog.Hide(ex) });
            }
        }

        #endregion

        #region MUTFAK RAPORU İŞLEMLERİ

        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult GetFinancialData(string period)
        {
            try
            {
                int companyId = CurrentCompanyId;
                DateTime now = DateTime.Now;
                DateTime startOfToday = now.Date;
                DateTime endOfToday = now.Date.AddDays(1).AddTicks(-1);

                // Ciro = sipariş değeri (tahsil edilen + kalan borç). TotalAmount tek başına kalan borçtur.
                // Grafiklerin kapsadığı en geniş aralıktaki siparişler bir kez çekilip bellekte gruplanır.
                const int TrendDays = 12;   // özet kartlarındaki eğilim çizgisi: son 12 gün (bugün dahil)
                DateTime rangeStart = new DateTime(now.Year, now.Month, 1).AddMonths(-5);
                if (now.Date.AddDays(-(TrendDays - 1)) < rangeStart) rangeStart = now.Date.AddDays(-(TrendDays - 1));

                var rangeOrders = db.AppOrders
                    .Where(o => o.CompanyId == companyId && o.CreatedDate >= rangeStart && o.CreatedDate <= endOfToday && o.Status != "İptal")
                    .ToList();

                Func<DateTime, DateTime, decimal> revenueBetween = (from, to) =>
                    rangeOrders.Where(o => o.CreatedDate >= from && o.CreatedDate <= to).Sum(o => OrderAmounts.Value(o));

                var todayOrders = rangeOrders
                    .Where(o => o.CreatedDate >= startOfToday && o.CreatedDate <= endOfToday)
                    .ToList();

                decimal todayRevenue = todayOrders.Sum(o => OrderAmounts.Value(o));
                int todayOrderCount = todayOrders.Count;
                decimal avgOrderAmount = todayOrderCount > 0 ? (todayRevenue / todayOrderCount) : 0;

                var topProductToday = db.AppOrderDetails
                    .Where(d => d.AppOrders.CompanyId == companyId && d.AppOrders.CreatedDate >= startOfToday && d.AppOrders.CreatedDate <= endOfToday && d.AppOrders.Status != "İptal"
                             && !d.AppProducts.AppCategories.SoldByPiece)   // içecek gibi adetle satılanlar "en çok satan" sayılmaz
                    .GroupBy(d => d.AppProducts.ProductName)
                    .Select(g => new { ProductName = g.Key, TotalQty = g.Sum(x => x.Quantity) })
                    .OrderByDescending(x => x.TotalQty)
                    .FirstOrDefault();

                string topSellingProductName = topProductToday != null ? topProductToday.ProductName : "Henüz Yok";

                // Karşılaştırma: dünün aynı saatine kadar (gün henüz bitmediği için dünün tamamıyla karşılaştırılmaz)
                DateTime yesterdayStart = startOfToday.AddDays(-1);
                DateTime yesterdaySameTime = now.AddDays(-1);
                var yesterdayOrders = rangeOrders.Where(o => o.CreatedDate >= yesterdayStart && o.CreatedDate <= yesterdaySameTime).ToList();
                decimal yesterdayRevenue = yesterdayOrders.Sum(o => OrderAmounts.Value(o));
                int yesterdayOrderCount = yesterdayOrders.Count;
                decimal yesterdayAvg = yesterdayOrderCount > 0 ? yesterdayRevenue / yesterdayOrderCount : 0;

                // Eğilim: son TrendDays günün günlük cirosu, sipariş sayısı ve ortalama adisyonu (bugün dahil, kısmi gün)
                var trendLabels = new List<string>();
                var trendRevenue = new List<decimal>();
                var trendCount = new List<int>();
                var trendAvg = new List<decimal>();
                for (int i = TrendDays - 1; i >= 0; i--)
                {
                    DateTime day = startOfToday.AddDays(-i);
                    var dayOrders = rangeOrders.Where(o => o.CreatedDate >= day && o.CreatedDate < day.AddDays(1)).ToList();
                    decimal rev = dayOrders.Sum(o => OrderAmounts.Value(o));
                    trendLabels.Add(day.ToString("dd MMM"));
                    trendRevenue.Add(rev);
                    trendCount.Add(dayOrders.Count);
                    trendAvg.Add(dayOrders.Count > 0 ? Math.Round(rev / dayOrders.Count, 2) : 0);
                }

                List<string> revenueLabels = new List<string>();
                List<decimal?> revenueValues = new List<decimal?>();   // henüz başlamamış dilim null (grafikte boş)

                if (period == "weekly")
                {
                    for (int i = 6; i >= 0; i--)
                    {
                        DateTime day = now.Date.AddDays(-i);
                        DateTime dayStart = day;
                        DateTime dayEnd = day.AddDays(1).AddTicks(-1);

                        decimal dayRev = revenueBetween(dayStart, dayEnd);

                        revenueLabels.Add(day.ToString("dd MMM ddd"));
                        revenueValues.Add(dayRev);
                    }
                }
                else if (period == "monthly")
                {
                    for (int i = 5; i >= 0; i--)
                    {
                        DateTime mStart = new DateTime(now.Year, now.Month, 1).AddMonths(-i);
                        DateTime mEnd = mStart.AddMonths(1).AddTicks(-1);

                        decimal monthRev = revenueBetween(mStart, mEnd);

                        revenueLabels.Add(mStart.ToString("MMM yyyy"));
                        revenueValues.Add(monthRev);
                    }
                }
                else
                {
                    for (int hour = 8; hour <= 23; hour += 2)
                    {
                        DateTime hStart = startOfToday.AddHours(hour);
                        DateTime hEnd = startOfToday.AddHours(hour + 2).AddTicks(-1);

                        revenueLabels.Add($"{hour:D2}:00-{(hour + 2):D2}:00");
                        revenueValues.Add(hStart > now ? (decimal?)null : revenueBetween(hStart, hEnd));
                    }
                }

                DateTime thirtyDaysAgo = startOfToday.AddDays(-29);   // bugün dahil 30 gün
                var top5Products = db.AppOrderDetails
                    .Where(d => d.AppOrders.CompanyId == companyId && d.AppOrders.CreatedDate >= thirtyDaysAgo && d.AppOrders.Status != "İptal"
                             && !d.IsReturned && !d.AppProducts.AppCategories.SoldByPiece)
                    .GroupBy(d => d.AppProducts.ProductName)
                    .Select(g => new
                    {
                        ProductName = g.Key ?? "Bilinmeyen Ürün",
                        TotalQuantity = g.Sum(x => x.Quantity)
                    })
                    .OrderByDescending(x => x.TotalQuantity)
                    .Take(5)
                    .ToList();

                // Saatlik yoğunluk: bugünün siparişleri saat saat (08:00–23:00); henüz gelmemiş saatler null
                List<string> hourlyLabels = new List<string>();
                List<int?> hourlyOrderCounts = new List<int?>();
                for (int h = 8; h <= 23; h++)
                {
                    DateTime hStart = startOfToday.AddHours(h);
                    hourlyLabels.Add($"{h:D2}:00");
                    hourlyOrderCounts.Add(hStart > now ? (int?)null : todayOrders.Count(o => o.CreatedDate >= hStart && o.CreatedDate < hStart.AddHours(1)));
                }

                var result = new
                {
                    todayRevenue = todayRevenue,
                    todayOrderCount = todayOrderCount,
                    avgOrderAmount = avgOrderAmount,
                    topSellingProduct = topSellingProductName,
                    topSellingQuantity = topProductToday != null ? topProductToday.TotalQty : 0,
                    comparison = new
                    {
                        label = "dünün bu saatine göre",
                        revenue = yesterdayRevenue,
                        orderCount = yesterdayOrderCount,
                        avgOrderAmount = yesterdayAvg
                    },
                    trend = new { labels = trendLabels, revenue = trendRevenue, orderCount = trendCount, avgOrderAmount = trendAvg },
                    revenueChart = new { labels = revenueLabels, data = revenueValues },
                    topProductsChart = new { labels = top5Products.Select(x => x.ProductName).ToList(), data = top5Products.Select(x => x.TotalQuantity).ToList() },
                    hourlyChart = new { labels = hourlyLabels, data = hourlyOrderCounts }
                };

                return Json(new { success = true, data = result }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Finansal veriler hesaplanırken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        // Kanal bazında ciro: brüt (sipariş değeri), platform komisyonu (sipariş anındaki oranla) ve net.
        // period: "today" (varsayılan), "week" (son 7 gün), "month" (son 30 gün). Salon siparişleri "Masa" satırında.
        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult GetChannelReport(string period)
        {
            try
            {
                int companyId = CurrentCompanyId;
                DateTime today = DateTime.Today;
                DateTime since = period == "month" ? today.AddDays(-29) : (period == "week" ? today.AddDays(-6) : today);

                var orders = db.AppOrders
                    .Where(o => o.CompanyId == companyId && o.CreatedDate >= since && o.Status != "İptal")
                    .ToList();

                var rows = orders
                    .GroupBy(o => o.OrderType == "PaketServis" ? (o.OrderChannel ?? DeliveryOptions.ChannelPhone) : "Masa")
                    .Select(g =>
                    {
                        decimal gross = g.Sum(o => OrderAmounts.Value(o));
                        decimal commission = g.Sum(o => DeliveryOptions.CommissionAmount(o));
                        return new
                        {
                            channel = g.Key,
                            label = g.Key == "Masa" ? "Salon (Masa)" : DeliveryOptions.ChannelLabel(g.Key),
                            isPlatform = DeliveryOptions.IsPlatform(g.Key),
                            orderCount = g.Count(),
                            gross = gross,
                            commission = commission,
                            net = gross - commission,
                            averageRate = gross > 0 ? Math.Round(commission / gross * 100, 1) : 0
                        };
                    })
                    .OrderByDescending(r => r.gross)
                    .ToList();

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        rows = rows,
                        totals = new
                        {
                            orderCount = rows.Sum(r => r.orderCount),
                            gross = rows.Sum(r => r.gross),
                            commission = rows.Sum(r => r.commission),
                            net = rows.Sum(r => r.net),
                            averageTicket = orders.Count > 0 ? Math.Round(rows.Sum(r => r.gross) / orders.Count, 2) : 0
                        },
                        // Aynı siparişlerin ödeme türleri; toplamı brüt tutara eşittir (mobil Ciro ekranı kullanır)
                        payments = new
                        {
                            cash = orders.Sum(o => o.CashAmount ?? 0),
                            card = orders.Sum(o => o.CreditCardAmount ?? 0),
                            mealCard = orders.Sum(o => o.MealCardAmount ?? 0),
                            online = orders.Sum(o => o.OnlineAmount ?? 0),
                            unpaid = orders.Sum(o => o.TotalAmount)
                        }
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Kanal raporu hesaplanırken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public ActionResult KitchenReport()
        {
            return View();
        }

        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]   // yalnız Admin'in Mutfak Raporu sayfası kullanır; günün cirosunu içerir
        public JsonResult GetKitchenReportByDate(string reportDate)
        {
            try
            {
                DateTime targetDate;
                if (!DateTime.TryParse(reportDate, out targetDate))
                {
                    targetDate = DateTime.Today;
                }

                int companyId = CurrentCompanyId;
                DateTime startOfDay = targetDate.Date;
                DateTime endOfDay = targetDate.Date.AddDays(1).AddTicks(-1);

                var queryOrders = db.AppOrders
                    .Where(o => o.CompanyId == companyId && o.CreatedDate >= startOfDay && o.CreatedDate <= endOfDay)
                    .OrderByDescending(o => o.CreatedDate)
                    .ToList();

                var reportData = queryOrders.Select(o =>
                {
                    // 1. İLK SİPARİŞ ZAMANI (Doğrudan bu müşterinin/adisyonun kendi açılış saati)
                    string firstOrderTime = o.CreatedDate.ToString("HH:mm");

                    // 2. TESLİMAT ZAMANI (DeliveredDate)
                    string lastDeliveryTime = o.DeliveredDate.HasValue
                        ? o.DeliveredDate.Value.ToString("HH:mm")
                        : "--:--";

                    // 3. MASA BOŞALMA ZAMANI (CompletedDate)
                    string tableClosedTime = o.CompletedDate.HasValue
                        ? o.CompletedDate.Value.ToString("HH:mm")
                        : "--:--";

                    return new
                    {
                        orderId = o.OrderId,
                        orderType = o.OrderType,
                        status = o.Status,
                        cancelReason = o.CancelReason,
                        orderTime = o.CreatedDate.ToString("HH:mm"),
                        readyTime = o.ReadyDate.HasValue ? o.ReadyDate.Value.ToString("HH:mm") : "--:--",
                        firstOrderTime = firstOrderTime,
                        lastDeliveryTime = lastDeliveryTime,
                        tableClosedTime = tableClosedTime,
                        title = o.OrderType == "Masa" && o.AppTables != null ? o.AppTables.TableNumber : "Paket Servis",
                        deliveryAddress = o.DeliveryAddress,
                        totalAmount = OrderAmounts.Value(o),
                        orderNote = o.OrderNote,
                        items = o.AppOrderDetails.Select(d => new
                        {
                            productId = d.ProductId,
                            productName = d.AppProducts != null ? d.AppProducts.ProductName : "Bilinmeyen Ürün",
                            quantity = d.Quantity,
                            unitPrice = d.UnitPrice,
                            totalLinePrice = d.Quantity * d.UnitPrice,
                            isReturned = d.IsReturned,
                            returnReason = d.ReturnReason
                        }).ToList()
                    };
                }).ToList();

                // İptal edilen sipariş listede görünür ama günün toplamına girmez
                var counted = queryOrders.Where(o => o.Status != "İptal").ToList();
                return Json(new
                {
                    success = true,
                    date = startOfDay.ToString("yyyy-MM-dd"),
                    today = DateTime.Today.ToString("yyyy-MM-dd"),
                    summary = new
                    {
                        orderCount = counted.Count,
                        tableOrders = counted.Count(o => o.OrderType != "PaketServis"),
                        deliveryOrders = counted.Count(o => o.OrderType == "PaketServis"),
                        cancelledOrders = queryOrders.Count - counted.Count,
                        totalAmount = counted.Sum(o => OrderAmounts.Value(o))
                    },
                    data = reportData
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Rapor çekilirken hata oluştu: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        #endregion

        #region MASA VE KROKİ İŞLEMLERİ

        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public ActionResult TableManagement()
        {
            var tables = db.AppTables.Where(t => t.IsActive && t.CompanyId == CurrentCompanyId).ToList();
            return View(tables);
        }

        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public ActionResult FloorPlanManagement()
        {
            // Kroki verisi sayfadan /FloorPlan/GetFloorPlan ile alınır
            return View();
        }

        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult GetTables()
        {
            try
            {
                int companyId = CurrentCompanyId;

                var tables = TableOrder.Sort(db, companyId, db.AppTables.Where(t => t.IsActive && t.CompanyId == companyId))
                    .Select(t =>
                    {
                        var activeOrders = db.AppOrders
                            .Where(o => o.TableId == t.TableId && o.CompanyId == companyId && o.Status != "Tamamlandı" && o.Status != "İptal")
                            .OrderBy(o => o.CreatedDate)
                            .ToList();

                        // TotalAmount kalan borçtur
                        decimal currentTotal = activeOrders.Sum(o => o.TotalAmount);

                        // Kısmi ödeme "ödendi" sayılmaz: kalan borç sıfırlandıysa ödenmiştir
                        bool isPaid = activeOrders.Any() && currentTotal <= 0;

                        string firstOrderTime = "--:--";
                        string lastDeliveryTime = "--:--";
                        int idleMinutes = 0;

                        if (activeOrders.Any())
                        {
                            var firstOrder = activeOrders.First();
                            firstOrderTime = firstOrder.CreatedDate.ToString("HH:mm");

                            var lastDelivered = activeOrders.Where(o => o.DeliveredDate.HasValue).Max(o => o.DeliveredDate);
                            if (lastDelivered.HasValue)
                            {
                                lastDeliveryTime = lastDelivered.Value.ToString("HH:mm");
                            }

                            // Boşta kalma süresi masaya en son ürün eklendiği andan itibaren hesaplanır
                            DateTime lastActivity = activeOrders
                                .SelectMany(o => o.AppOrderDetails)
                                .Select(d => (DateTime?)d.CreatedDate)
                                .Max() ?? activeOrders.Last().CreatedDate;

                            idleMinutes = (int)(DateTime.Now - lastActivity).TotalMinutes;
                            if (idleMinutes < 0) idleMinutes = 0;
                        }

                        return new
                        {
                            tableId = t.TableId,
                            tableNumber = t.TableNumber,
                            status = t.Status ?? "Bos",
                            currentAmount = currentTotal,
                            isPaid = isPaid, // EKLENEN KRİTİK ALAN: Frontend'in "ÖDEME ALINDI / DOLU" rozetini çizmesini sağlar
                            section = t.Section ?? "Salon",
                            shape = t.Shape ?? "Square",
                            posX = t.PosX ?? 50,
                            posY = t.PosY ?? 50,
                            width = t.Width ?? 75,
                            height = t.Height ?? 75,
                            firstOrderTime = firstOrderTime,
                            lastDeliveryTime = lastDeliveryTime,
                            idleMinutes = idleMinutes
                        };
                    }).ToList();

                return Json(new { success = true, data = tables }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İşlem yapılamadı: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult AddTable(string tableNumber, string section)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(tableNumber))
                {
                    return Json(new { success = false, message = "Masa adı/numarası boş olamaz." });
                }

                string targetSection = string.IsNullOrWhiteSpace(section) ? "Salon" : section.Trim();

                var existingTable = db.AppTables.FirstOrDefault(t => t.TableNumber == tableNumber && t.CompanyId == CurrentCompanyId && t.IsActive);
                if (existingTable != null)
                {
                    return Json(new { success = false, message = "Bu masa numarası zaten kayıtlı!" });
                }

                var newTable = new AppTables
                {
                    CompanyId = CurrentCompanyId,
                    TableNumber = tableNumber,
                    Section = targetSection,
                    Status = "Bos",
                    IsActive = true,
                    Shape = "Square",
                    PosX = 50,
                    PosY = 50,
                    Width = 75,
                    Height = 75
                };

                db.AppTables.Add(newTable);
                Log(db, ActivityLog.Settings, "Masa ekledi", $"{tableNumber} · {targetSection}");
                db.SaveChanges();

                return Json(new { success = true, message = "Masa başarıyla eklendi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult DeleteTable(int id)
        {
            try
            {
                var table = db.AppTables.FirstOrDefault(t => t.TableId == id && t.CompanyId == CurrentCompanyId);
                if (table == null)
                {
                    return Json(new { success = false, message = "Masa bulunamadı." });
                }

                bool hasOpenOrders = db.AppOrders.Any(o => o.TableId == id && o.Status != "Tamamlandı" && o.Status != "İptal");
                if (hasOpenOrders)
                {
                    return Json(new { success = false, message = "Bu masada açık sipariş var. Önce hesabı kapatıp masayı boşaltınız." });
                }

                table.IsActive = false;
                Log(db, ActivityLog.Settings, "Masayı sildi", $"{table.TableNumber} · {table.Section ?? "Salon"}", alert: true);
                db.SaveChanges();

                return Json(new { success = true, message = "Masa silindi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) });
            }
        }

        // QR MENÜ: müşterinin telefonla okuttuğu menü bağlantıları (Views/Admin/QrMenu.cshtml)
        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public ActionResult QrMenu()
        {
            return View();
        }

        // Bütün masalarda kullanılan tek menü QR'ı (?companyId=). Eskiden basılmış masa QR'ları (?tableId=) da çalışır.
        // QR görseli bağlantıdan dış servisle üretilir; bağlantıda yalnızca restoran numarası vardır.
        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult GetQrCode()
        {
            try
            {
                int companyId = CurrentCompanyId;
                var company = db.Companies.Where(c => c.Id == companyId).Select(c => new { c.Name, c.LogoUrl }).FirstOrDefault();
                string menuUrl = $"{Request.Url.Scheme}://{Request.Url.Authority}/Menu/Index?companyId={companyId}";

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        companyName = string.IsNullOrWhiteSpace(company?.Name) ? "Restoran" : company.Name,
                        logoUrl = company?.LogoUrl,
                        menuUrl = menuUrl,
                        qrImageUrl = $"https://quickchart.io/qr?text={Url.Encode(menuUrl)}&size=600&margin=1",
                        tableCount = db.AppTables.Count(t => t.CompanyId == companyId && t.IsActive)
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "QR kodu hazırlanırken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        #endregion

        #region SİPARİŞ TAKİP İŞLEMLERİ

        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult GetPendingDeliveryOrders()
        {
            try
            {
                // Masada hazır ürünü bulunan veya mutfakta hazırlanmakta olan aktif siparişleri listele.
                // Paket servis siparişleri burada değil, Paket Servis ekranında (DeliveryController) yönetilir.
                int companyId = CurrentCompanyId;
                var pendingOrders = db.AppOrders
                    .Where(o => o.CompanyId == companyId && o.OrderType != "PaketServis" && o.Status != "Tamamlandı" && o.Status != "İptal" &&
                                o.AppOrderDetails.Any(d => !d.IsReturned && d.ReturnReason != "Servis Edildi"))
                    .OrderByDescending(o => o.CreatedDate)
                    .ToList()
                    .Select(o =>
                    {
                        var waiting = o.AppOrderDetails.Where(d => !d.IsReturned && d.ReturnReason != "Servis Edildi").ToList();
                        bool hasReadyItems = waiting.Any(d => d.ReturnReason == "Hazır");

                        return new
                        {
                            orderId = o.OrderId,
                            orderType = o.OrderType,
                            status = hasReadyItems ? "Hazır" : "Hazırlanıyor",
                            // Henüz servis edilmemiş ürünler (hazır olanlar önce) ve en eskisinin bekleme süresi
                            waitMinutes = Math.Max(0, (int)(DateTime.Now - waiting.Min(d => d.CreatedDate)).TotalMinutes),
                            items = waiting.OrderByDescending(d => d.ReturnReason == "Hazır").ThenBy(d => d.OrderDetailId)
                                .Select(d => new { name = d.AppProducts != null ? d.AppProducts.ProductName : "Bilinmeyen Ürün", quantity = d.Quantity, isReady = d.ReturnReason == "Hazır" }).ToList(),
                            tableName = o.OrderType == "Masa" && o.AppTables != null ? o.AppTables.TableNumber : "Paket Servis",
                            deliveryAddress = o.DeliveryAddress,
                            orderDate = o.CreatedDate.ToString("HH:mm"),
                            totalAmount = o.TotalAmount
                        };
                    }).ToList();

                return Json(new { success = true, data = pendingOrders }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Siparişler çekilirken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult GetOrderDetails(int orderId)
        {
            try
            {
                var order = db.AppOrders.FirstOrDefault(o => o.OrderId == orderId && o.CompanyId == CurrentCompanyId);
                if (order == null)
                {
                    return Json(new { success = false, message = "Sipariş bulunamadı." }, JsonRequestBehavior.AllowGet);
                }

                // Garson sipariş detayında masaya ait tüm aktif ürünleri ve durumlarını göster
                var items = order.AppOrderDetails
                    .Where(d => !d.IsReturned)
                    .Select(d => new
                    {
                        orderDetailId = d.OrderDetailId,
                        productName = d.AppProducts != null ? d.AppProducts.ProductName : "Bilinmeyen Ürün",
                        quantity = d.Quantity,
                        unitPrice = d.UnitPrice,
                        totalPrice = d.Quantity * d.UnitPrice,
                        itemStatus = d.ReturnReason == "Hazır" ? "Hazır" : (d.ReturnReason == "Servis Edildi" ? "Servis Edildi" : "Hazırlanıyor")
                    }).ToList();

                bool hasReadyItems = items.Any(x => x.itemStatus == "Hazır");

                var orderData = new
                {
                    orderId = order.OrderId,
                    orderType = order.OrderType,
                    status = hasReadyItems ? "Hazır" : (items.All(x => x.itemStatus == "Servis Edildi") ? "Servis Edildi" : "Hazırlanıyor"),
                    tableName = order.OrderType == "Masa" && order.AppTables != null ? order.AppTables.TableNumber : "Paket Servis",
                    orderTime = order.CreatedDate.ToString("HH:mm"),
                    totalAmount = items.Sum(x => x.totalPrice),
                    items = items
                };

                return Json(new { success = true, data = orderData }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Sipariş detayı çekilemedi: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult DeleteOrderItem(int orderDetailId, string reason)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(reason))
                {
                    return Json(new { success = false, message = "Lütfen silme sebebini seçin." });
                }

                var detail = db.AppOrderDetails.FirstOrDefault(d => d.OrderDetailId == orderDetailId);
                if (detail == null)
                {
                    return Json(new { success = false, message = "Silinmek istenen ürün kalemi bulunamadı." });
                }

                var order = db.AppOrders.FirstOrDefault(o => o.OrderId == detail.OrderId && o.CompanyId == CurrentCompanyId);
                if (order == null)
                {
                    return Json(new { success = false, message = "Bağlı sipariş bulunamadı." });
                }

                // Durum ürün bazında kontrol edilir (ReturnReason == null => mutfakta hazırlanıyor)
                if (detail.IsReturned || detail.ReturnReason != null)
                {
                    return Json(new { success = false, message = "Yalnızca 'Hazırlanıyor' aşamasındaki ürünleri azaltabilir veya silebilirsiniz." });
                }

                if (detail.Quantity - 1 < detail.PaidQuantity)
                {
                    return Json(new { success = false, message = "Ödemesi alınmış ürün adedi azaltılamaz." });
                }

                // TotalAmount kalan borçtur: yeniden hesaplanmaz, silinen ürün tutarı kadar düşülür
                if (detail.UnitPrice > order.TotalAmount)
                {
                    return Json(new { success = false, message = "Bu ürünün tutarı masanın kalan borcundan fazla. Ödeme alınmış ya da indirim yapılmış hesapta ürün silinemez." });
                }

                ActionLog.Add(db, order, CurrentCompanyId, CurrentUserId, ActionLog.ItemDeleted, detail.UnitPrice, reason, detail, 1);
                order.TotalAmount -= detail.UnitPrice;

                // Önce basılmamış adet düşülür; basılmış bir adet gidiyorsa mutfağa iptal fişi çıkar
                int printedLeft = detail.Quantity > 1 ? KitchenPrint.AfterRemoval(detail.KitchenPrintedQuantity, detail.Quantity, 1) : 0;
                KitchenCancel(db, order, new[] { Tuple.Create(detail, detail.KitchenPrintedQuantity - printedLeft) }, reason, false);

                if (detail.Quantity > 1)
                {
                    detail.KitchenPrintedQuantity = printedLeft;
                    detail.Quantity -= 1;
                }
                else
                {
                    db.AppOrderDetails.Remove(detail);
                }

                db.SaveChanges();

                bool hasActiveItems = db.AppOrderDetails.Any(d => d.OrderId == order.OrderId && !d.IsReturned);

                if (hasActiveItems)
                {
                    return Json(new { success = true, isOrderCancelled = false, newTotalAmount = order.TotalAmount, message = "Ürün adedi 1 eksiltildi." });
                }
                else
                {
                    order.Status = "İptal";
                    order.TotalAmount = 0;
                    Log(db, ActivityLog.Order, "Sipariş kapandı", "Bütün ürünleri silindi", order, alert: true);

                    if (order.TableId.HasValue)
                    {
                        int tableId = order.TableId.Value;
                        bool hasOtherActiveOrders = db.AppOrders.Any(o => o.TableId == tableId && o.OrderId != order.OrderId && o.Status != "Tamamlandı" && o.Status != "İptal");
                        if (!hasOtherActiveOrders)
                        {
                            var table = db.AppTables.FirstOrDefault(t => t.TableId == tableId && t.CompanyId == CurrentCompanyId);
                            if (table != null)
                            {
                                table.Status = "Bos";
                            }
                        }
                    }

                    db.SaveChanges();
                    return Json(new { success = true, isOrderCancelled = true, newTotalAmount = 0, message = "Tüm ürünler silindiği için sipariş iptal edildi." });
                }
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İşlem yapılırken hata: " + ErrorLog.Hide(ex) });
            }
        }

        #endregion

        #region MENÜ / ÜRÜN İŞLEMLERİ (CACHE DESTEKLİ)

        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult GetProducts()
        {
            int companyId = CurrentCompanyId;
            string cacheKey = $"Company_Products_{companyId}";

            var products = CacheHelper.GetOrAdd(cacheKey, () =>
            {
                return db.AppProducts
                    .Where(p => p.CompanyId == companyId && p.IsActive)
                    .Select(p => new
                    {
                        p.ProductId,
                        p.ProductName,
                        p.Price,
                        p.CategoryId,
                        CategoryName = p.AppCategories != null ? p.AppCategories.CategoryName : "Kategorisiz",
                        p.Description,
                        p.ImageUrl,
                        p.IsActive,
                        p.IsAvailable
                    }).ToList();
            });

            return Json(new { success = true, data = products }, JsonRequestBehavior.AllowGet);
        }

        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult GetProductById(int productId)
        {
            var p = db.AppProducts.FirstOrDefault(x => x.ProductId == productId && x.CompanyId == CurrentCompanyId);

            if (p == null)
            {
                return Json(new { success = false, message = "Ürün bulunamadı." }, JsonRequestBehavior.AllowGet);
            }

            // Reçeteli üründe Description reçete JSON'u tutar: formda yalnızca açıklama metni düzenlenir
            var product = new
            {
                p.ProductId,
                p.ProductName,
                p.Price,
                p.CategoryId,
                Description = ProductDescription.Text(p.Description),
                HasRecipe = ProductDescription.HasRecipe(p.Description),
                p.ImageUrl,
                p.IsAvailable,
                p.CompanyId
            };

            return Json(new { success = true, data = product }, JsonRequestBehavior.AllowGet);
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult AddProduct(AppProducts product)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(product.ProductName))
                {
                    return Json(new { success = false, message = "Ürün adı boş geçilemez." });
                }

                if (product.Price < 0 || product.Price > MaxProductPrice)
                {
                    return Json(new { success = false, message = "Geçerli bir fiyat girin." });
                }

                // Şirket istemciden gelen değerle değil, oturumdaki şirketle belirlenir
                product.CompanyId = CurrentCompanyId;

                if (!IsOwnCategory(product.CategoryId))
                {
                    return Json(new { success = false, message = "Geçersiz kategori seçimi." });
                }

                if (string.IsNullOrWhiteSpace(product.ImageUrl))
                {
                    product.ImageUrl = DefaultProductImage;
                }
                else if (!IsValidProductImage(product.ImageUrl))
                {
                    return Json(new { success = false, message = "Geçersiz ürün fotoğrafı. Fotoğrafı yeniden yükleyin." });
                }

                product.IsActive = true;
                product.IsAvailable = true;

                db.AppProducts.Add(product);
                Log(db, ActivityLog.Menu, "Ürün ekledi", product.ProductName, amount: product.Price);
                db.SaveChanges();

                CacheHelper.Remove($"Company_Products_{product.CompanyId}");

                return Json(new { success = true, message = "Ürün menüye başarıyla eklendi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Ürün eklenirken hata: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult UpdateProduct(AppProducts updatedProduct)
        {
            try
            {
                var product = db.AppProducts.FirstOrDefault(p => p.ProductId == updatedProduct.ProductId && p.CompanyId == CurrentCompanyId);
                if (product == null)
                {
                    return Json(new { success = false, message = "Ürün bulunamadı." });
                }

                if (!IsOwnCategory(updatedProduct.CategoryId))
                {
                    return Json(new { success = false, message = "Geçersiz kategori seçimi." });
                }

                // Eksi fiyat siparişin kalan borcunu eksiye düşürür, masa "ödendi" görünür
                if (updatedProduct.Price < 0 || updatedProduct.Price > MaxProductPrice)
                {
                    return Json(new { success = false, message = "Geçerli bir fiyat girin." });
                }

                int newCategoryId = updatedProduct.CategoryId, oldCategoryId = product.CategoryId;
                string changes = ActivityText.Join(
                    ActivityText.Change("Ad", product.ProductName, updatedProduct.ProductName),
                    ActivityText.Change("Fiyat", product.Price, updatedProduct.Price),
                    newCategoryId == oldCategoryId ? null : ActivityText.Change("Kategori",
                        db.AppCategories.Where(c => c.CategoryId == oldCategoryId).Select(c => c.CategoryName).FirstOrDefault(),
                        db.AppCategories.Where(c => c.CategoryId == newCategoryId).Select(c => c.CategoryName).FirstOrDefault()),
                    ActivityText.Change("Satış", product.IsAvailable, updatedProduct.IsAvailable),
                    ActivityText.Change("", ProductDescription.Text(product.Description), updatedProduct.Description) == null ? null : "Açıklama değişti",
                    string.IsNullOrEmpty(updatedProduct.ImageUrl) || updatedProduct.ImageUrl == product.ImageUrl ? null : "Fotoğraf değişti");
                if (changes != null) Log(db, ActivityLog.Menu, "Ürünü düzenledi", ActivityText.Join(product.ProductName, changes));

                product.ProductName = updatedProduct.ProductName;
                product.Price = updatedProduct.Price;
                product.CategoryId = updatedProduct.CategoryId;
                // Reçete varsa korunur, yalnızca açıklama metni değişir (bkz. Helpers/ProductDescription)
                product.Description = ProductDescription.WithText(product.Description, updatedProduct.Description);

                if (!string.IsNullOrEmpty(updatedProduct.ImageUrl))
                {
                    if (!IsValidProductImage(updatedProduct.ImageUrl))
                    {
                        return Json(new { success = false, message = "Geçersiz ürün fotoğrafı. Fotoğrafı yeniden yükleyin." });
                    }
                    product.ImageUrl = updatedProduct.ImageUrl;
                }

                bool wasAvailable = product.IsAvailable;
                product.IsAvailable = updatedProduct.IsAvailable;
                StockLog.RecordIfChanged(db, product, wasAvailable);

                db.SaveChanges();

                if (product.CompanyId.HasValue)
                {
                    CacheHelper.Remove($"Company_Products_{product.CompanyId.Value}");
                }

                return Json(new { success = true, message = "Ürün bilgileri başarıyla güncellendi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Güncelleme hatası: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult DeleteProduct(int productId)
        {
            try
            {
                var product = db.AppProducts.FirstOrDefault(p => p.ProductId == productId && p.CompanyId == CurrentCompanyId);
                if (product == null)
                {
                    return Json(new { success = false, message = "Silinmek istenen ürün bulunamadı." });
                }

                int? companyId = product.CompanyId;

                Log(db, ActivityLog.Menu, "Ürünü sildi", product.ProductName, amount: product.Price, alert: true);
                db.AppProducts.Remove(product);
                db.SaveChanges();

                if (companyId.HasValue)
                {
                    CacheHelper.Remove($"Company_Products_{companyId.Value}");
                }

                return Json(new { success = true, message = "Ürün menüden başarıyla silindi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Ürün silinirken hata oluştu: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult UploadProductImage(HttpPostedFileBase imageFile)
        {
            try
            {
                string error = SaveImage(imageFile, out string imageUrl);
                return error != null ? Json(new { success = false, message = error }) : Json(new { success = true, imageUrl = imageUrl });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Resim yükleme hatası: " + ErrorLog.Hide(ex) });
            }
        }

        // Resmi ürün klasörüne kaydeder; sorun varsa kullanıcıya gösterilecek mesajı, yoksa null döndürür.
        // Klasör web'den doğrudan sunulur: uzantı istemcinin dosya adından DEĞİL, dosyanın içeriğinden
        // (resim imzası) belirlenir. Yoksa .aspx / .html yüklenip sunucuda çalıştırılabilir.
        private string SaveImage(HttpPostedFileBase file, out string url)
        {
            url = null;
            if (file == null || file.ContentLength == 0) return "Lütfen geçerli bir resim dosyası seçin.";
            if (file.ContentLength > MaxProductImageBytes) return "Resim en fazla 5 MB olabilir.";
            string extension = ImageSignature.Extension(file.InputStream);
            if (extension == null) return "Yalnızca JPEG, PNG, GIF veya WEBP resim yüklenebilir.";

            string fileName = Guid.NewGuid().ToString() + extension;
            string folderPath = Server.MapPath("~/Content/images/products/");
            Directory.CreateDirectory(folderPath);
            file.SaveAs(Path.Combine(folderPath, fileName));
            url = "/Content/images/products/" + fileName;
            return null;
        }

        // Restoranın QR menüde görünen logosu (QR Menü sayfası). Dosya gönderilmezse logo kaldırılır.
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult SaveLogo(HttpPostedFileBase imageFile)
        {
            try
            {
                string url = null;
                if (imageFile != null)
                {
                    string error = SaveImage(imageFile, out url);
                    if (error != null) return Json(new { success = false, message = error });
                }

                int companyId = CurrentCompanyId;
                var company = db.Companies.First(c => c.Id == companyId);
                string old = company.LogoUrl;
                company.LogoUrl = url;
                Log(db, ActivityLog.Settings, url == null ? "QR menü logosunu kaldırdı" : "QR menü logosunu değiştirdi", company.Name);
                db.SaveChanges();

                if (old != null) System.IO.File.Delete(Server.MapPath("~" + old));
                return Json(new { success = true, logoUrl = url });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Logo kaydedilemedi: " + ErrorLog.Hide(ex) });
            }
        }

        // Alerjen bilgisi: bütün ürünler, kayıtlı alerjenleri ve reçeteden çıkan öneriler (Menü Yönetimi > Alerjenler)
        [HttpGet]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult GetAllergens()
        {
            int companyId = CurrentCompanyId;
            var products = db.AppProducts
                .Where(p => p.CompanyId == companyId && p.IsActive)
                .OrderBy(p => p.AppCategories.SortOrder).ThenBy(p => p.CategoryId).ThenBy(p => p.ProductName)
                .ToList()
                .Select(p => new
                {
                    productId = p.ProductId,
                    productName = p.ProductName,
                    categoryName = p.AppCategories.CategoryName,
                    // Alerjeni onaylı ama içindekileri henüz onaylanmamış ürün yeniden onay bekler
                    isChecked = p.Allergens != null && p.Ingredients != null,
                    allergens = p.Allergens == null ? null : Allergens.Parse(p.Allergens),
                    ingredients = p.Ingredients ?? IngredientText.Suggest(ProductDescription.Ingredients(p.Description)),
                    suggested = SuggestedAllergens(p),
                    hasRecipe = ProductDescription.Ingredients(p.Description) != null
                }).ToList();
            return Json(new { success = true, all = Allergens.All, data = products }, JsonRequestBehavior.AllowGet);
        }

        // Öneri hem reçeteden hem de yazılan içindekiler metninden çıkarılır
        private static List<string> SuggestedAllergens(AppProducts p)
        {
            return Allergens.Suggest(p.ProductName, ProductDescription.Ingredients(p.Description) + "\n" + p.Ingredients);
        }

        // İçindekileri ve alerjenleri birlikte onaylar; QR menüde yalnız onaylanan bilgi görünür
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult SaveAllergens(int productId, string allergens, string ingredients)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var product = db.AppProducts.FirstOrDefault(p => p.ProductId == productId && p.CompanyId == companyId);
                if (product == null) return Json(new { success = false, message = "Ürün bulunamadı." });

                string text = IngredientText.Normalize(ingredients);
                if (text.Length > IngredientText.MaxLength)
                    return Json(new { success = false, message = $"İçindekiler en fazla {IngredientText.MaxLength} karakter olabilir." });

                product.Allergens = string.Join(",", Allergens.Parse(allergens));
                product.Ingredients = text;
                Log(db, ActivityLog.Menu, "İçindekiler ve alerjen bilgisini onayladı", ActivityText.Join(product.ProductName,
                    product.Allergens.Length == 0 ? "alerjen yok" : product.Allergens, text.Length == 0 ? "içindekiler yazılmadı" : text));
                db.SaveChanges();
                return Json(new { success = true, ingredients = text, suggested = SuggestedAllergens(product) });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Bilgi kaydedilemedi: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult ToggleProductStatus(int productId)
        {
            var product = db.AppProducts.FirstOrDefault(p => p.ProductId == productId && p.CompanyId == CurrentCompanyId);
            if (product == null)
            {
                return Json(new { success = false, message = "Ürün bulunamadı." });
            }

            product.IsAvailable = !product.IsAvailable;
            StockLog.RecordIfChanged(db, product, !product.IsAvailable);
            Log(db, ActivityLog.Menu, product.IsAvailable ? "Satışa açtı" : "Tükendi işaretledi", product.ProductName);
            db.SaveChanges();

            if (product.CompanyId.HasValue)
            {
                CacheHelper.Remove($"Company_Products_{product.CompanyId.Value}");
            }

            return Json(new { success = true, isAvailable = product.IsAvailable, message = "Ürün durumu güncellendi." });
        }

        #endregion

        #region DOLU MASA ADİSYON ÇEKME METODU

        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult GetActiveOrderByTableId(int tableId)
        {
            try
            {
                var activeOrders = db.AppOrders
                    .Where(o => o.TableId == tableId && o.CompanyId == CurrentCompanyId && o.Status != "Tamamlandı" && o.Status != "İptal")
                    .ToList();

                if (!activeOrders.Any())
                {
                    return Json(new { success = false, message = "Aktif sipariş bulunamadı." }, JsonRequestBehavior.AllowGet);
                }

                var allItems = activeOrders
                    .SelectMany(o => o.AppOrderDetails.Where(d => !d.IsReturned))
                    .Select(d => new
                    {
                        orderDetailId = d.OrderDetailId,
                        orderId = d.OrderId,
                        productId = d.ProductId,
                        productName = d.AppProducts != null ? d.AppProducts.ProductName : "Ürün",
                        quantity = d.Quantity,
                        paidQuantity = d.PaidQuantity,
                        unitPrice = d.UnitPrice,
                        isComplimentary = d.UnitPrice == 0,
                        isReturned = d.IsReturned,
                        returnReason = d.ReturnReason
                    }).ToList();

                // Adisyona yapılmış, kaldırılmamış indirimlerin toplamı
                var activeIds = activeOrders.Select(o => o.OrderId).ToList();
                int companyId = CurrentCompanyId;
                decimal discountTotal = db.OrderActionLogs
                    .Where(l => l.CompanyId == companyId && activeIds.Contains(l.OrderId) && l.Kind == ActionLog.Discount && !l.IsUndone)
                    .Sum(l => (decimal?)l.Amount) ?? 0;

                // Masadaki siparişlerin gerçek kalan toplam borcu
                decimal remainingTotal = activeOrders.Sum(o => (decimal?)o.TotalAmount) ?? 0;

                return Json(new { success = true, data = allItems, remainingTotal = remainingTotal, discountTotal = discountTotal }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Sipariş detayları çekilemedi: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        #endregion

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                db.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}