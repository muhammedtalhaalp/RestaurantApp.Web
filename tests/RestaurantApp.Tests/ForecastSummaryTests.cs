using System.Collections.Generic;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    [TestClass]
    public class ForecastSummaryTests
    {
        private static readonly string[] Methods = { "gecen_hafta", "hareketli_ort", "gbdt" };

        [TestMethod]
        public void Gosterilen_sayi_onerilen_yontemden_yoksa_ilk_tahminden_gelir()
        {
            var values = new Dictionary<string, decimal?> { { "gecen_hafta", 3m }, { "hareketli_ort", 4.5m }, { "gbdt", null } };
            Assert.AreEqual(5, ForecastSummary.Quantity("hareketli_ort", values, Methods));   // yarım yukarı yuvarlanır
            Assert.AreEqual(3, ForecastSummary.Quantity("gbdt", values, Methods));
            Assert.AreEqual(3, ForecastSummary.Quantity(null, values, Methods));
            Assert.IsNull(ForecastSummary.Quantity("gbdt", new Dictionary<string, decimal?>(), Methods));
        }

        [TestMethod]
        public void Icecek_porsiyona_girmez_ciroya_girer()
        {
            var sums = ForecastSummary.Total(new[]
            {
                new ForecastSummary.Line { Quantity = 4, LastWeek = 6, Price = 100m },
                new ForecastSummary.Line { Quantity = 3, LastWeek = 2, Price = 45.5m, ByPiece = true },
                new ForecastSummary.Line { Quantity = null, LastWeek = 9, Price = 500m }   // tahmini yok: hiçbir toplama girmez
            });
            Assert.AreEqual(4, sums.portions);
            Assert.AreEqual(3, sums.pieces);
            Assert.AreEqual(536.5m, sums.revenue);
            Assert.AreEqual(6, sums.lastWeekPortions);
            Assert.AreEqual(2, sums.lastWeekPieces);
        }

        private static string Report(string error)
        {
            return @"{""split"":{""testStart"":""2026-11-23"",""testEnd"":""2026-12-19""},""test"":{""mae"":{""hareketli_ort"":1.2,""gbdt"":null},
                ""dailyTotal"":{""meanActual"":60,""mae"":{""hareketli_ort"":" + error + @"}},
                ""dailyTotalPieces"":{""meanActual"":20,""mae"":{""hareketli_ort"":5}}}}";
        }

        [DataTestMethod]
        [DataRow("6", "Yüksek")]
        [DataRow("12", "Orta")]
        [DataRow("12.1", "Düşük")]
        public void Guvenilirlik_gunluk_sapmanin_oranina_gore(string error, string label)
        {
            var trust = ForecastSummary.Measure(Report(error), "hareketli_ort");
            Assert.AreEqual(label, trust.label);
            Assert.AreEqual(27, trust.testDays);
            Assert.AreEqual(60, trust.dayAverage);
            Assert.AreEqual(5, trust.pieceError);
        }

        [TestMethod]
        public void Olculemeyen_tahminin_guvenilirligi_yoktur()
        {
            Assert.IsNull(ForecastSummary.Measure(Report("6"), "gbdt"));
            Assert.IsNull(ForecastSummary.Measure(Report("6"), null));
            Assert.IsNull(ForecastSummary.Measure(@"{""split"":null,""test"":null}", "gbdt"));
            Assert.IsNull(ForecastSummary.Measure("bozuk", "gbdt"));
            Assert.IsNull(ForecastSummary.Measure(null, "gbdt"));
        }

        [TestMethod]
        public void Gunluk_toplami_olmayan_eski_rapor_urun_sapmasindan_olculur()
        {
            var trust = ForecastSummary.Measure(@"{""test"":{""mae"":{""gbdt"":1.5},""perProduct"":[{""points"":10,""actualTotal"":50}]}}", "gbdt");
            Assert.AreEqual(0.1, trust.ratio, 0.0001);
            Assert.IsNull(trust.dayError);
        }
    }
}
