using System;
using System.Linq;

namespace RestaurantApp.Web.Helpers
{
    // İşlem geçmişindeki metinler (ActivityLog). Web'e bağlı değildir, birim testi vardır.
    public static class ActivityText
    {
        public const int MaxDetail = 600;

        public const string MobileApp = "lezzet-kurye";

        public static string Cut(string value, int max)
        {
            if (string.IsNullOrWhiteSpace(value)) return null;
            value = value.Trim();
            return value.Length > max ? value.Substring(0, max - 1) + "…" : value;
        }

        // "Fiyat: 120,00 ₺ → 135,00 ₺"; değişmediyse null
        public static string Change(string label, string before, string after)
        {
            before = (before ?? "").Trim();
            after = (after ?? "").Trim();
            if (before == after) return null;
            return $"{label}: {Shown(before)} → {Shown(after)}";
        }

        public static string Change(string label, decimal before, decimal after, string unit = " ₺")
        {
            return before == after ? null : $"{label}: {before:N2}{unit} → {after:N2}{unit}";
        }

        public static string Change(string label, bool before, bool after)
        {
            return before == after ? null : $"{label}: {(before ? "açık" : "kapalı")} → {(after ? "açık" : "kapalı")}";
        }

        private static string Shown(string value) => value.Length == 0 ? "(boş)" : Cut(value, 80);

        // Boş olmayan parçalar; hiçbiri yoksa null (kaydedilecek bir değişiklik yok demektir)
        public static string Join(params string[] parts)
        {
            var filled = parts.Where(p => !string.IsNullOrWhiteSpace(p)).ToList();
            return filled.Count == 0 ? null : string.Join(" · ", filled);
        }

        // Kameralar, satış tahmini ve demo aracı gibi kendi kendine giriş yapan programlar
        public static bool IsTool(string clientApp)
        {
            return !string.IsNullOrWhiteSpace(clientApp) && clientApp != MobileApp;
        }

        // "Chrome · Windows", "Mobil uygulama", "Program: satis-tahmini"
        public static string Device(string clientApp, string userAgent)
        {
            if (clientApp == MobileApp) return "Mobil uygulama";
            if (IsTool(clientApp)) return Cut("Program: " + clientApp, 60);
            string ua = userAgent ?? "";
            if (ua.Length == 0) return null;

            // Sıra önemli: Edge ve Opera kendini Chrome, Chrome da Safari diye tanıtır
            string browser = ua.Contains("Edg") ? "Edge"
                : ua.Contains("OPR/") ? "Opera"
                : ua.Contains("SamsungBrowser") ? "Samsung İnternet"
                : ua.Contains("Firefox/") || ua.Contains("FxiOS") ? "Firefox"
                : ua.Contains("Chrome/") || ua.Contains("CriOS") ? "Chrome"
                : ua.Contains("Safari/") ? "Safari"
                : "Tarayıcı";
            string system = ua.Contains("iPhone") ? "iPhone"
                : ua.Contains("iPad") ? "iPad"
                : ua.Contains("Android") ? (ua.Contains("Mobile") ? "Android telefon" : "Android tablet")
                : ua.Contains("Windows") ? "Windows"
                : ua.Contains("Mac OS X") ? "Mac"
                : ua.Contains("Linux") ? "Linux"
                : null;
            return system == null ? browser : browser + " · " + system;
        }

        public static string Ip(string address)
        {
            if (string.IsNullOrWhiteSpace(address)) return null;
            if (address == "::1" || address == "127.0.0.1") return "Sunucu bilgisayarı";
            return Cut(address, 45);
        }
    }
}
