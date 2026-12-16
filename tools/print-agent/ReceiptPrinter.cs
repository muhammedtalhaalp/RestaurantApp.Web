using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Printing;
using System.Drawing.Text;
using System.IO;

namespace LezzetYazici
{
    public class ReceiptLine
    {
        public string t { get; set; }
        public string a { get; set; }
        public string b { get; set; }
    }

    // Fiş satırlarını Windows yazıcı sürücüsüyle basar. Satır türleri web'deki lz-receipt.js ile aynıdır
    // (liste: RestaurantApp.Web/Helpers/ReceiptLayout.cs). Bütün ölçüler milimetredir.
    public sealed class ReceiptPrinter : IDisposable
    {
        private const float Bottom = 4;   // kesiciden önce bırakılan boşluk

        private readonly IList<ReceiptLine> lines;
        private readonly int paper;
        private readonly bool small;
        private readonly Dictionary<string, Font> fonts = new Dictionary<string, Font>();
        private readonly StringFormat left = Format(StringAlignment.Near), center = Format(StringAlignment.Center), right = Format(StringAlignment.Far);
        private readonly Pen dashed = new Pen(Color.Black, 0.25f) { DashStyle = DashStyle.Dash };
        private readonly Pen solid = new Pen(Color.Black, 0.5f);
        private int next;

        private ReceiptPrinter(IList<ReceiptLine> lines, int paper)
        {
            this.lines = lines;
            this.paper = paper;
            small = paper == 58;
        }

        public static void Print(string printerName, int paper, IList<ReceiptLine> lines, int jobId)
        {
            using (var receipt = new ReceiptPrinter(lines, paper))
            using (var doc = new PrintDocument())
            {
                doc.DocumentName = "LezzetPOS fiş " + jobId;
                doc.PrintController = new StandardPrintController();   // ilerleme penceresi açılmaz
                doc.PrinterSettings.PrinterName = printerName;
                if (!doc.PrinterSettings.IsValid) throw new InvalidOperationException("Yazıcı Windows'ta bulunamadı.");
                if (Printers.PdfFolder != null && printerName == Printers.PdfPrinter)
                {
                    doc.PrinterSettings.PrintToFile = true;
                    doc.PrinterSettings.PrintFileName = Path.Combine(Printers.PdfFolder, "fis-" + jobId + ".pdf");
                }

                // Kâğıt, fişin boyu kadar ilerlesin diye sayfa yüksekliği içerikten ölçülür.
                // Sürücü özel boyu kabul etmezse kendi sayfası kullanılır ve fiş gerekirse ikinci sayfada sürer.
                float height;
                using (var g = doc.PrinterSettings.CreateMeasurementGraphics()) height = receipt.Measure(g);
                doc.DefaultPageSettings.Landscape = false;
                doc.DefaultPageSettings.Margins = new Margins(0, 0, 0, 0);
                doc.DefaultPageSettings.PaperSize = new PaperSize("LezzetPOS Fiş", Hundredths(paper), Hundredths(Math.Max(40, height)));
                doc.PrintPage += receipt.PrintPage;
                doc.Print();
            }
        }

        private static int Hundredths(float mm) { return (int)Math.Ceiling(mm / 0.254f); }

        private static StringFormat Format(StringAlignment alignment)
        {
            return new StringFormat(StringFormat.GenericTypographic) { Alignment = alignment, Trimming = StringTrimming.None, FormatFlags = 0 };
        }

        // Termal kafa kâğıttan dardır: 80 mm'de 72, 58 mm'de 48 mm basar
        private float Width { get { return small ? 48 : 72; } }

        private static void Prepare(Graphics g)
        {
            g.PageUnit = GraphicsUnit.Millimeter;
            g.TextRenderingHint = TextRenderingHint.SingleBitPerPixelGridFit;   // yazıcı yalnız siyah basar, gri kenar bozuk çıkar
        }

        private float Measure(Graphics g)
        {
            Prepare(g);
            float y = 2;
            foreach (var line in lines) y += Draw(g, line, 0, y, Width, false);
            return y + Bottom;
        }

        private void PrintPage(object sender, PrintPageEventArgs e)
        {
            Prepare(e.Graphics);
            // Çizim, sürücünün basılabilir alanının sol üstünden başlar. Alan kâğıdın tamamıysa fiş ortalanır.
            float printable = e.PageSettings.PrintableArea.Width * 0.254f;
            if (printable <= 0) printable = Width;
            float width = Math.Min(Width, printable);
            float x = printable <= Width + 1 ? 0 : (Math.Min(printable, paper) - width) / 2;
            float bottom = e.PageSettings.PrintableArea.Height * 0.254f;
            if (bottom <= 0) bottom = e.PageBounds.Height * 0.254f;

            float y = 2;
            bool any = false;
            while (next < lines.Count)
            {
                float h = Draw(e.Graphics, lines[next], x, y, width, false);
                if (any && y + h > bottom) break;
                Draw(e.Graphics, lines[next], x, y, width, true);
                y += h;
                any = true;
                next++;
            }
            e.HasMorePages = next < lines.Count;
        }

