using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace RestaurantApp.Web.Helpers
{
    // Bildirilmesi zorunlu 14 alerjen. Ürünün alerjenleri AppProducts.Allergens'te virgülle ayrılmış anahtarlar olarak durur:
    // null = henüz kontrol edilmedi, "" = kontrol edildi ve alerjen yok.
    // Suggest yalnızca öneridir; yönetici onaylamadan müşteriye hiçbir bilgi gösterilmez.
    public static class Allergens
    {
        public class Item { public string key { get; set; } public string label { get; set; } }

        public static readonly List<Item> All = new List<Item>
        {
            new Item { key = "gluten", label = "Gluten" },
            new Item { key = "sut", label = "Süt" },
            new Item { key = "yumurta", label = "Yumurta" },
            new Item { key = "sertkabuklu", label = "Sert kabuklu yemiş" },
            new Item { key = "yerfistigi", label = "Yer fıstığı" },
            new Item { key = "susam", label = "Susam" },
            new Item { key = "soya", label = "Soya" },
            new Item { key = "hardal", label = "Hardal" },
            new Item { key = "kereviz", label = "Kereviz" },
            new Item { key = "balik", label = "Balık" },
            new Item { key = "kabuklu", label = "Kabuklu deniz ürünü" },
            new Item { key = "yumusakca", label = "Yumuşakça" },
            new Item { key = "sulfit", label = "Sülfit" },
            new Item { key = "acibakla", label = "Acı bakla" }
        };

        // Önce çıkarılan ifadeler: alerjen gibi görünüp olmayanlar
        private static readonly Regex Ignored = new Regex(
            @"hindistan cevizi\w*|\b(pirinc|misir|nohut|patates) (unu|nisasta)\w*|\b(cam|dolmalik) fistig\w*|\bkarabugday\w*", RegexOptions.Compiled);

        private static readonly Dictionary<string, Regex> Patterns = new Dictionary<string, string>
        {
            { "gluten", @"\b(un|unu|unlu)\b|\b(bugday|ekme[kg]|bulgur|irmi[kg]|makarna|yufka|galeta|bazlama|lavas|pide|tortilla|hamur|kadayif|sehriye|eriste|kuskus|yulaf|cavdar|simit|manti|bisk|borek|milfoy|soya sos)|\barpa\b|\bmalt" },
            { "sut", @"\bsut|\b(tereyag|yogur[td]|peynir|kasar|krema|kaymak|kaymag|ayran|labne|mozz?arella|parmesan|cokele[kg]|kefir|dondurma|cikolata|suzme)|\blor\b" },
            { "yumurta", @"\b(yumurta|mayonez)" },
            { "sertkabuklu", @"\b(ceviz|findik|findig|badem|kaju|antep fistig|fisti[kg])" },
            { "yerfistigi", @"\byer ?fisti[kg]" },
            { "susam", @"\b(susam|tahin|humus|simit)" },
            { "soya", @"\bsoya\b" },
            { "hardal", @"\b(hardal|mayonez)" },
            { "kereviz", @"\bkereviz" },
            { "balik", @"\b(balik|balig|hamsi|somon|levrek|cipura|uskumru|palamut|ancuez)" },
            { "kabuklu", @"\b(karides|yengec|istakoz|kerevit)" },
            { "yumusakca", @"\b(midye|kalamar|ahtapot|salyangoz|supya)" },
            { "sulfit", @"\b(sarap|kuru kayisi|kuru uzum)" },
            { "acibakla", @"\b(aci bakla|lupin)" }
        }.ToDictionary(x => x.Key, x => new Regex(x.Value, RegexOptions.Compiled));

        private static readonly Regex Peanut = new Regex(@"\byer ?fisti[kg]\w*", RegexOptions.Compiled);

        // Malzeme metninden (yoksa ürün adından) alerjen önerisi
        public static List<string> Suggest(string productName, string ingredients)
        {
            string text = Ignored.Replace(Fold(string.IsNullOrWhiteSpace(ingredients) ? productName : ingredients), " ");
            string withoutPeanut = Peanut.Replace(text, " ");
            return All.Where(a => Patterns[a.key].IsMatch(a.key == "sertkabuklu" ? withoutPeanut : text)).Select(a => a.key).ToList();
        }

        // Saklanan ya da formdan gelen metindeki geçerli anahtarlar, sabit sırada
        public static List<string> Parse(string stored)
        {
            var given = new HashSet<string>((stored ?? "").Split(',').Select(x => x.Trim()));
            return All.Where(a => given.Contains(a.key)).Select(a => a.key).ToList();
        }

        public static List<string> Labels(string stored)
        {
            var keys = Parse(stored);
            return All.Where(a => keys.Contains(a.key)).Select(a => a.label).ToList();
        }

        private static string Fold(string text)
        {
            var sb = new StringBuilder();
            foreach (char c in (text ?? "").ToLower(new CultureInfo("tr-TR")).Replace('ı', 'i').Normalize(NormalizationForm.FormD))
                if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) sb.Append(c);
            return sb.ToString();
        }
    }
}
