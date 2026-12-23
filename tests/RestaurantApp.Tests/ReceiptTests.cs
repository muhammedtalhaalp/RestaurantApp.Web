using System;
using System.Collections.Generic;
using System.Linq;
using LezzetYazici;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    // Fiş satırları (ReceiptLayout), yazıcı adları ve yazıcı programının dosya adındaki bağlantı bilgisi
    [TestClass]
    public class ReceiptTests
    {
        private static readonly DateTime Now = new DateTime(2026, 12, 16, 13, 0, 0);

        private static BillData Bill(decimal total, decimal remaining)
        {
            return new BillData
            {
                Header = new ReceiptHeader { Title = "Deneme Lokantası" }, OrderId = 7, Place = "Masa 4", OpenedAt = Now.AddHours(-1), Total = total, Remaining = remaining,
                Items = new List<ReceiptItem> { new ReceiptItem { Name = "Çorba", Quantity = 2, Amount = 240 } }
            };
        }

        private static string Text(BillData d)
        {
            return string.Join("\n", ReceiptLayout.Bill(d, Now).Select(l => l.t + "|" + l.a + "|" + l.b)).Replace('\u00a0', ' ');
        }

        [TestMethod]
        public void OdenmemisHesaptaYalnizToplamYazar()
        {
            string t = Text(Bill(1240, 1240));
            StringAssert.Contains(t, "total|TOPLAM|1.240,00 ₺");
            StringAssert.Contains(t, "item|2 × Çorba|240,00 ₺");
            StringAssert.Contains(t, "mali değeri yoktur");
            Assert.IsFalse(t.Contains("KALAN") || t.Contains("ÖDENDİ") || t.Contains("İndirim"));
        }

        [TestMethod]
        public void IndirimdeAraToplamIndirimdenOncekiTutardir()
        {
            var d = Bill(200, 200);
            d.Discount = 40;
            StringAssert.Contains(Text(d), "row|Ara toplam|240,00 ₺");
            StringAssert.Contains(Text(d), "row|İndirim|−40,00 ₺");
        }

        [TestMethod]
        public void ParcaliOdemedeOdenenVeKalanAyriYazar()
        {
            var d = Bill(240, 140);
            d.Cash = 100;
            StringAssert.Contains(Text(d), "row|Ödenen (Nakit)|100,00 ₺");
            StringAssert.Contains(Text(d), "total|KALAN|140,00 ₺");
            d.Remaining = 0;
            StringAssert.Contains(Text(d), "boxc|ÖDENDİ|");
        }

        [TestMethod]
        public void PaketFisindeTahsilatVeParaUstu()
        {
            var d = Bill(240, 240);
            d.Delivery = new DeliverySlip { CustomerName = "Ali", Address = "Sokak 1", PaymentLabel = "Kapıda Nakit", ChangeFor = 300 };
            string t = Text(d);
            StringAssert.Contains(t, "boxc|KAPIDA NAKİT: 240,00 ₺|");
            StringAssert.Contains(t, "para üstü 60,00 ₺");
            Assert.IsFalse(t.Contains("Not:"), "boş not fişe girmemeli");
        }

        [TestMethod]
        public void MutfakFisindeFiyatYoktur()
        {
            var lines = ReceiptLayout.Sample("kitchen", new ReceiptHeader(), Now);
            Assert.IsFalse(lines.Any(l => (l.a + l.b).Contains("₺")));
            Assert.IsTrue(lines.Any(l => l.t == "flag" && l.a == "EK SİPARİŞ"));
        }

        [TestMethod]
        public void MutfakIptalFisiNeyinHazirlanmayacaginiYazar()
        {
            var lines = ReceiptLayout.KitchenCancelled(new KitchenCancel
            {
                OrderId = 7, Place = "Masa 4", By = "Ayşe", Reason = "Müşteri vazgeçti",
                Items = new List<ReceiptItem> { new ReceiptItem { Name = "Adana Kebap", Quantity = 2 } }
            }, Now);
            Assert.IsTrue(lines.Any(l => l.t == "flag" && l.a == "İPTAL"));
            Assert.IsTrue(lines.Any(l => l.t == "kitem" && l.a == "2" && l.b == "Adana Kebap"));
            Assert.IsTrue(lines.Any(l => l.t == "box" && l.a == "Sebep: Müşteri vazgeçti"));
            Assert.IsFalse(lines.Any(l => (l.a + l.b).Contains("₺")));

            var whole = ReceiptLayout.KitchenCancelled(new KitchenCancel { OrderId = 7, Place = "Telefon", WholeOrder = true, Items = new List<ReceiptItem>() }, Now);
            Assert.IsTrue(whole.Any(l => l.t == "flag" && l.a == "SİPARİŞ İPTAL"));
        }

        [TestMethod]
        public void BaskaGiriseTakilanYaziciAyniSayilir()
        {
            Assert.IsTrue(PrinterNames.SamePrinter("POS-80", "POS-80 (Kopya 1)"));
            Assert.IsTrue(PrinterNames.SamePrinter("POS-80 (1)", "pos-80 (Copy 2)"));
            Assert.IsFalse(PrinterNames.SamePrinter("POS-80", "POS-58"));
            Assert.IsFalse(PrinterNames.SamePrinter("", " (1)"));
        }

        [TestMethod]
        public void ProgramDosyaAdindanAdresVeKoduOkur()
        {
            string server, code;
            Assert.IsTrue(PairingName.TryRead("LezzetYazici_ABCD2345_s_lokanta.com.exe", out server, out code));
            Assert.AreEqual("https://lokanta.com", server);
            Assert.AreEqual("ABCD2345", code);
            Assert.IsTrue(PairingName.TryRead("LezzetYazici_ABCD2345_h_localhost+50777 (1).exe", out server, out code));
            Assert.AreEqual("http://localhost:50777", server);
            Assert.IsFalse(PairingName.TryRead("LezzetYazici.exe", out server, out code));
            Assert.IsFalse(PairingName.TryRead("LezzetYazici_ABCD2345_h_lokanta.com.exe", out server, out code), "şifresiz http yalnız yerelde");
            Assert.AreEqual("https://lokanta.com", PairingName.CleanServer(" lokanta.com/Auth/Login "));
        }
    }
}
