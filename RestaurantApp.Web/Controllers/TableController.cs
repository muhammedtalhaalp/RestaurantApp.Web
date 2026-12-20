using System;
using System.Collections.Generic;
using System.Linq;
using System.Web.Mvc;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Filters;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Controllers
{
    [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
    public class TableController : TenantController
    {
        private RestaurantAppDBEntities db = new RestaurantAppDBEntities();

        #region MASA KONTROLÜ, PARÇALI ÖDEME VE MASA BOŞALTMA İŞLEMLERİ

        [HttpGet]
        public ActionResult TableControl()
        {
            return View("~/Views/Order/TableControl.cshtml");
        }

        // DOLU MASALARI LİSTELEME
        [HttpGet]
        public JsonResult GetOccupiedTables()
        {
            try
            {
                var occupiedTables = TableOrder.Sort(db, CurrentCompanyId, db.AppTables.Where(t => t.IsActive && t.CompanyId == CurrentCompanyId && t.Status == "Dolu"))
                    .Select(t =>
                    {
                        var activeOrders = GetActiveOrders(t.TableId);

                        decimal totalAmount = activeOrders.Sum(o => (decimal?)o.TotalAmount) ?? 0;

                        // Kalan tutar 0 veya daha az ise ödeme tamamlanmıştır
                        bool isPaid = activeOrders.Any() && totalAmount <= 0;

                        return new
                        {
                            tableId = t.TableId,
                            tableName = t.TableNumber,
                            section = t.Section ?? "Salon",
                            status = t.Status,
                            totalAmount = totalAmount > 0 ? totalAmount : 0,
                            isPaid = isPaid
                        };
                    }).ToList();

                return Json(new { success = true, data = occupiedTables }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Dolu masalar yüklenirken hata oluştu: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        // Masadaki açık siparişler, en eskiden yeniye
        private List<AppOrders> GetActiveOrders(int tableId)
        {
            return db.AppOrders
                .Where(o => o.TableId == tableId && o.CompanyId == CurrentCompanyId && o.Status != "Tamamlandı" && o.Status != "İptal")
                .OrderBy(o => o.CreatedDate)
                .ToList();
        }

        // Ödemeyi açık siparişlere en eskiden başlayarak dağıtır ve her siparişin kalan borcundan (TotalAmount) düşer.
        // Kalan borcu aşan kısım kaydedilmez. Gerçekten tahsil edilen toplamı döner.
        private static decimal ApplyPayment(List<AppOrders> orders, decimal cash, decimal credit, decimal meal, string paymentType)
        {
            decimal applied = 0;

            foreach (var order in orders)
            {
                decimal room = order.TotalAmount;
                if (room <= 0) continue;

                decimal cashPart = Math.Min(cash, room); cash -= cashPart; room -= cashPart;
                decimal creditPart = Math.Min(credit, room); credit -= creditPart; room -= creditPart;
                decimal mealPart = Math.Min(meal, room); meal -= mealPart;

                decimal orderPaid = cashPart + creditPart + mealPart;
                if (orderPaid <= 0) continue;

                order.CashAmount = (order.CashAmount ?? 0) + cashPart;
                order.CreditCardAmount = (order.CreditCardAmount ?? 0) + creditPart;
                order.MealCardAmount = (order.MealCardAmount ?? 0) + mealPart;
                order.TotalAmount -= orderPaid;
                order.PaymentType = paymentType;

                applied += orderPaid;
            }

            return applied;
        }

        // Ödemeyi geçmişe yazar: before, ApplyPayment'tan önceki toplamlar (PaidTotals)
        private static decimal[] PaidTotals(List<AppOrders> orders)
        {
            return new[] { orders.Sum(o => o.CashAmount ?? 0), orders.Sum(o => o.CreditCardAmount ?? 0), orders.Sum(o => o.MealCardAmount ?? 0) };
        }

        private void LogPayment(List<AppOrders> orders, decimal[] before, string items)
        {
            var paid = PaidTotals(orders).Zip(before, (now, old) => now - old).ToArray();
            decimal remaining = orders.Sum(o => o.TotalAmount);
            Log(db, ActivityLog.Payment, "Ödeme aldı", ActivityText.Join(
                    paid[0] > 0 ? $"Nakit {paid[0]:N2} ₺" : null,
                    paid[1] > 0 ? $"Kart {paid[1]:N2} ₺" : null,
                    paid[2] > 0 ? $"Yemek kartı {paid[2]:N2} ₺" : null,
                    remaining > 0 ? $"Kalan {remaining:N2} ₺" : "Hesap tamamen ödendi",
                    items),
                orders.First(), amount: paid.Sum());
        }

        // 1. ÜRÜN BAZLI PARÇALI ÖDEME (ÖDENEN ADETLER PaidQuantity'YE YAZILIR, SATIRLAR SİLİNMEZ)
        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult PayByItems(int tableId, List<PaidItemModel> paidItems, decimal? cashAmount, decimal? creditCardAmount, decimal? mealCardAmount, string paymentType)
        {
            try
            {
                if (paidItems == null || !paidItems.Any(p => p.Quantity > 0))
                {
                    return Json(new { success = false, message = "Lütfen ödenecek en az bir ürün seçiniz." });
                }

                decimal totalCash = cashAmount ?? 0;
                decimal totalCredit = creditCardAmount ?? 0;
                decimal totalMeal = mealCardAmount ?? 0;

                if (totalCash < 0 || totalCredit < 0 || totalMeal < 0)
                {
                    return Json(new { success = false, message = "Ödeme tutarları negatif olamaz." });
                }

                var activeOrders = GetActiveOrders(tableId);
                if (!activeOrders.Any())
                {
                    return Json(new { success = false, message = "Aktif sipariş bulunamadı." });
                }

                var orderIds = activeOrders.Select(o => o.OrderId).ToList();
                decimal remainingBefore = activeOrders.Sum(o => o.TotalAmount);
                decimal selectedItemsValue = 0;
                var itemNames = new List<string>();

                foreach (var pItem in paidItems.Where(p => p.Quantity > 0))
                {
                    var detail = db.AppOrderDetails.FirstOrDefault(d => d.OrderDetailId == pItem.OrderDetailId && orderIds.Contains(d.OrderId));
                    if (detail == null || detail.IsReturned)
                    {
                        return Json(new { success = false, message = "Seçilen ürünlerden biri bu masada bulunamadı veya iade edilmiş." });
                    }

                    int unpaidQuantity = detail.Quantity - detail.PaidQuantity;
                    if (pItem.Quantity > unpaidQuantity)
                    {
                        return Json(new { success = false, message = "Seçilen ürünlerden birinin ödemesi zaten alınmış. Lütfen adisyonu yenileyin." });
                    }

                    detail.PaidQuantity += pItem.Quantity;
                    selectedItemsValue += pItem.Quantity * detail.UnitPrice;
                    itemNames.Add($"{pItem.Quantity}× {detail.AppProducts?.ProductName ?? "Ürün"}");
                }

                // Ödeme, seçilen ürünlerin tutarını (kalan borçla sınırlı) karşılamalı
                decimal requiredPayment = Math.Min(selectedItemsValue, remainingBefore);
                if (totalCash + totalCredit + totalMeal < requiredPayment - 0.01m)
                {
                    return Json(new { success = false, message = $"Girilen ödeme ({totalCash + totalCredit + totalMeal:N2} ₺), seçilen ürünlerin tutarını ({requiredPayment:N2} ₺) karşılamıyor." });
                }

                string finalPayType = !string.IsNullOrWhiteSpace(paymentType) ? paymentType : "Parçalı Ödeme";
                var paidBefore = PaidTotals(activeOrders);
                ApplyPayment(activeOrders, totalCash, totalCredit, totalMeal, finalPayType);
                LogPayment(activeOrders, paidBefore, string.Join(", ", itemNames));

                db.SaveChanges();

                decimal remainingTotal = activeOrders.Sum(o => o.TotalAmount);

                return Json(new
                {
                    success = true,
                    message = "Seçilen ürünlerin ödemesi alındı.",
                    remainingAmount = remainingTotal,
                    isFullyPaid = remainingTotal <= 0
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Ödeme işlenirken hata: " + ErrorLog.Hide(ex) });
            }
        }

        // 2. SERBEST TUTAR BAZLI PARÇALI ÖDEME
        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult PayByAmount(int tableId, decimal paidAmount, decimal? cashAmount, decimal? creditCardAmount, decimal? mealCardAmount, string paymentType)
        {
            try
            {
                decimal totalCash = cashAmount ?? 0;
                decimal totalCredit = creditCardAmount ?? 0;
                decimal totalMeal = mealCardAmount ?? 0;

                if (totalCash < 0 || totalCredit < 0 || totalMeal < 0 || totalCash + totalCredit + totalMeal <= 0)
                {
                    return Json(new { success = false, message = "Lütfen geçerli bir ödeme tutarı giriniz." });
                }

                var activeOrders = GetActiveOrders(tableId);
                if (!activeOrders.Any())
                {
                    return Json(new { success = false, message = "Aktif sipariş bulunamadı." });
                }

                string finalPayType = !string.IsNullOrWhiteSpace(paymentType) ? paymentType : "Parçalı Ödeme";
                var paidBefore = PaidTotals(activeOrders);
                decimal applied = ApplyPayment(activeOrders, totalCash, totalCredit, totalMeal, finalPayType);

                if (applied <= 0)
                {
                    return Json(new { success = false, message = "Bu masanın ödenecek borcu bulunmuyor." });
                }
                LogPayment(activeOrders, paidBefore, null);

                db.SaveChanges();

                decimal remainingTotal = activeOrders.Sum(o => o.TotalAmount);

                return Json(new
                {
                    success = true,
                    message = $"{applied:N2} ₺ tutarındaki ödeme alındı.",
                    remainingAmount = remainingTotal,
                    isFullyPaid = remainingTotal <= 0
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Ödeme işlenirken hata: " + ErrorLog.Hide(ex) });
            }
        }

        // 3. MASAYI BOŞALTMA İŞLEMİ
        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult VacateTable(int tableId)
        {
            try
            {
                var activeOrders = GetActiveOrders(tableId);

                decimal remainingTotal = activeOrders.Sum(o => o.TotalAmount);
                if (remainingTotal > 0)
                {
                    return Json(new { success = false, message = $"Masanın {remainingTotal:N2} ₺ ödenmemiş hesabı var. Önce ödemeyi alınız." });
                }

                DateTime now = DateTime.Now;

                foreach (var order in activeOrders)
                {
                    order.Status = "Tamamlandı";
                    order.CompletedDate = now;
                }

                var table = db.AppTables.FirstOrDefault(t => t.TableId == tableId && t.CompanyId == CurrentCompanyId);
                if (table != null)
                {
                    table.Status = "Bos";
                    Log(db, ActivityLog.Order, "Masayı kapattı", null, activeOrders.FirstOrDefault(), table.TableNumber,
                        activeOrders.Any() ? activeOrders.Sum(o => OrderAmounts.Value(o)) : (decimal?)null);
                }

                db.SaveChanges();

                return Json(new { success = true, message = "Masa boşaltıldı ve yeni müşteriler için hazır hale getirildi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Masa boşaltılırken hata oluştu: " + ErrorLog.Hide(ex) });
            }
        }

        #endregion

        #region İKRAM VE İNDİRİM (yalnızca Admin ve Kasiyer)

        // İkram edilen satırın birim fiyatı 0 olur; eski fiyat işlem kaydında durur. İndirim ise kalan borçtan düşülür.
        // Her ikisi de TotalAmount'u yalnızca artırıp azaltır (yeniden hesaplamaz) ve OrderActionLogs'a yazılır.

        private AppOrders OpenOrderOf(AppOrderDetails detail)
        {
            int companyId = CurrentCompanyId;
            return db.AppOrders.FirstOrDefault(o => o.OrderId == detail.OrderId && o.CompanyId == companyId
                && o.OrderType == "Masa" && o.Status != "Tamamlandı" && o.Status != "İptal");
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Kasiyer")]
        public JsonResult MakeComplimentary(int orderDetailId, int quantity, string reason)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(reason)) return Json(new { success = false, message = "Lütfen ikram sebebini seçin." });

                var detail = db.AppOrderDetails.FirstOrDefault(d => d.OrderDetailId == orderDetailId);
                var order = detail == null ? null : OpenOrderOf(detail);
                if (order == null || detail.IsReturned) return Json(new { success = false, message = "Ürün açık adisyonda bulunamadı." });
                if (detail.UnitPrice <= 0) return Json(new { success = false, message = "Bu ürün zaten ikram edilmiş." });
                if (detail.PaidQuantity > 0) return Json(new { success = false, message = "Ödemesi alınmış ürün ikram edilemez." });
                if (quantity < 1 || quantity > detail.Quantity) return Json(new { success = false, message = "Geçerli bir adet girin." });

                decimal amount = quantity * detail.UnitPrice;
                if (amount > order.TotalAmount)
                    return Json(new { success = false, message = $"Ürünün tutarı ({amount:N2} ₺) kalan hesaptan ({order.TotalAmount:N2} ₺) fazla. Ödeme alınmış ya da indirim yapılmış hesapta bu ürün ikram edilemez." });

                using (var tx = db.Database.BeginTransaction())
                {
                    // Satırın yalnızca bir kısmı ikram edilirse o kadarı ayrı satıra geçer
                    var target = detail;
                    if (quantity < detail.Quantity)
                    {
                        int printed = KitchenPrint.SplitShare(detail.KitchenPrintedQuantity, quantity);
                        detail.KitchenPrintedQuantity -= printed;
                        detail.Quantity -= quantity;
                        target = new AppOrderDetails
                        {
                            OrderId = detail.OrderId,
                            ProductId = detail.ProductId,
                            Quantity = quantity,
                            UnitPrice = detail.UnitPrice,
                            IsReturned = false,
                            ReturnReason = detail.ReturnReason,
                            PaidQuantity = 0,
                            KitchenPrintedQuantity = printed,
                            CreatedDate = detail.CreatedDate
                        };
                        db.AppOrderDetails.Add(target);
                        db.SaveChanges();
                    }

                    ActionLog.Add(db, order, CurrentCompanyId, CurrentUserId, ActionLog.Complimentary, amount, reason, target, quantity);
                    target.UnitPrice = 0;
                    order.TotalAmount -= amount;
                    db.SaveChanges();
                    tx.Commit();
                }
                return Json(new { success = true, message = $"İkram edildi, hesaptan {amount:N2} ₺ düşüldü." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İkram kaydedilemedi: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Kasiyer")]
        public JsonResult UndoComplimentary(int orderDetailId)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var detail = db.AppOrderDetails.FirstOrDefault(d => d.OrderDetailId == orderDetailId);
                var order = detail == null ? null : OpenOrderOf(detail);
                if (order == null || detail.IsReturned) return Json(new { success = false, message = "Ürün açık adisyonda bulunamadı." });

                var log = db.OrderActionLogs.FirstOrDefault(l => l.CompanyId == companyId && l.OrderDetailId == orderDetailId && l.Kind == ActionLog.Complimentary && !l.IsUndone);
                if (log == null || detail.UnitPrice != 0) return Json(new { success = false, message = "Geri alınacak ikram bulunamadı." });
                if (detail.PaidQuantity > 0) return Json(new { success = false, message = "Ödemesi kapatılmış ikram geri alınamaz." });

                detail.UnitPrice = log.UnitPrice;
                decimal amount = detail.Quantity * detail.UnitPrice;
                order.TotalAmount += amount;
                log.IsUndone = true;
                ActionLog.Add(db, order, companyId, CurrentUserId, ActionLog.ComplimentaryUndone, amount, null, detail, detail.Quantity);
                db.SaveChanges();
                return Json(new { success = true, message = "İkram geri alındı." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İkram geri alınamadı: " + ErrorLog.Hide(ex) });
            }
        }

        // isPercent: kalan hesabın yüzdesi; değilse doğrudan tutar. İndirim açık siparişlere en eskiden başlayarak dağıtılır.
        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Kasiyer")]
        public JsonResult ApplyDiscount(int tableId, bool isPercent, decimal value, string reason)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(reason)) return Json(new { success = false, message = "Lütfen indirim sebebini seçin." });

                var orders = GetActiveOrders(tableId).Where(o => o.TotalAmount > 0).ToList();
                decimal remaining = orders.Sum(o => o.TotalAmount);
                if (remaining <= 0) return Json(new { success = false, message = "Bu masanın ödenecek hesabı yok." });
                if (value <= 0 || (isPercent && value > 100)) return Json(new { success = false, message = "Geçerli bir indirim girin." });

                decimal discount = isPercent ? remaining * value / 100 : value;
                if (discount > remaining) return Json(new { success = false, message = $"İndirim, kalan hesaptan ({remaining:N2} ₺) fazla olamaz." });
                discount = Math.Round(discount, 2, MidpointRounding.AwayFromZero);
                if (discount <= 0) return Json(new { success = false, message = "Geçerli bir indirim girin." });

                string note = isPercent ? $"%{value:0.##} · {reason.Trim()}" : reason;
                decimal left = discount;
                foreach (var order in orders)
                {
                    decimal part = Math.Min(left, order.TotalAmount);
                    if (part <= 0) break;
                    order.TotalAmount -= part;
                    left -= part;
                    ActionLog.Add(db, order, CurrentCompanyId, CurrentUserId, ActionLog.Discount, part, note);
                }
                db.SaveChanges();
                return Json(new { success = true, message = $"{discount:N2} ₺ indirim yapıldı." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İndirim kaydedilemedi: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Kasiyer")]
        public JsonResult RemoveDiscount(int tableId)
        {
            try
            {
                int companyId = CurrentCompanyId;
                var orders = GetActiveOrders(tableId);
                var ids = orders.Select(o => o.OrderId).ToList();
                var logs = db.OrderActionLogs.Where(l => l.CompanyId == companyId && ids.Contains(l.OrderId) && l.Kind == ActionLog.Discount && !l.IsUndone).ToList();
                if (!logs.Any()) return Json(new { success = false, message = "Kaldırılacak indirim bulunamadı." });

                foreach (var group in logs.GroupBy(l => l.OrderId))
                {
                    var order = orders.First(o => o.OrderId == group.Key);
                    decimal amount = group.Sum(l => l.Amount);
                    order.TotalAmount += amount;
                    foreach (var log in group) log.IsUndone = true;
                    ActionLog.Add(db, order, companyId, CurrentUserId, ActionLog.DiscountUndone, amount, null);
                }
                db.SaveChanges();
                return Json(new { success = true, message = "İndirim kaldırıldı." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "İndirim kaldırılamadı: " + ErrorLog.Hide(ex) });
            }
        }

        #endregion

        #region MASA TAŞIMA VE BİRLEŞTİRME

        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult TransferTable(int sourceTableId, int targetTableId)
        {
            try
            {
                if (sourceTableId == targetTableId) return Json(new { success = false, message = "Kaynak ve hedef masa aynı olamaz." });

                var sourceOrders = GetActiveOrders(sourceTableId);
                if (!sourceOrders.Any()) return Json(new { success = false, message = "Taşınacak masada aktif sipariş bulunamadı." });

                var targetTable = db.AppTables.FirstOrDefault(t => t.TableId == targetTableId && t.CompanyId == CurrentCompanyId && t.IsActive);
                if (targetTable == null) return Json(new { success = false, message = "Hedef masa bulunamadı." });
                if (targetTable.Status == "Dolu") return Json(new { success = false, message = "Hedef masa dolu. Masa Birleştirme kullanınız." });

                foreach (var order in sourceOrders) order.TableId = targetTableId;

                var sourceTable = db.AppTables.FirstOrDefault(t => t.TableId == sourceTableId && t.CompanyId == CurrentCompanyId);
                if (sourceTable != null) sourceTable.Status = "Bos";
                targetTable.Status = "Dolu";

                foreach (var order in sourceOrders)
                    Log(db, ActivityLog.Order, "Masayı taşıdı", $"{sourceTable?.TableNumber ?? "Masa"} → {targetTable.TableNumber}", order, targetTable.TableNumber);
                db.SaveChanges();
                return Json(new { success = true, message = $"Siparişler {targetTable.TableNumber} masasına taşındı." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) });
            }
        }

        [HttpPost]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult MergeTables(int sourceTableId, int targetTableId)
        {
            try
            {
                if (sourceTableId == targetTableId) return Json(new { success = false, message = "Aynı masayı kendisiyle birleştiremezsiniz." });

                var sourceOrders = GetActiveOrders(sourceTableId);
                var targetOrders = GetActiveOrders(targetTableId);

                if (!sourceOrders.Any() || !targetOrders.Any()) return Json(new { success = false, message = "Birleştirilecek aktif siparişler bulunamadı." });

                // KISMİ ÖDEME KONTROLÜ: Herhangi bir masada önceden ödeme yapılmışsa birleştirmeyi engelle
                bool isPartiallyPaid = sourceOrders.Concat(targetOrders).Any(o =>
                    (o.CashAmount ?? 0) > 0 || (o.CreditCardAmount ?? 0) > 0 || (o.MealCardAmount ?? 0) > 0);

                if (isPartiallyPaid)
                {
                    return Json(new
                    {
                        success = false,
                        message = "Daha önce adisyon miktarının bir kısmı ödendiği için bu masa birleştirilemez! Lütfen önce açık hesabı kapatınız."
                    });
                }

                var targetOrder = targetOrders.First();

                // Kaynak masadaki tüm açık siparişlerin ürünleri ve kalan borcu hedef siparişe aktarılır
                foreach (var sourceOrder in sourceOrders)
                {
                    var sourceDetails = db.AppOrderDetails.Where(d => d.OrderId == sourceOrder.OrderId).ToList();
                    foreach (var detail in sourceDetails) detail.OrderId = targetOrder.OrderId;

                    targetOrder.TotalAmount += sourceOrder.TotalAmount;
                    if (sourceOrder.IsPriority) targetOrder.IsPriority = true;

                    // İndirim ve ikram kayıtları da adisyonla birlikte taşınır (geri alınabilsinler)
                    foreach (var log in db.OrderActionLogs.Where(l => l.OrderId == sourceOrder.OrderId).ToList()) log.OrderId = targetOrder.OrderId;

                    sourceOrder.Status = "İptal";
                    sourceOrder.TotalAmount = 0;
                }

                var sourceTable = db.AppTables.FirstOrDefault(t => t.TableId == sourceTableId && t.CompanyId == CurrentCompanyId);
                if (sourceTable != null) sourceTable.Status = "Bos";

                Log(db, ActivityLog.Order, "Masaları birleştirdi",
                    $"{sourceTable?.TableNumber ?? "Masa"} ({string.Join(", ", sourceOrders.Select(o => "#" + o.OrderId))}) buraya eklendi", targetOrder);
                db.SaveChanges();

                return Json(new { success = true, message = "Masalar başarıyla birleştirildi." });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) });
            }
        }

        #endregion

        [HttpGet]
        [JwtAuthorize(Roles = "Admin, Garson, Kasiyer")]
        public JsonResult GetEmptyTables()
        {
            try
            {
                var emptyTables = TableOrder.Sort(db, CurrentCompanyId, db.AppTables.Where(t => t.IsActive && t.CompanyId == CurrentCompanyId && t.Status == "Bos"))
                    .Select(t => new { tableId = t.TableId, tableName = t.TableNumber }).ToList();
                return Json(new { success = true, data = emptyTables }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = "Hata: " + ErrorLog.Hide(ex) }, JsonRequestBehavior.AllowGet);
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) db.Dispose();
            base.Dispose(disposing);
        }
    }

    public class PaidItemModel
    {
        public int OrderDetailId { get; set; }
        public int Quantity { get; set; }
    }
}
