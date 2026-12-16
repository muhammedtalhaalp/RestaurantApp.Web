using System;
using System.Collections.Generic;
using System.Drawing.Printing;
using System.Linq;
using System.Management;

namespace LezzetYazici
{
    public class PrinterInfo
    {
        public string Name { get; set; }
        public int Paper { get; set; }
        public bool IsReceipt { get; set; }
        public string Problem { get; set; }   // null = hazır
    }

    public static class Printers
    {
        // Geliştirme denemesi: doluysa "Microsoft Print to PDF" fiş yazıcısı sayılır ve fişler bu klasöre PDF olarak yazılır
        public static readonly string PdfFolder = Environment.GetEnvironmentVariable("LEZZET_YAZICI_PDF");
        public const string PdfPrinter = "Microsoft Print to PDF";

        private static readonly string[] VirtualDrivers = { "pdf", "xps", "onenote", "fax", "software printer", "remote desktop", "anydesk", "teamviewer" };
        private static readonly string[] VirtualPorts = { "portprompt:", "nul:", "shrfax:", "file:", "microsoft.office" };

        // Sürücüye kâğıt sormak yavaştır; yazıcı başına bir kez yapılır
        private static readonly Dictionary<string, int> PaperWidths = new Dictionary<string, int>();

        // Liste okunamazsa null (Windows yazdırma hizmeti kapalı olabilir)
        public static List<PrinterInfo> Read()
        {
            try
            {
                var result = new List<PrinterInfo>();
                using (var searcher = new ManagementObjectSearcher("SELECT * FROM Win32_Printer"))
                using (var rows = searcher.Get())
                {
                    foreach (ManagementObject row in rows)
                    {
                        using (row)
                        {
                            string name = row["Name"] as string;
                            if (string.IsNullOrEmpty(name)) continue;
                            bool test = PdfFolder != null && name == PdfPrinter;
                            if (!test && IsVirtual(row["DriverName"] as string, row["PortName"] as string)) continue;
                            int width = test ? 80 : PaperWidth(name);
                            result.Add(new PrinterInfo
                            {
                                Name = name,
                                Paper = width > 0 && width <= 62 ? 58 : 80,
                                IsReceipt = width > 0 && width <= 100,
                                Problem = ProblemOf(row["WorkOffline"] as bool? ?? false, Convert.ToUInt32(row["PrinterState"] ?? 0u))
                            });
                        }
                    }
                }
                return result;
            }
            catch (Exception ex)
            {
                Settings.Log("Yazıcı listesi okunamadı: " + ex.Message);
                return null;
            }
        }

        private static bool IsVirtual(string driver, string port)
        {
            driver = (driver ?? "").ToLowerInvariant();
            port = (port ?? "").ToLowerInvariant();
            return VirtualDrivers.Any(driver.Contains) || VirtualPorts.Any(port.StartsWith);
        }

        // Varsayılan kâğıdın genişliği, mm; okunamazsa 0
        private static int PaperWidth(string name)
        {
            int width;
            if (PaperWidths.TryGetValue(name, out width)) return width;
            try { width = (int)Math.Round(new PrinterSettings { PrinterName = name }.DefaultPageSettings.PaperSize.Width * 0.254); }
            catch (Exception) { width = 0; }
            return PaperWidths[name] = width;
        }

        // Windows'un PRINTER_STATUS bayrakları. Ucuz yazıcıların çoğu yalnız "çevrimdışı" bildirir.
        private static string ProblemOf(bool offline, uint state)
        {
            if ((state & 0x10) != 0) return "Kâğıt bitti";
            if ((state & 0x8) != 0) return "Kâğıt sıkıştı";
            if ((state & 0x400000) != 0) return "Yazıcının kapağı açık";
            if ((state & 0x1) != 0) return "Yazıcı Windows'ta duraklatılmış";
            if (offline || (state & 0x80) != 0) return "Yazıcı kapalı ya da kablosu takılı değil";
            if ((state & (0x2 | 0x40 | 0x100000)) != 0) return "Yazıcı hata veriyor";
            return null;
        }
    }
}
