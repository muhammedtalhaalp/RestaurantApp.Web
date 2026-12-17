using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    [TestClass]
    public class CompanyAttentionTests
    {
        private static readonly DateTime Now = new DateTime(2026, 12, 17, 14, 0, 0);

        private static string Keys(DateTime? created = null, DateTime? endsAt = null, DateTime? lastOrder = null, int errors = 0, int tickets = 0, int notes = 0)
        {
            return string.Join(",", CompanyAttention.For(Now, created ?? Now.AddYears(-1), endsAt, lastOrder ?? Now, errors, tickets, notes).Select(r => r.Key));
        }

        [TestMethod]
        public void Sorunsuz_isletme_listeye_girmez()
        {
            Assert.AreEqual("", Keys());
            Assert.AreEqual("", Keys(endsAt: Now.AddDays(8)));
            Assert.AreEqual("", Keys(lastOrder: Now.AddDays(-2)));
        }

        [TestMethod]
        public void Sebepler_onem_sirasiyla_gelir()
        {
            Assert.AreEqual("destek,not,sure,hata,sessiz", Keys(endsAt: Now.AddDays(3), lastOrder: Now.AddDays(-5), errors: 2, tickets: 1, notes: 1));
        }

        [TestMethod]
        public void Sure_gun_olarak_sayilir()
        {
            Func<DateTime, string> text = end => CompanyAttention.For(Now, null, end, Now, 0, 0, 0).Single().Text;
            Assert.AreEqual("Süresi bugün bitiyor", text(Now.Date.AddDays(1).AddSeconds(-1)));
            Assert.AreEqual("Süresi 1 gün sonra bitiyor", text(Now.Date.AddDays(2).AddSeconds(-1)));
            Assert.AreEqual("Kullanımı kapandı", text(Now.AddDays(-2)));
        }

        [TestMethod]
        public void Coktan_birakmis_isletme_listeyi_doldurmaz()
        {
            Assert.AreEqual("", Keys(endsAt: Now.AddDays(-20), lastOrder: Now.AddDays(-25)));
            Assert.AreEqual("", Keys(lastOrder: Now.AddDays(-60)));
        }

        [TestMethod]
        public void Yeni_kayit_ve_hic_siparis_girmeyen()
        {
            Func<int, string> keys = days => string.Join(",", CompanyAttention.For(Now, Now.AddDays(-days), Now.AddDays(10), null, 0, 0, 0).Select(r => r.Key));
            Assert.AreEqual("yeni", keys(1));
            Assert.AreEqual("sessiz,yeni", keys(4));
            Assert.AreEqual("sessiz", keys(8));
        }
    }

    // İşletme silinince geride veri kalmamalı: CompanyId taşıyan her tablo CompanyEraser'da olmalı
    [TestClass]
    public class CompanyEraserTests
    {
        private static string Read(string relative, [CallerFilePath] string file = null)
        {
            return File.ReadAllText(Path.Combine(Path.GetDirectoryName(file), "..", "..", relative));
        }

        [TestMethod]
        public void Isletme_tasiyan_her_tablo_silinir()
        {
            string schema = Read("Database/000_Baseline_Schema.sql"), eraser = Read("RestaurantApp.Web/Helpers/CompanyEraser.cs");
            // CompanyPayments bilerek kalır: LezzetPOS'un kendi gelir kaydı
            var keep = new HashSet<string> { "CompanyPayments" };
            var tables = Regex.Matches(schema, @"CREATE TABLE \[dbo\]\.\[(\w+)\]\(([\s\S]*?)(?=CREATE TABLE|\z)").Cast<Match>()
                .Where(m => Regex.IsMatch(m.Groups[2].Value.Split(new[] { "CONSTRAINT" }, StringSplitOptions.None)[0], @"\[CompanyId\]"))
                .Select(m => m.Groups[1].Value).ToList();
            Assert.IsTrue(tables.Count > 20, "Şema okunamadı: " + tables.Count);
            var missing = tables.Where(t => !keep.Contains(t) && !Regex.IsMatch(eraser, @"DELETE FROM dbo\." + t + @" WHERE CompanyId = @p0"));
            Assert.AreEqual("", string.Join(", ", missing), "CompanyEraser'a eklenmemiş tablo");
        }
    }
}
