using System;
using System.Text.RegularExpressions;

namespace RestaurantApp.Web.Helpers
{
    public static class PrinterNames
    {
        // Yazıcı başka bir USB girişine takılınca Windows onu "POS-80 (Kopya 1)" gibi yeni bir adla ekler.
        // Sondaki ek atılınca aynı yazıcı olduğu anlaşılır ve ayarı yeni ada taşınır.
        private static readonly Regex CopySuffix = new Regex(@"\s*\(\s*(kopya|copy)?\s*\d+\s*\)\s*$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        public static string BaseName(string systemName)
        {
            string name = (systemName ?? "").Trim();
            while (CopySuffix.IsMatch(name)) name = CopySuffix.Replace(name, "");
            return name;
        }

        public static bool SamePrinter(string a, string b)
        {
            return BaseName(a).Length > 0 && string.Equals(BaseName(a), BaseName(b), StringComparison.OrdinalIgnoreCase);
        }
    }
}
