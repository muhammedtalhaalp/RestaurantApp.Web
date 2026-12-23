using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace RestaurantApp.Web.Helpers
{
    // Fişin bir satırı. Tarayıcı (lz-receipt.js) ve yazıcı programı (tools/print-agent) aynı satırları çizer.
    // t türleri: title, center, kind, small (ortalı) · hr · row, head, item, total (a solda, b sağda)
    //            text, strong · box, boxc (çerçeveli) · flag (siyah zemin) · place (büyük) · kitem (a adet, b ürün)
    // Yeni tür eklenirse iki çizici de güncellenmeli; tanımadıkları türü düz yazı basarlar.
    public class ReceiptLine
    {
        public string t { get; set; }
        public string a { get; set; }
        public string b { get; set; }
    }

    public class ReceiptHeader
    {
        public string Title { get; set; }
        public string Address { get; set; }
        public string Phone { get; set; }
        public string FooterNote { get; set; }
    }

    public class ReceiptItem
    {
        public string Name { get; set; }
        public int Quantity { get; set; }
        public decimal Amount { get; set; }
        public bool IsComplimentary { get; set; }
    }

    public class DeliverySlip
    {
        public bool IsPickup { get; set; }
        public string CustomerName { get; set; }
        public string CustomerPhone { get; set; }
        public string Address { get; set; }
        public string PaymentLabel { get; set; }
        public decimal? ChangeFor { get; set; }
        public string Note { get; set; }
    }

    public class BillData
    {
        public ReceiptHeader Header { get; set; }
        public int OrderId { get; set; }
        public string Place { get; set; }
        public DateTime OpenedAt { get; set; }
        public List<ReceiptItem> Items { get; set; }
        public decimal Discount { get; set; }
        public decimal Total { get; set; }
        public decimal Cash { get; set; }
        public decimal Card { get; set; }
        public decimal MealCard { get; set; }
        public decimal Online { get; set; }
        public decimal Remaining { get; set; }
        public DeliverySlip Delivery { get; set; }   // paket siparişte dolu
    }

    public class KitchenTicket
    {
        public int OrderId { get; set; }
        public string Place { get; set; }
        public string Waiter { get; set; }
        public string Note { get; set; }
        public bool IsPriority { get; set; }
        public bool IsAddition { get; set; }
        public bool IsCopy { get; set; }
        public List<ReceiptItem> Items { get; set; }
    }

    // Fişi mutfağa basılmış ama henüz hazırlanmamış ürün silinince ya da sipariş iptal edilince mutfağa giden fiş
    public class KitchenCancel
    {
        public int OrderId { get; set; }
        public string Place { get; set; }
        public string By { get; set; }
        public string Reason { get; set; }
        public bool WholeOrder { get; set; }
        public List<ReceiptItem> Items { get; set; }
    }

    public static class ReceiptLayout
    {
        private static readonly CultureInfo Tr = CultureInfo.GetCultureInfo("tr-TR");

        // Tutar ile ₺ ayrı satıra bölünmesin diye aradaki boşluk bölünmez boşluktur
        public static string Money(decimal value)
        {
            return value.ToString("N2", Tr) + " ₺";
        }

        private static string Date(DateTime value)
        {
            return value.ToString("dd.MM.yyyy HH:mm", CultureInfo.InvariantCulture);
        }

        private sealed class Builder
        {
            public readonly List<ReceiptLine> Lines = new List<ReceiptLine>();

            public void Add(string type, string a = null, string b = null)
            {
                Lines.Add(new ReceiptLine { t = type, a = a, b = b });
            }

            // Boş bilgi fişe girmez
            public void AddIf(string type, string value, string prefix = "")
            {
                if (!string.IsNullOrWhiteSpace(value)) Add(type, prefix + value.Trim());
            }
        }

        public static List<ReceiptLine> Bill(BillData d, DateTime now)
        {
            var r = new Builder();
            var v = d.Delivery;

            r.AddIf("title", d.Header.Title);
            r.AddIf("center", d.Header.Address);
            r.AddIf("center", d.Header.Phone, "Tel: ");
            r.Add("kind", v != null ? "PAKET FİŞİ" : "HESAP FİŞİ");
            r.Add("hr");
            r.Add("head", d.Place, "Sipariş #" + d.OrderId);
            r.Add("row", "Açılış", Date(d.OpenedAt));
            r.Add("row", "Baskı", Date(now));

            if (v != null)
            {
                r.Add("hr");
                r.AddIf("strong", v.CustomerName);
                r.AddIf("text", v.CustomerPhone, "Tel: ");
                if (v.IsPickup) r.Add("strong", "GEL-AL (müşteri teslim alacak)");
                else r.AddIf("text", v.Address);
                r.AddIf("box", v.Note, "Not: ");
            }

            r.Add("hr");
            foreach (var i in d.Items) r.Add("item", i.Quantity + " × " + i.Name, i.IsComplimentary ? "İKRAM" : Money(i.Amount));
            r.Add("hr");

            if (d.Discount > 0)
            {
                r.Add("row", "Ara toplam", Money(d.Total + d.Discount));
                r.Add("row", "İndirim", "−" + Money(d.Discount));
            }
            r.Add("total", "TOPLAM", Money(d.Total));

            bool anyPaid = false;
            foreach (var p in new[] { Tuple.Create("Nakit", d.Cash), Tuple.Create("Kart", d.Card), Tuple.Create("Yemek kartı", d.MealCard), Tuple.Create("Online", d.Online) })
            {
                if (p.Item2 <= 0) continue;
                anyPaid = true;
                r.Add("row", "Ödenen (" + p.Item1 + ")", Money(p.Item2));
            }

            if (d.Remaining <= 0)
            {
                r.Add("boxc", "ÖDENDİ");
            }
            else if (v != null)
            {
                r.Add("boxc", (string.IsNullOrWhiteSpace(v.PaymentLabel) ? "Tahsil edilecek" : v.PaymentLabel).ToUpper(Tr) + ": " + Money(d.Remaining));
                if (v.ChangeFor > d.Remaining)
                    r.Add("text", "Müşteri " + Money(v.ChangeFor.Value) + " verecek, para üstü " + Money(v.ChangeFor.Value - d.Remaining));
            }
            else if (anyPaid)
            {
                r.Add("total", "KALAN", Money(d.Remaining));
            }

            r.Add("hr");
            r.AddIf("center", d.Header.FooterNote);
            r.Add("small", "Bilgi fişidir, mali değeri yoktur.");
            return r.Lines;
        }

        public static List<ReceiptLine> Kitchen(KitchenTicket d, DateTime now)
        {
            var r = new Builder();
            r.Add("place", d.Place);
            if (d.IsPriority) r.Add("flag", "ACİL SİPARİŞ");
            if (d.IsAddition) r.Add("flag", "EK SİPARİŞ");
            if (d.IsCopy) r.Add("kind", "TEKRAR BASKI");
            r.Add("row", Date(now), "Sipariş #" + d.OrderId);
            r.AddIf("text", d.Waiter, "Siparişi açan: ");
            r.Add("hr");
            foreach (var i in d.Items) r.Add("kitem", i.Quantity.ToString(CultureInfo.InvariantCulture), i.Name);
            r.AddIf("box", d.Note, "Not: ");
            return r.Lines;
        }

        public static List<ReceiptLine> KitchenCancelled(KitchenCancel d, DateTime now)
        {
            var r = new Builder();
            r.Add("place", d.Place);
            r.Add("flag", d.WholeOrder ? "SİPARİŞ İPTAL" : "İPTAL");
            r.Add("strong", "Aşağıdakileri hazırlamayın");
            r.Add("row", Date(now), "Sipariş #" + d.OrderId);
            r.AddIf("text", d.By, "İptal eden: ");
            r.Add("hr");
            foreach (var i in d.Items) r.Add("kitem", i.Quantity.ToString(CultureInfo.InvariantCulture), i.Name);
            r.AddIf("box", d.Reason, "Sebep: ");
            return r.Lines;
        }

        // Ayar sayfasındaki önizleme ve deneme baskısı
        public static List<ReceiptLine> Sample(string kind, ReceiptHeader header, DateTime now)
        {
            var items = new List<ReceiptItem>
            {
                new ReceiptItem { Name = "Mercimek Çorbası", Quantity = 2, Amount = 240 },
                new ReceiptItem { Name = "Adana Kebap", Quantity = 2, Amount = 760 },
                new ReceiptItem { Name = "Ayran", Quantity = 3, Amount = 120 }
            };
            if (kind == "kitchen")
                return Kitchen(new KitchenTicket { OrderId = 1024, Place = "Masa 4", Waiter = "Örnek Garson", Note = "Bir çorba limonsuz olsun", IsAddition = true, Items = items }, now);

            var bill = new BillData
            {
                Header = header, OrderId = 1024, Place = "Masa 4", OpenedAt = now.AddMinutes(-50), Total = 1120, Remaining = 1120,
                Items = items.Concat(new[] { new ReceiptItem { Name = "Künefe", Quantity = 1, IsComplimentary = true } }).ToList()
            };
            if (kind == "delivery")
            {
                bill.Place = "Telefon";
                bill.OpenedAt = now.AddMinutes(-5);
                bill.Delivery = new DeliverySlip { CustomerName = "Örnek Müşteri", CustomerPhone = "0500 000 00 00", Address = "Örnek Mah. Çınar Sok. No:12 D:3", PaymentLabel = "Kapıda Nakit", ChangeFor = 1200, Note = "Zile basmayın" };
            }
            return Bill(bill, now);
        }
    }
}
