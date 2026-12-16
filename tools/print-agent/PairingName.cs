using System;
using System.Text.RegularExpressions;

namespace LezzetYazici
{
    // İndirilen dosyanın adı sunucu adresini ve tek kullanımlık kodu taşır: LezzetYazici_ABCD2345_s_site.com+8443.exe
    // (s = https, h = http; kapı numarası + ile). Adı ReceiptController.DownloadAgent verir.
    // Tarayıcı, aynı adda dosya varsa sona " (1)" ekler; o da okunur.
    public static class PairingName
    {
        private static readonly Regex Pattern = new Regex(@"^LezzetYazici_([A-Z2-9]{8})_([sh])_([a-z0-9.\-]+?)(?:\+(\d{1,5}))?(?:\s*\(\d+\))?(?:\.exe)?$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        public static bool TryRead(string fileName, out string server, out string code)
        {
            var m = Pattern.Match(fileName ?? "");
            server = code = null;
            if (!m.Success) return false;
            code = m.Groups[1].Value.ToUpperInvariant();
            server = CleanServer((m.Groups[2].Value.ToLowerInvariant() == "s" ? "https://" : "http://") + m.Groups[3].Value + (m.Groups[4].Success ? ":" + m.Groups[4].Value : ""));
            return server != null;
        }

        // Elle yazılan adres: "site.com" → https://site.com. Şifresiz http yalnız bu bilgisayardaki deneme sunucusunda kabul edilir.
        public static string CleanServer(string typed)
        {
            string text = (typed ?? "").Trim();
            if (text.Length == 0) return null;
            if (text.IndexOf("://", StringComparison.Ordinal) < 0) text = "https://" + text;
            Uri uri;
            if (!Uri.TryCreate(text, UriKind.Absolute, out uri)) return null;
            if (uri.Scheme != "https" && !(uri.Scheme == "http" && uri.IsLoopback)) return null;
            return uri.GetLeftPart(UriPartial.Authority);
        }
    }
}
