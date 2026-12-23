using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Data.SqlClient;
using System.Linq;
using Newtonsoft.Json;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Helpers
{
    // İşletmenin kullandığı fişler (ReceiptSettings); kapalı fişin düğmesi ve sorusu hiçbir sayfada görünmez
    public class ReceiptKinds
    {
        public bool bill { get; set; }
        public bool delivery { get; set; }
        public bool kitchen { get; set; }

        private static string Key(int companyId) => "ReceiptKinds_" + companyId;

        public static ReceiptKinds For(int companyId)
        {
            return CacheHelper.GetOrAdd(Key(companyId), () =>
            {
                using (var db = new RestaurantAppDBEntities())
                {
                    var s = db.ReceiptSettings.FirstOrDefault(x => x.CompanyId == companyId);
                    return new ReceiptKinds { bill = s == null || s.PrintBill, delivery = s == null || s.PrintDelivery, kitchen = s == null || s.PrintKitchen };
                }
            });
        }

        public static void Forget(int companyId) => CacheHelper.Remove(Key(companyId));

        public bool Has(string kind) => kind == "bill" ? bill : kind == "delivery" ? delivery : kind == "kitchen" && kitchen;
    }

    // Yazıcıların son bildirilen durumu. Yazıcı programı birkaç saniyede bir sorar; yalnız bellekte tutulur,
    // sunucu yeniden başlarsa ilk soruşta dolar.
    public static class PrinterStatus
    {
        private static readonly TimeSpan OnlineFor = TimeSpan.FromSeconds(20);

        private class State { public DateTime Seen; public string Problem; }

        private static readonly ConcurrentDictionary<int, State> Printers = new ConcurrentDictionary<int, State>();
        private static readonly ConcurrentDictionary<int, DateTime> Agents = new ConcurrentDictionary<int, DateTime>();

        public static void AgentSeen(int agentId) { Agents[agentId] = DateTime.UtcNow; }

        // problem: null = yazıcı hazır
        public static void PrinterSeen(int printerId, string problem) { Printers[printerId] = new State { Seen = DateTime.UtcNow, Problem = problem }; }

        public static bool IsAgentOnline(int agentId)
        {
            DateTime seen;
            return Agents.TryGetValue(agentId, out seen) && DateTime.UtcNow - seen < OnlineFor;
        }

        // Yazıcı neden basamaz? Basabiliyorsa null.
        public static string Problem(ReceiptPrinters printer)
        {
            if (!IsAgentOnline(printer.AgentId)) return "Bilgisayar ya da yazıcı programı kapalı";
            State state;
            if (!Printers.TryGetValue(printer.PrinterId, out state) || DateTime.UtcNow - state.Seen >= OnlineFor) return "Yazıcı bilgisayara bağlı değil";
            return state.Problem;
        }
    }

    // Fişlerin içeriğini veritabanından hazırlar ve yazıcı programının basacağı sıraya koyar (PrintJobs).
    // Bütün sorgular verilen şirketle sınırlıdır.
    public class ReceiptService
    {
        public const string Bill = "bill", Delivery = "delivery", KitchenKind = "kitchen", Test = "test";
        public const int Waiting = 0, Printed = 1, Failed = 2, Expired = 3;

        // Yazıcı bu süreden uzun kapalı kaldıysa bekleyen mutfak fişleri açılınca basılmaz: ürünler ekrandan zaten hazırlanmıştır
        private static readonly TimeSpan KitchenMaxAge = TimeSpan.FromHours(2);
        // Hesap ve paket fişi birinin beklediği fiştir; geç çıkan hesap fişi eski tutarı gösterir
        private static readonly TimeSpan BillMaxAge = TimeSpan.FromMinutes(5);

        private readonly RestaurantAppDBEntities db;
        private readonly int companyId;

        public ReceiptService(RestaurantAppDBEntities db, int companyId)
        {
            this.db = db;
            this.companyId = companyId;
        }

        // ---------------------------------------------------------------- içerik

        public ReceiptHeader Header()
        {
            var s = db.ReceiptSettings.FirstOrDefault(x => x.CompanyId == companyId);
            // Satır yoksa ya da yalnız fiş seçimi kaydedildiyse (başlık boş) şirket adı yazılır
            return new ReceiptHeader
            {
                Title = string.IsNullOrWhiteSpace(s?.Title) ? db.Companies.Where(c => c.Id == companyId).Select(c => c.Name).FirstOrDefault() : s.Title,
                Address = s?.Address,
                Phone = s?.Phone,
                FooterNote = s == null ? "Bizi tercih ettiğiniz için teşekkür ederiz." : s.FooterNote
            };
        }

        // Masanın açık hesabı (birden çok açık sipariş varsa hepsi); hesap yoksa null
        public List<ReceiptLine> TableBill(int tableId)
        {
            var orders = db.AppOrders
                .Where(o => o.TableId == tableId && o.CompanyId == companyId && o.Status != "Tamamlandı" && o.Status != "İptal")
                .OrderBy(o => o.CreatedDate)
                .ToList();
            return orders.Any() ? BillOf(orders) : null;
        }

        public List<ReceiptLine> DeliverySlip(int orderId)
        {
            var order = db.AppOrders.FirstOrDefault(o => o.OrderId == orderId && o.CompanyId == companyId && o.OrderType == "PaketServis");
            return order == null ? null : BillOf(new List<AppOrders> { order });
        }

        private List<ReceiptLine> BillOf(List<AppOrders> orders)
        {
            var ids = orders.Select(o => o.OrderId).ToList();
            var first = orders.First();

            // Aynı ürün aynı fiyatla birkaç satırdaysa tek satırda toplanır; iade edilenler fişe girmez
            var items = orders.SelectMany(o => o.AppOrderDetails)
                .Where(d => !d.IsReturned)
                .OrderBy(d => d.OrderDetailId)
                .GroupBy(d => new { d.ProductId, d.UnitPrice })
                .Select(g => new ReceiptItem
                {
                    Name = g.First().AppProducts != null ? g.First().AppProducts.ProductName : "Ürün",
                    Quantity = g.Sum(d => d.Quantity),
                    Amount = g.Sum(d => d.Quantity * d.UnitPrice),
                    IsComplimentary = g.Key.UnitPrice == 0
                }).ToList();

            decimal discount = db.OrderActionLogs
                .Where(l => l.CompanyId == companyId && ids.Contains(l.OrderId) && l.Kind == ActionLog.Discount && !l.IsUndone)
                .Sum(l => (decimal?)l.Amount) ?? 0;

            return ReceiptLayout.Bill(new BillData
            {
                Header = Header(),
                OrderId = first.OrderId,
                Place = Place(first),
                OpenedAt = first.CreatedDate,
                Items = items,
                Discount = discount,
                Total = orders.Sum(o => OrderAmounts.Value(o)),
                Cash = orders.Sum(o => o.CashAmount ?? 0),
                Card = orders.Sum(o => o.CreditCardAmount ?? 0),
                MealCard = orders.Sum(o => o.MealCardAmount ?? 0),
                Online = orders.Sum(o => o.OnlineAmount ?? 0),
                Remaining = orders.Sum(o => o.TotalAmount),
                Delivery = first.OrderType != "PaketServis" ? null : new DeliverySlip
                {
                    IsPickup = first.OrderChannel == DeliveryOptions.ChannelPickup,
                    CustomerName = first.CustomerName,
                    CustomerPhone = first.CustomerPhone,
                    Address = first.DeliveryAddress,
                    PaymentLabel = DeliveryOptions.PlanLabel(first.DeliveryPaymentPlan, first.OrderChannel),
                    ChangeFor = first.ChangeFor,
                    Note = first.OrderNote
                }
            }, DateTime.Now);
        }

        private static string Place(AppOrders order)
        {
            if (order.OrderType == "PaketServis")
                return DeliveryOptions.ChannelLabel(order.OrderChannel) + (string.IsNullOrWhiteSpace(order.ExternalOrderNo) ? "" : " #" + order.ExternalOrderNo);
            string name = order.AppTables != null ? (order.AppTables.TableNumber ?? "").Trim() : "";
            return name.Length > 0 && name.All(char.IsDigit) ? "Masa " + name : (name.Length > 0 ? name : "Masa");
        }

        private static List<ReceiptLine> Ticket(AppOrders order, List<ReceiptItem> items, bool isAddition, bool isCopy)
        {
            return ReceiptLayout.Kitchen(new KitchenTicket
            {
                OrderId = order.OrderId,
                Place = Place(order),
                Waiter = order.AppUsers != null ? order.AppUsers.FullName : null,
                Note = order.OrderNote,
                IsPriority = order.IsPriority,
                IsAddition = isAddition,
                IsCopy = isCopy,
                Items = items
            }, DateTime.Now);
        }

        // Elle yazdırma: siparişin mutfakta bekleyen bütün ürünleri; yoksa null
        public List<ReceiptLine> KitchenCopy(int orderId)
        {
            var order = db.AppOrders.FirstOrDefault(o => o.OrderId == orderId && o.CompanyId == companyId);
            var items = order == null ? null : order.AppOrderDetails
                .Where(d => !d.IsReturned && d.ReturnReason == null)
                .GroupBy(d => d.ProductId)
                .Select(g => new ReceiptItem { Name = g.First().AppProducts != null ? g.First().AppProducts.ProductName : "Ürün", Quantity = g.Sum(d => d.Quantity) })
                .ToList();
            return items == null || !items.Any() ? null : Ticket(order, items, false, true);
        }

        // ---------------------------------------------------------------- basılmamış mutfak ürünleri

        private class ClaimedLine
        {
            public int OrderId { get; set; }
            public int ProductId { get; set; }
            public int Quantity { get; set; }
        }

        private const string Unprinted = @"
                FROM dbo.AppOrderDetails d
                JOIN dbo.AppOrders o ON o.OrderId = d.OrderId
                WHERE o.CompanyId = @company AND o.Status NOT IN (N'Tamamlandı', N'İptal')
                  AND d.IsReturned = 0 AND d.ReturnReason IS NULL AND d.Quantity > d.KitchenPrintedQuantity
                  AND (o.CreatedDate >= @since OR d.CreatedDate >= @since)";

        private object[] UnprintedParameters()
        {
            return new object[]
            {
                new SqlParameter("@company", companyId),
                new SqlParameter("@since", DateTime.Now - KitchenMaxAge)
            };
        }

        // Basılmamış ürünleri alır ve aynı anda basıldı sayar. Tek bir UPDATE olduğu için iki bilgisayar aynı anda
        // sorsa bile bir ürün yalnız bir kez fişe girer.
        private List<ClaimedLine> ClaimLines()
        {
            return db.Database.SqlQuery<ClaimedLine>(@"
                UPDATE d SET KitchenPrintedQuantity = d.Quantity
                OUTPUT inserted.OrderId, inserted.ProductId, inserted.Quantity - deleted.KitchenPrintedQuantity AS Quantity" + Unprinted,
                UnprintedParameters()).ToList();
        }

        private List<List<ReceiptLine>> ClaimTickets()
        {
            var lines = ClaimLines();
            var orderIds = lines.Select(l => l.OrderId).Distinct().ToList();
            var productIds = lines.Select(l => l.ProductId).Distinct().ToList();
            if (!lines.Any()) return new List<List<ReceiptLine>>();

            var orders = db.AppOrders.Where(o => o.CompanyId == companyId && orderIds.Contains(o.OrderId)).ToList();
            var names = db.AppProducts.Where(p => p.CompanyId == companyId && productIds.Contains(p.ProductId)).ToDictionary(p => p.ProductId, p => p.ProductName);

            return orders.OrderByDescending(o => o.IsPriority).ThenBy(o => o.OrderId).Select(o =>
            {
                var mine = lines.Where(l => l.OrderId == o.OrderId).ToList();
                // Siparişin bu fişten önce de ürünü varsa fişe "ek sipariş" yazılır
                bool isAddition = o.AppOrderDetails.Where(d => !d.IsReturned).Sum(d => d.Quantity) > mine.Sum(l => l.Quantity);
                return Ticket(o, mine.GroupBy(l => l.ProductId)
                    .Select(g => new ReceiptItem { Name = names.ContainsKey(g.Key) ? names[g.Key] : "Ürün", Quantity = g.Sum(l => l.Quantity) }).ToList(), isAddition, false);
            }).ToList();
        }

        // Mutfak fişi ilk kez açıldığında ekranda zaten bekleyen ürünler basılmış sayılır; yalnız sonrakiler basılır
        public void SkipWaitingKitchen()
        {
            ClaimLines();
        }

        // ---------------------------------------------------------------- yazıcı sırası

        public List<ReceiptPrinters> PrintersFor(string kind)
        {
            var printers = db.ReceiptPrinters.Where(p => p.CompanyId == companyId);
            printers = kind == Bill ? printers.Where(p => p.PrintBill) : kind == Delivery ? printers.Where(p => p.PrintDelivery) : printers.Where(p => p.PrintKitchen);
            return printers.OrderBy(p => p.PrinterId).ToList();
        }

        // Sipariş ekranı için: off = işletme bu fişi kullanmıyor, none = yazıcı yok (istenirse ekrandaki düğmeyle tarayıcıdan basılır),
        // ready = kendiliğinden basılacak, down = yazıcıya ulaşılamıyor
        public string KindState(string kind)
        {
            if (!ReceiptKinds.For(companyId).Has(kind)) return "off";
            var printers = PrintersFor(kind);
            if (!printers.Any()) return "none";
            bool ready = kind == KitchenKind ? printers.All(p => PrinterStatus.Problem(p) == null) : printers.Any(p => PrinterStatus.Problem(p) == null);
            return ready ? "ready" : "down";
        }

        public PrintJobs Enqueue(string kind, List<ReceiptLine> lines, ReceiptPrinters printer)
        {
            var job = new PrintJobs
            {
                CompanyId = companyId,
                PrinterId = printer.PrinterId,
                Kind = kind,
                Content = JsonConvert.SerializeObject(lines, new JsonSerializerSettings { NullValueHandling = NullValueHandling.Ignore }),
                Status = Waiting,
                CreatedDate = DateTime.Now,
                ExpiresDate = DateTime.Now + (kind == KitchenKind ? KitchenMaxAge : BillMaxAge)
            };
            db.PrintJobs.Add(job);
            return job;
        }

        // Mutfak fişi basılmış ama mutfakta hâlâ bekleyen ürün silinince ya da iade edilince mutfağa iptal fişi gider.
        // items: (satır, iptal edilen basılmış adet). Fişi sıraya koyar ama kaydetmez: çağıran kendi SaveChanges'iyle kaydeder.
        // Hazırlanmış (ReturnReason dolu) ürünler için fiş gitmez; yemek zaten yapılmıştır.
        public void EnqueueKitchenCancel(AppOrders order, IEnumerable<Tuple<AppOrderDetails, int>> items, string by, string reason, bool wholeOrder)
        {
            var lines = items.Where(i => i.Item2 > 0 && i.Item1.ReturnReason == null && !i.Item1.IsReturned).ToList();
            if (!lines.Any() || !ReceiptKinds.For(companyId).kitchen) return;
            var printers = PrintersFor(KitchenKind);
            if (!printers.Any()) return;

            var ticket = ReceiptLayout.KitchenCancelled(new KitchenCancel
            {
                OrderId = order.OrderId,
                Place = Place(order),
                By = by,
                Reason = reason,
                WholeOrder = wholeOrder,
                Items = lines.GroupBy(i => i.Item1.ProductId)
                    .Select(g => new ReceiptItem { Name = g.First().Item1.AppProducts != null ? g.First().Item1.AppProducts.ProductName : "Ürün", Quantity = g.Sum(i => i.Item2) })
                    .ToList()
            }, DateTime.Now);
            foreach (var printer in printers) Enqueue(KitchenKind, ticket, printer);
        }

        // Yazıcı programı her sorduğunda: yeni mutfak ürünlerini mutfak yazıcılarının sırasına koyar.
        // Ürünü "basıldı" saymak ile fişi sıraya yazmak aynı işlemdedir; arada hata olursa fiş kaybolmaz.
        public void EnqueueNewKitchen()
        {
            if (!ReceiptKinds.For(companyId).kitchen) return;
            var printers = PrintersFor(KitchenKind);
            if (!printers.Any()) return;
            if (db.Database.SqlQuery<int>("SELECT TOP 1 d.OrderId" + Unprinted, UnprintedParameters()).Count() == 0) return;

            using (var tx = db.Database.BeginTransaction())
            {
                foreach (var ticket in ClaimTickets())
                    foreach (var printer in printers) Enqueue(KitchenKind, ticket, printer);
                db.SaveChanges();
                tx.Commit();
            }
        }
    }
}