        // Punto: web'deki CSS piksel boyu (80 mm, 58 mm)
        private Font FontOf(float px80, float px58, bool bold)
        {
            float mm = (small ? px58 : px80) * 25.4f / 96;
            string key = mm + (bold ? "b" : "");
            Font font;
            if (!fonts.TryGetValue(key, out font)) fonts[key] = font = new Font("Arial", mm, bold ? FontStyle.Bold : FontStyle.Regular, GraphicsUnit.Millimeter);
            return font;
        }

        private static float Height(Graphics g, string text, Font font, float width, StringFormat format)
        {
            return g.MeasureString(string.IsNullOrEmpty(text) ? " " : text, font, new SizeF(Math.Max(1, width), 10000), format).Height;
        }

        private static float Text(Graphics g, string text, Font font, float x, float y, float width, StringFormat format, bool draw, Brush brush = null)
        {
            float h = Height(g, text, font, width, format);
            if (draw) g.DrawString(text ?? "", font, brush ?? Brushes.Black, new RectangleF(x, y, width, h + 1), format);
            return h;
        }

        // Satırın yüksekliğini döndürür; draw false ise yalnız ölçer
        private float Draw(Graphics g, ReceiptLine l, float x, float y, float width, bool draw)
        {
            Font normal = FontOf(12.5f, 11, false), bold = FontOf(12.5f, 11, true);
            float h;
            switch (l.t)
            {
                case "title": return Text(g, l.a, FontOf(20, 16, true), x, y, width, center, draw);
                case "center": return Text(g, l.a, normal, x, y, width, center, draw);
                case "kind": return 2 + Text(g, l.a, bold, x, y + 2, width, center, draw);
                case "small": return Text(g, l.a, FontOf(11, 10, false), x, y, width, center, draw);
                case "place": return Text(g, l.a, FontOf(28, 22, true), x, y, width, center, draw);
                case "hr":
                    if (draw) g.DrawLine(dashed, x, y + 2, x + width, y + 2);
                    return 4;
                case "row": return Pair(g, l, normal, normal, x, y, width, 0, draw);
                case "head": return Pair(g, l, bold, normal, x, y, width, 0, draw);
                case "item": return Pair(g, l, normal, normal, x, y, width, 0.8f, draw);
                case "total": return Pair(g, l, FontOf(18, 15, true), FontOf(18, 15, true), x, y, width, 0.8f, draw);
                case "strong": return Text(g, l.a, bold, x, y, width, left, draw);
                case "box":
                case "boxc":
                    var align = l.t == "box" ? left : center;
                    h = Height(g, l.a, bold, width - 5, align) + 3;
                    if (draw)
                    {
                        g.DrawRectangle(solid, x + 0.25f, y + 2, width - 0.5f, h);
                        Text(g, l.a, bold, x + 2.5f, y + 3.5f, width - 5, align, true);
                    }
                    return h + 4;
                case "flag":
                    var flag = FontOf(16, 13, true);
                    h = Height(g, l.a, flag, width, center) + 2.4f;
                    if (draw)
                    {
                        g.FillRectangle(Brushes.Black, x, y + 1.5f, width, h);
                        Text(g, l.a, flag, x, y + 2.7f, width, center, true, Brushes.White);
                    }
                    return h + 3;
                case "kitem":
                    var big = FontOf(20, 16, true);
                    float quantity = Math.Max(small ? 9 : 12, g.MeasureString(l.a ?? "", big, 1000, left).Width + 3);
                    if (draw) Text(g, l.a, big, x, y + 1.5f, quantity, left, true);
                    h = Text(g, l.b, big, x + quantity, y + 1.5f, width - quantity, left, draw) + 3;
                    if (draw) g.DrawLine(dashed, x, y + h, x + width, y + h);
                    return h;
                default: return Text(g, l.b == null ? l.a : l.a + "  " + l.b, normal, x, y, width, left, draw);
            }
        }

        // Sağdaki değer tek satırda kalır, soldaki uzun metin alt satıra geçer
        private float Pair(Graphics g, ReceiptLine l, Font leftFont, Font rightFont, float x, float y, float width, float gap, bool draw)
        {
            float valueWidth = Math.Min(width * 0.7f, g.MeasureString(l.b ?? "", rightFont, 1000, left).Width + 1);
            float h = Text(g, l.a, leftFont, x, y + gap, width - valueWidth - 2, left, draw);
            h = Math.Max(h, Text(g, l.b, rightFont, x + width - valueWidth, y + gap, valueWidth, right, draw));
            return h + gap * 2;
        }

        public void Dispose()
        {
            foreach (var font in fonts.Values) font.Dispose();
            left.Dispose();
            center.Dispose();
            right.Dispose();
            dashed.Dispose();
            solid.Dispose();
        }
    }
}
