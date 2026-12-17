using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    // GÜN SONU (Views/DailyReport/Index.cshtml + daily-report.js)
    // Rapor her açılışta siparişlerden yeniden hesaplanır; sipariş açıldığı ana göre bir güne (döneme) düşer.
    // Günün nerede bittiği işletme ayarıdır (Companies.DayEndMode / DayEndMinutes, Database/019; yönetici değiştirir):
    //   elle  : gün kasa kapatıldığı anda biter. Açık dönem = son kapanıştan şimdiye. Kapatılmış bir gün, kapanışta
    //           kaydedilen aralıktır (DailyClosings.PeriodStart / PeriodEnd). Kapatılmamış geçmiş gün takvim günü gösterilir.
    //   sabit : her gün aynı saatte biter (FixedBounds). 12:00 ve öncesi bir saat gecenin devamıdır.
    // "Günü kapat" kasiyerin saydığı nakdi, dönemi ve o anki rakamları DailyClosings'e (Database/018) kaydeder.
    //
    // Kasada olması gereken nakit = açılış parası
    //   + dönemdeki kuryesiz siparişlerden alınan nakit (masa, gel-al, kuryesiz paket)
    //   + dönem içinde kasaya teslim edilen kurye nakdi (CourierSettledDate; sipariş daha önceki dönemden olabilir).
    // Kuryenin henüz teslim etmediği nakit kasada değildir; ayrıca gösterilir.
    [JwtAuthorize(Roles = "Admin, Kasiyer")]
    public class DailyReportController : TenantController
    {
        private const decimal MaxAmount = 10000000m;
        private const int MaxNoteLength = 500;

        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        public ActionResult Index()
        {
            return View();
        }

        private bool IsAdmin =>
            (User as System.Security.Claims.ClaimsPrincipal)?.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value == "Admin";

        private static bool TryParseDay(string value, out DateTime day)
        {
            return DateTime.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out day);
        }

        public const string ModeManual = "elle";
        public const string ModeFixed = "sabit";
        private const int MorningHour = 6;   // elle modda 06:00'dan önceki kapanış bir önceki günün kapanışıdır

        private class DaySettings { public string Mode; public int Minutes; public bool IsFixed => Mode == ModeFixed; }

        private DaySettings LoadSettings(int companyId)
        {
            var c = db.Companies.Where(x => x.Id == companyId).Select(x => new { x.DayEndMode, x.DayEndMinutes }).FirstOrDefault();
            return new DaySettings { Mode = c?.DayEndMode == ModeFixed ? ModeFixed : ModeManual, Minutes = c?.DayEndMinutes ?? 0 };
        }

        // Sabit saatte biten gün D'nin aralığı. 12:00 ve öncesi (ör. 02:00): D 02:00 – D+1 02:00.
        // Sonrası (ör. 22:00): D-1 22:00 – D 22:00. 00:00: takvim günü.
        private static void FixedBounds(DateTime day, int minutes, out DateTime start, out DateTime end)
        {
            if (minutes <= 720) { start = day.AddMinutes(minutes); end = start.AddDays(1); }
            else { end = day.AddMinutes(minutes); start = end.AddDays(-1); }
        }

        // Bir anın hangi iş gününe düştüğü
        private static DateTime BusinessDateOf(DateTime moment, DaySettings st)
        {
            if (!st.IsFixed) return moment.Hour < MorningHour ? moment.Date.AddDays(-1) : moment.Date;
            return st.Minutes <= 720 ? moment.AddMinutes(-st.Minutes).Date : moment.AddMinutes(1440 - st.Minutes).Date;
        }

        // Raporun kapsadığı zaman aralığı
        private class Period
        {
            public DateTime Date;
            public DateTime Start;
            public DateTime End;          // açık dönemde şimdiki an
            public string Kind;           // kapanis | sabit | acik | takvim
            public DailyClosings Closing;
            public bool IsOpen => Kind == "acik" || (Kind == "sabit" && End > DateTime.Now);
        }

        private Period Resolve(int companyId, DaySettings st, DateTime day)
        {
            DateTime now = DateTime.Now;
            var closing = db.DailyClosings.FirstOrDefault(c => c.CompanyId == companyId && c.BusinessDate == day);
            if (closing != null && closing.PeriodStart.HasValue && closing.PeriodEnd.HasValue)
                return new Period { Date = day, Start = closing.PeriodStart.Value, End = closing.PeriodEnd.Value, Kind = "kapanis", Closing = closing };

            if (st.IsFixed)
            {
                DateTime start, end;
                FixedBounds(day, st.Minutes, out start, out end);
                return new Period { Date = day, Start = start, End = end, Kind = "sabit", Closing = closing };
            }

            if (closing == null && day == BusinessDateOf(now, st))
            {
                // Açık dönem: son kapanıştan şimdiye; hiç kapanış yoksa bugünün başından
                DateTime? lastEnd = db.DailyClosings.Where(c => c.CompanyId == companyId && c.PeriodEnd != null)
                    .Max(c => c.PeriodEnd);
                DateTime start = lastEnd ?? day;
                return new Period { Date = day, Start = start, End = now, Kind = "acik" };
            }
            return new Period { Date = day, Start = day, End = day.AddDays(1), Kind = "takvim", Closing = closing };
        }

        // Kasaya ilişkin rakamlar (rapor ve kapanış aynı hesabı kullanır)
        private class CashFigures
        {
            public decimal CounterCash;        // kuryesiz siparişlerin nakdi
            public decimal CourierSettledCash; // o gün kasaya teslim edilen kurye nakdi
            public decimal CourierPendingCash; // o günün siparişlerinden kuryede bekleyen nakit
            public int CourierPendingCount;
            public decimal ExpectedWithoutOpening => CounterCash + CourierSettledCash;
        }

        private List<AppOrders> PeriodOrders(int companyId, Period p)
        {
            DateTime start = p.Start, end = p.End;
            return db.AppOrders
                .Where(o => o.CompanyId == companyId && o.CreatedDate >= start && o.CreatedDate < end)
                .ToList();
        }

        private CashFigures Cash(int companyId, Period p, List<AppOrders> orders)
        {
            DateTime day = p.Start, next = p.End;
            var valid = orders.Where(o => o.Status != "İptal").ToList();
            var settled = db.AppOrders
                .Where(o => o.CompanyId == companyId && o.CourierId != null && o.CourierSettledDate >= day && o.CourierSettledDate < next)
                .Select(o => o.CashAmount)
                .ToList();
            var pending = valid.Where(o => o.CourierId != null && o.Status == "Tamamlandı" && o.CourierSettledDate == null && (o.CashAmount ?? 0) > 0).ToList();
            return new CashFigures
            {
                CounterCash = valid.Where(o => o.CourierId == null).Sum(o => o.CashAmount ?? 0),
                CourierSettledCash = settled.Sum(c => c ?? 0),
                CourierPendingCash = pending.Sum(o => o.CashAmount ?? 0),
                CourierPendingCount = pending.Count
            };
        }

        private static string OrderTypeLabel(AppOrders o)
        {
            return o.OrderType == "PaketServis" ? DeliveryOptions.ChannelLabel(o.OrderChannel) : "Masa";
        }

        // Seçilen günün tam raporu: özet, tahsilat, kanal ve personel kırılımı, iade ve iptaller,
        // kasa hesabı, kapanış kaydı (varsa) ve filtrelenebilir sipariş listesi.
        [HttpGet]
        public JsonResult GetReport(string date)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var st = LoadSettings(companyId);
                DateTime today = BusinessDateOf(DateTime.Now, st);
                DateTime day;
                if (string.IsNullOrEmpty(date)) day = today;
                else if (!TryParseDay(date, out day))
                    return Json(new { success = false, message = "Geçersiz tarih." }, JsonRequestBehavior.AllowGet);
                if (day > today)
                    return Json(new { success = false, message = "İleri bir tarihin raporu olamaz." }, JsonRequestBehavior.AllowGet);

                var period = Resolve(companyId, st, day);
                var orders = PeriodOrders(companyId, period);
                var valid = orders.Where(o => o.Status != "İptal").ToList();
                var cancelled = orders.Where(o => o.Status == "İptal").ToList();
                var orderIds = orders.Select(o => o.OrderId).ToList();

                var details = db.AppOrderDetails
                    .Where(d => orderIds.Contains(d.OrderId))
                    .Select(d => new { d.OrderId, d.Quantity, d.UnitPrice, d.IsReturned, d.ReturnReason, ProductName = d.AppProducts.ProductName })
                    .ToList();

                var userIds = orders.Select(o => o.UserId).Concat(orders.Where(o => o.CourierId.HasValue).Select(o => o.CourierId.Value)).Distinct().ToList();
                var names = db.AppUsers.Where(u => u.CompanyId == companyId && userIds.Contains(u.UserId))
                    .Select(u => new { u.UserId, u.FullName }).ToList().ToDictionary(u => u.UserId, u => u.FullName);
                Func<int?, string> nameOf = id => id.HasValue && names.ContainsKey(id.Value) ? names[id.Value] : "-";

                var tableIds = orders.Where(o => o.TableId.HasValue).Select(o => o.TableId.Value).Distinct().ToList();
                var tables = db.AppTables.Where(t => t.CompanyId == companyId && tableIds.Contains(t.TableId))
                    .Select(t => new { t.TableId, t.TableNumber }).ToList().ToDictionary(t => t.TableId, t => t.TableNumber);

                decimal gross = valid.Sum(o => OrderAmounts.Value(o));
                var cash = Cash(companyId, period, orders);

                // İşlem kaydı: bu dönemde yapılan indirim, ikram, iade, silme ve iptaller
                DateTime from = period.Start, to = period.End;
                var actions = db.OrderActionLogs
                    .Where(l => l.CompanyId == companyId && l.CreatedDate >= from && l.CreatedDate < to)
                    .OrderBy(l => l.CreatedDate).ToList();

                var returns = details.Where(d => d.IsReturned).ToList();
                var closing = period.Closing;
                decimal liveExpected = (closing?.OpeningCash ?? 0) + cash.ExpectedWithoutOpening;

                var data = new
                {
                    date = day.ToString("yyyy-MM-dd"),
                    today = today.ToString("yyyy-MM-dd"),
                    isToday = day == today,
                    period = new
                    {
                        kind = period.Kind,
                        start = period.Start.ToString("yyyy-MM-ddTHH:mm"),
                        end = period.Kind == "acik" ? null : period.End.ToString("yyyy-MM-ddTHH:mm"),
                        isOpen = period.IsOpen
                    },
                    settings = new { mode = st.Mode, time = TimeOf(st.Minutes) },
                    summary = new
                    {
                        grossSales = gross,
                        orderCount = valid.Count,
                        averageTicket = valid.Count > 0 ? Math.Round(gross / valid.Count, 2) : 0,
                        tableOrders = valid.Count(o => o.OrderType != "PaketServis"),
                        deliveryOrders = valid.Count(o => o.OrderType == "PaketServis"),
                        openOrders = valid.Count(o => o.Status != "Tamamlandı"),
                        openBalance = valid.Where(o => o.Status != "Tamamlandı").Sum(o => o.TotalAmount),
                        commission = Math.Round(valid.Sum(o => DeliveryOptions.CommissionAmount(o)), 2)
                    },
                    payments = new
                    {
                        cash = valid.Sum(o => o.CashAmount ?? 0),
                        card = valid.Sum(o => o.CreditCardAmount ?? 0),
                        mealCard = valid.Sum(o => o.MealCardAmount ?? 0),
                        online = valid.Sum(o => o.OnlineAmount ?? 0),
                        unpaid = valid.Sum(o => o.TotalAmount)
                    },
                    cashDrawer = new
                    {
                        counterCash = cash.CounterCash,
                        courierSettledCash = cash.CourierSettledCash,
                        courierPendingCash = cash.CourierPendingCash,
                        courierPendingCount = cash.CourierPendingCount,
                        expectedWithoutOpening = cash.ExpectedWithoutOpening
                    },
                    channels = valid.GroupBy(OrderTypeLabel)
                        .Select(g => new { label = g.Key, count = g.Count(), amount = g.Sum(o => OrderAmounts.Value(o)) })
                        .OrderByDescending(x => x.amount).ToList(),
                    staff = valid.GroupBy(o => o.UserId)
                        .Select(g => new { name = nameOf(g.Key), count = g.Count(), amount = g.Sum(o => OrderAmounts.Value(o)) })
                        .OrderByDescending(x => x.amount).ToList(),
                    returns = new
                    {
                        count = returns.Sum(r => r.Quantity),
                        amount = returns.Sum(r => r.Quantity * r.UnitPrice),
                        items = returns.Select(r => new { orderId = r.OrderId, product = r.ProductName, quantity = r.Quantity, amount = r.Quantity * r.UnitPrice, reason = r.ReturnReason }).ToList()
                    },
                    cancellations = new
                    {
                        count = cancelled.Count,
                        amount = cancelled.Sum(o => details.Where(d => d.OrderId == o.OrderId && !d.IsReturned).Sum(d => d.Quantity * d.UnitPrice)),
                        items = cancelled.Select(o => new
                        {
                            orderId = o.OrderId,
                            time = o.CreatedDate.ToString("HH:mm"),
                            type = OrderTypeLabel(o),
                            amount = details.Where(d => d.OrderId == o.OrderId && !d.IsReturned).Sum(d => d.Quantity * d.UnitPrice),
                            reason = o.CancelReason
                        }).ToList()
                    },
                    actions = new
                    {
                        discountTotal = actions.Where(l => l.Kind == ActionLog.Discount && !l.IsUndone).Sum(l => l.Amount),
                        complimentaryTotal = actions.Where(l => l.Kind == ActionLog.Complimentary && !l.IsUndone).Sum(l => l.Amount),
                        items = actions.Select(l => new
                        {
                            time = l.CreatedDate.ToString("HH:mm"),
                            kind = l.Kind,
                            place = l.Place,
                            product = l.ProductName,
                            quantity = l.Quantity,
                            amount = l.Amount,
                            reason = l.Reason,
                            user = l.UserName,
                            isUndone = l.IsUndone
                        }).ToList()
                    },
                    orders = orders.OrderBy(o => o.CreatedDate).Select(o => new
                    {
                        orderId = o.OrderId,
                        time = o.CreatedDate.ToString("HH:mm"),
                        type = o.OrderType == "PaketServis" ? "Paket" : "Masa",
                        source = o.OrderType == "PaketServis" ? DeliveryOptions.ChannelLabel(o.OrderChannel)
                                 : (o.TableId.HasValue && tables.ContainsKey(o.TableId.Value) ? tables[o.TableId.Value] : "Masa"),
                        staff = nameOf(o.UserId),
                        courier = o.CourierId.HasValue ? nameOf(o.CourierId) : null,
                        status = o.Status,
                        amount = o.Status == "İptal" ? 0 : OrderAmounts.Value(o),
                        cash = o.CashAmount ?? 0,
                        card = o.CreditCardAmount ?? 0,
                        mealCard = o.MealCardAmount ?? 0,
                        online = o.OnlineAmount ?? 0,
                        remaining = o.Status == "İptal" ? 0 : o.TotalAmount
                    }).ToList(),
                    closing = closing == null ? null : new
                    {
                        openingCash = closing.OpeningCash,
                        expectedCash = closing.ExpectedCash,
                        countedCash = closing.CountedCash,
                        difference = closing.Difference,
                        note = closing.Note,
                        closedBy = closing.ClosedByName,
                        closedAt = closing.ClosedAt.ToString("dd.MM.yyyy HH:mm"),
                        updatedAt = closing.UpdatedAt.HasValue ? closing.UpdatedAt.Value.ToString("dd.MM.yyyy HH:mm") : null,
                        liveExpectedCash = liveExpected,
                        changedSinceClose = Math.Abs(liveExpected - closing.ExpectedCash) >= 0.01m
                    },
                    canClose = closing != null ? IsAdmin
                        : IsAdmin || (st.IsFixed ? day >= today.AddDays(-1) : period.Kind == "acik"),
                    isAdmin = IsAdmin
                };

                return Json(new { success = true, data }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Gün sonu raporu hazırlanırken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        // Ay içindeki günler: satış, sipariş sayısı ve kapanış durumu (geçmiş günlere hızlı erişim).
        // Her günün tutarı, o günün raporuyla aynı aralıktan (Resolve) hesaplanır.
        [HttpGet]
        public JsonResult GetMonth(string month)
        {
            try
            {
                DateTime first;
                if (!DateTime.TryParseExact(month + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out first))
                    return Json(new { success = false, message = "Geçersiz ay." }, JsonRequestBehavior.AllowGet);

                int companyId = CurrentCompanyId;
                var st = LoadSettings(companyId);
                DateTime today = BusinessDateOf(DateTime.Now, st);
                DateTime next = first.AddMonths(1);
                DateTime last = next > today ? today : next.AddDays(-1);

                var periods = new List<Period>();
                for (var d = last; d >= first; d = d.AddDays(-1)) periods.Add(Resolve(companyId, st, d));

                var orders = new List<OrderSum>();
                if (periods.Count > 0)
                {
                    DateTime from = periods.Min(x => x.Start), to = periods.Max(x => x.End);
                    orders = db.AppOrders
                        .Where(o => o.CompanyId == companyId && o.CreatedDate >= from && o.CreatedDate < to && o.Status != "İptal")
                        .Select(o => new OrderSum { CreatedDate = o.CreatedDate, Value = o.TotalAmount + (o.CashAmount ?? 0) + (o.CreditCardAmount ?? 0) + (o.MealCardAmount ?? 0) + (o.OnlineAmount ?? 0) })
                        .ToList();
                }

                var days = periods.Select(p =>
                {
                    var inDay = orders.Where(o => o.CreatedDate >= p.Start && o.CreatedDate < p.End).ToList();
                    return new
                    {
                        date = p.Date.ToString("yyyy-MM-dd"),
                        orderCount = inDay.Count,
                        grossSales = inDay.Sum(o => o.Value),
                        closed = p.Closing != null,
                        isOpen = p.IsOpen,
                        difference = p.Closing?.Difference,
                        closedBy = p.Closing?.ClosedByName
                    };
                }).ToList();

                return Json(new
                {
                    success = true,
                    data = new
                    {
                        month = first.ToString("yyyy-MM"),
                        days,
                        totalSales = days.Sum(d => d.grossSales),
                        closedDays = days.Count(d => d.closed),
                        totalDifference = days.Where(d => d.closed).Sum(d => d.difference ?? 0)
                    }
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Ay özeti hazırlanırken hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        private class OrderSum { public DateTime CreatedDate; public decimal Value; }

        private static string TimeOf(int minutes) => $"{minutes / 60:00}:{minutes % 60:00}";

        // Gün sonu ayarı (yalnızca yönetici): elle (kasa kapatılınca) ya da her gün sabit saatte
        [HttpPost]
        [JwtAuthorize(Roles = "Admin")]
        public JsonResult SaveSettings(string mode, string time)
        {
            try
            {
                int minutes = 0;
                if (mode == ModeFixed)
                {
                    TimeSpan t;
                    if (!TimeSpan.TryParseExact(time ?? "", @"hh\:mm", CultureInfo.InvariantCulture, out t) || t.TotalMinutes >= 1440)
                        return Json(new { success = false, message = "Geçerli bir saat seçin (ör. 22:00)." });
                    minutes = (int)t.TotalMinutes;
                }
                else if (mode != ModeManual)
                {
                    return Json(new { success = false, message = "Geçersiz seçim." });
                }

                int companyId = CurrentCompanyId;
                var company = db.Companies.FirstOrDefault(c => c.Id == companyId);
                if (company == null) return Json(new { success = false, message = "İşletme bulunamadı." });
                Func<string, int, string> modeText = (m, min) => m == ModeFixed ? "her gün " + TimeOf(min) : "kasa kapatılınca";
                string changed = ActivityText.Change("Gün sonu", modeText(company.DayEndMode, company.DayEndMinutes), modeText(mode, minutes));
                if (changed != null) Log(db, ActivityLog.Settings, "Gün sonu ayarını değiştirdi", changed);
                company.DayEndMode = mode;
                company.DayEndMinutes = minutes;
                db.SaveChanges();
                return Json(new
                {
                    success = true,
                    message = mode == ModeFixed ? $"Gün her gün {TimeOf(minutes)}'da bitecek." : "Gün, kasayı kapattığınız anda bitecek."
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Ayar kaydedilirken hata: " + ErrorLog.Hide(ex) });
            }
        }

        // Kasa sayımı ve günü kapatma. Kasiyer yalnızca bugünü ve dünü, bir kez kapatabilir; yönetici her günü
        // kapatabilir ve mevcut kapanışı düzeltebilir. Beklenen nakit ve günün rakamları kapanış anında saklanır.
        [HttpPost]
        public JsonResult CloseDay(string date, decimal openingCash, decimal countedCash, string note)
        {
            try
            {
                DateTime day;
                if (!TryParseDay(date, out day))
                    return Json(new { success = false, message = "Geçersiz tarih." });
                if (openingCash < 0 || countedCash < 0 || openingCash > MaxAmount || countedCash > MaxAmount)
                    return Json(new { success = false, message = "Geçerli tutarlar girin." });

                int companyId = CurrentCompanyId;
                var st = LoadSettings(companyId);
                DateTime today = BusinessDateOf(DateTime.Now, st);
                if (day > today)
                    return Json(new { success = false, message = "İleri bir tarih kapatılamaz." });

                var period = Resolve(companyId, st, day);
                var closing = period.Closing;
                if (!IsAdmin)
                {
                    if (closing != null)
                        return Json(new { success = false, message = "Bu gün zaten kapatılmış. Düzeltme için yöneticinize başvurun." });
                    if (st.IsFixed && day < today.AddDays(-1))
                        return Json(new { success = false, message = "Kasiyer yalnızca bugünü ve dünü kapatabilir." });
                    if (!st.IsFixed && period.Kind != "acik")
                        return Json(new { success = false, message = "Kasiyer yalnızca açık olan günü kapatabilir." });
                }

                // Elle modda açık dönem şu anda biter; sonraki siparişler yeni döneme düşer
                if (period.Kind == "acik") period.End = DateTime.Now;
                var orders = PeriodOrders(companyId, period);
                var valid = orders.Where(o => o.Status != "İptal").ToList();
                var cash = Cash(companyId, period, orders);
                decimal expected = Math.Round(openingCash, 2) + cash.ExpectedWithoutOpening;

                var user = db.AppUsers.Where(u => u.UserId == CurrentUserId && u.CompanyId == companyId).Select(u => u.FullName).FirstOrDefault() ?? "-";
                note = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
                if (note != null && note.Length > MaxNoteLength) note = note.Substring(0, MaxNoteLength);

                bool isNew = closing == null;
                if (isNew)
                {
                    closing = new DailyClosings { CompanyId = companyId, BusinessDate = day, ClosedAt = DateTime.Now };
                    db.DailyClosings.Add(closing);
                }
                else
                {
                    closing.UpdatedAt = DateTime.Now;
                }

                closing.OpeningCash = Math.Round(openingCash, 2);
                closing.CountedCash = Math.Round(countedCash, 2);
                closing.ExpectedCash = expected;
                closing.Difference = closing.CountedCash - expected;
                closing.GrossSales = valid.Sum(o => OrderAmounts.Value(o));
                closing.CashTotal = valid.Sum(o => o.CashAmount ?? 0);
                closing.CardTotal = valid.Sum(o => o.CreditCardAmount ?? 0);
                closing.MealCardTotal = valid.Sum(o => o.MealCardAmount ?? 0);
                closing.OnlineTotal = valid.Sum(o => o.OnlineAmount ?? 0);
                closing.OrderCount = valid.Count;
                closing.Note = note;
                closing.ClosedByUserId = CurrentUserId;
                closing.ClosedByName = user;
                if (!closing.PeriodStart.HasValue || !closing.PeriodEnd.HasValue)
                {
                    closing.PeriodStart = period.Start;
                    closing.PeriodEnd = period.End;
                }
                Log(db, ActivityLog.Payment, isNew ? "Günü kapattı" : "Gün kapanışını düzeltti", ActivityText.Join(
                        day.ToString("d MMMM yyyy"),
                        $"Ciro {closing.GrossSales:N2} ₺",
                        $"Sayılan nakit {closing.CountedCash:N2} ₺",
                        closing.Difference == 0 ? "Kasa tutuyor" : closing.Difference > 0 ? $"{closing.Difference:N2} ₺ fazla" : $"{-closing.Difference:N2} ₺ eksik",
                        note == null ? null : "Not: " + note),
                    alert: closing.Difference != 0);
                db.SaveChanges();

                string diffText = closing.Difference == 0 ? "Kasa tutuyor."
                    : closing.Difference > 0 ? $"Kasada {closing.Difference:N2} ₺ fazla var."
                    : $"Kasada {-closing.Difference:N2} ₺ eksik var.";
                return Json(new { success = true, message = (isNew ? "Gün kapatıldı. " : "Kapanış güncellendi. ") + diffText });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Gün kapatılırken hata: " + ErrorLog.Hide(ex) });
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }
}
