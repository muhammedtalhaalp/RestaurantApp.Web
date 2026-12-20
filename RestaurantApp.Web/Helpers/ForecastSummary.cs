using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace RestaurantApp.Web.Helpers
{
    // Satış tahmininin özeti: gösterilecek sayı, toplamlar ve güvenilirlik. Web sayfası ve mobil uygulama aynı
    // cevabı (ForecastController.GetLatest) gösterir; hesap yalnız buradadır.
    public static class ForecastSummary
    {
        // Ürün için gösterilecek tam sayı: önerilen yöntem, yoksa tahmini olan ilk yöntem; hiçbiri yoksa null
        public static int? Quantity(string recommended, IDictionary<string, decimal?> byMethod, IEnumerable<string> methods)
        {
            foreach (string method in new[] { recommended }.Concat(methods))
            {
                decimal? value;
                if (method != null && byMethod.TryGetValue(method, out value) && value.HasValue)
                    return (int)Math.Round(value.Value, MidpointRounding.AwayFromZero);
            }
            return null;
        }

        public class Line
        {
            public int? Quantity { get; set; }
            public int LastWeek { get; set; }
            public decimal Price { get; set; }
            public bool ByPiece { get; set; }
        }

        public class Sums
        {
            public int portions { get; set; }          // yemekler
            public int pieces { get; set; }            // içecek ve paketli ürünler (adet)
            public decimal revenue { get; set; }       // ikisi birlikte, bugünkü menü fiyatıyla
            public int lastWeekPortions { get; set; }  // geçen haftanın aynı günü gerçekleşen
            public int lastWeekPieces { get; set; }
        }

        public static Sums Total(IEnumerable<Line> lines)
        {
            var known = lines.Where(l => l.Quantity.HasValue).ToList();
            return new Sums
            {
                portions = known.Where(l => !l.ByPiece).Sum(l => l.Quantity.Value),
                pieces = known.Where(l => l.ByPiece).Sum(l => l.Quantity.Value),
                revenue = known.Sum(l => l.Quantity.Value * l.Price),
                lastWeekPortions = known.Where(l => !l.ByPiece).Sum(l => l.LastWeek),
                lastWeekPieces = known.Where(l => l.ByPiece).Sum(l => l.LastWeek)
            };
        }

        public class Trust
        {
            public string key { get; set; }        // high / mid / low
            public string label { get; set; }
            public double ratio { get; set; }      // günlük toplam sapma ÷ günlük ortalama satış
            public int testDays { get; set; }
            public double? dayError { get; set; }  // porsiyon
            public double? dayAverage { get; set; }
            public double? pieceError { get; set; }  // içecekler, adet
            public double? pieceAverage { get; set; }
            public double productError { get; set; }
        }

        // Güvenilirlik: test döneminde kullanılan yöntemin günlük toplam porsiyondaki ortalama sapması, günlük ortalamaya
        // oranla (%10'a kadar yüksek, %20'ye kadar orta). Ölçülemediyse null (ör. 21 günden az satış).
        public static Trust Measure(string reportJson, string method)
        {
            if (string.IsNullOrEmpty(reportJson) || string.IsNullOrEmpty(method)) return null;
            JObject report;
            try
            {
                // Tarihler metin kalsın: JObject.Parse onları kendiliğinden DateTime'a çevirir
                report = JsonConvert.DeserializeObject<JObject>(reportJson, new JsonSerializerSettings { DateParseHandling = DateParseHandling.None });
            }
            catch (JsonException) { return null; }

            var test = report?["test"] as JObject;
            double? productError = Number(test?["mae"], method);
            if (!productError.HasValue) return null;

            var trust = new Trust { productError = productError.Value };
            DateTime start, end;
            var split = report["split"] as JObject;
            if (DateTime.TryParse((string)split?["testStart"], out start) && DateTime.TryParse((string)split["testEnd"], out end))
                trust.testDays = (end - start).Days + 1;

            var day = test["dailyTotal"] as JObject;
            double? dayError = Number(day?["mae"], method), dayAverage = Number(day, "meanActual");
            if (dayError.HasValue && dayAverage > 0)
            {
                trust.dayError = dayError;
                trust.dayAverage = dayAverage;
                trust.ratio = dayError.Value / dayAverage.Value;

                var pieces = test["dailyTotalPieces"] as JObject;
                double? pieceError = Number(pieces?["mae"], method), pieceAverage = Number(pieces, "meanActual");
                if (pieceError.HasValue && pieceAverage > 0)
                {
                    trust.pieceError = pieceError;
                    trust.pieceAverage = pieceAverage;
                }
            }
            else
            {
                // Eski raporlarda günlük toplam yoktur: ürün bazındaki sapmadan kabaca
                var products = (test["perProduct"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
                double points = products.Sum(p => Number(p, "points") ?? 0), actual = products.Sum(p => Number(p, "actualTotal") ?? 0);
                trust.ratio = points > 0 && actual > 0 ? productError.Value / (actual / points) / 3 : 1;
            }

            trust.key = trust.ratio <= 0.1 ? "high" : trust.ratio <= 0.2 ? "mid" : "low";
            trust.label = trust.key == "high" ? "Yüksek" : trust.key == "mid" ? "Orta" : "Düşük";
            return trust;
        }

        private static double? Number(JToken parent, string name)
        {
            var value = (parent as JObject)?[name];
            return value != null && (value.Type == JTokenType.Float || value.Type == JTokenType.Integer) ? (double?)value : null;
        }
    }
}
