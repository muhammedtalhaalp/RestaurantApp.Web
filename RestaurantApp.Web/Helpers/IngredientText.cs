using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace RestaurantApp.Web.Helpers
{
    // QR menüdeki "İçindekiler": AppProducts.Ingredients'te virgülle ayrılmış malzeme adları, miktarsız.
    // null = onaylanmadı. Suggest mutfak reçetesinden öneri çıkarır; yönetici onaylamadan müşteriye gösterilmez.
    public static class IngredientText
    {
        public const int MaxLength = 1000;

        // Menüde bir malzeme; notes doluysa (alerjen, alkol, domuz) ad vurgulanır
        public class Item { public string name { get; set; } public List<string> notes { get; set; } }

        private static readonly CultureInfo Tr = new CultureInfo("tr-TR");

        private static readonly Regex Parens = new Regex(@"\([^)]*\)", RegexOptions.Compiled);
        private static readonly Regex Bullet = new Regex(@"^\s*(?:[-–•*·]+|\d+[.)])\s+", RegexOptions.Compiled);
        private static readonly Regex Optional = new Regex(@"isteğe (bağlı|göre)|göz kararı|yeteri kadar|aldığı kadar", RegexOptions.Compiled);
        private static readonly Regex Amount = new Regex(
            @"^(?:\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?|(?:yarım|çeyrek|bir|iki|üç|dört|beş|altı|birkaç|biraz|az)(?=\s))\s*(?:buçuk\s+)?", RegexOptions.Compiled);
        private static readonly Regex Unit = new Regex(
            @"^(?:(?:yemek|tatlı|çay|kahve) kaşığı|(?:su|çay) bardağı|kahve fincanı|kilogram|kilo|kg|gram|gr|g|mililitre|ml|cl|litre|lt|l|adet|tane|paket|diş|dilim|demet|kutu|şişe|yaprak|avuç|tutam|çimdik|miktar)(?=[\s.]|$)\.?\s*", RegexOptions.Compiled);
        // "ince doğranmış" gibi hazırlık notları malzeme değildir
        private static readonly Regex Preparation = new Regex(@"m[ıiuü]ş$", RegexOptions.Compiled);

        private static readonly Regex Alcohol = new Regex(@"\b(alkol(?!suz)|sara[pb](?! sirke)|likor|kanyak|konyak|votka|viski|tekila|vermut|sampanya)|\b(bira|birasi|raki|rakisi|rom|romu|cin)\b", RegexOptions.Compiled);
        private static readonly Regex Pork = new Regex(@"\b(domuz|jambon|bacon|prosciutto)", RegexOptions.Compiled);
        private static readonly Regex NotPork = new Regex(@"\b(dana|hindi|tavuk|sigir)\b", RegexOptions.Compiled);

        // Reçete metninden (satır başına bir malzeme) miktarsız malzeme listesi
        public static string Suggest(string recipe)
        {
            var names = new List<string>();
            foreach (string raw in (recipe ?? "").Split('\n'))
            {
                string line = raw.Trim();
                if (line.Length == 0 || line.EndsWith(":")) continue;   // "Hamur için:" başlığı

                line = Optional.Replace(Parens.Replace(Bullet.Replace(line.ToLower(Tr), ""), " "), " ").Trim();
                string rest = Amount.Replace(line, "");
                if (rest.Length != line.Length) rest = Unit.Replace(rest, "");

                foreach (string part in rest.Split(','))
                {
                    string name = Regex.Replace(part, @"\s+", " ").Trim(' ', '.', ';', ':');
                    if (name.Length > 0 && !Preparation.IsMatch(name) && !names.Contains(name)) names.Add(name);
                }
            }
            return Capitalize(string.Join(", ", names));
        }

        // Formdan gelen metni tek satırlık listeye çevirir
        public static string Normalize(string text)
        {
            return string.Join(", ", Split(text));
        }

        // Menüde gösterilecek liste. Alerjenlerden yalnız yöneticinin onayladıkları yazılır.
        public static List<Item> ForMenu(string stored, string confirmedAllergens)
        {
            var confirmed = Allergens.Parse(confirmedAllergens);
            return Split(stored).Select(name =>
            {
                string plain = Allergens.Fold(name);
                var notes = Allergens.All.Where(a => confirmed.Contains(a.key) && Allergens.Suggest(name, null).Contains(a.key))
                    .Select(a => a.label).ToList();
                if (Alcohol.IsMatch(plain)) notes.Add("Alkol");
                if (Pork.IsMatch(plain) && !NotPork.IsMatch(plain)) notes.Add("Domuz ürünü");
                return new Item { name = name, notes = notes };
            }).ToList();
        }

        // Virgül ve satır sonundan ayırır; parantez içindeki virgüller ("kruton (un, maya)") bölünmez
        private static List<string> Split(string text)
        {
            return Regex.Split(text ?? "", @"[\r\n]+|,(?![^()]*\))")
                .Select(x => Regex.Replace(x, @"\s+", " ").Trim()).Where(x => x.Length > 0).ToList();
        }

        private static string Capitalize(string text)
        {
            return text.Length == 0 ? text : char.ToUpper(text[0], Tr) + text.Substring(1);
        }
    }
}
