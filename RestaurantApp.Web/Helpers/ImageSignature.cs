using System.IO;

namespace RestaurantApp.Web.Helpers
{
    // Yüklenen dosyanın gerçekten resim olup olmadığını ilk baytlarına (imzasına) bakarak söyler.
    // Dosya adı ve Content-Type istemciden gelir, güvenilmez; kaydedilecek uzantı buradan alınır.
    public static class ImageSignature
    {
        // Akışın başındaki imzaya göre ".jpg" / ".png" / ".gif" / ".webp"; resim değilse null. Akış başa sarılır.
        public static string Extension(Stream stream)
        {
            var h = new byte[12];
            int read = 0, n;
            while (read < h.Length && (n = stream.Read(h, read, h.Length - read)) > 0) read += n;
            if (stream.CanSeek) stream.Position = 0;
            if (read < 4) return null;

            if (h[0] == 0xFF && h[1] == 0xD8 && h[2] == 0xFF) return ".jpg";
            if (h[0] == 0x89 && h[1] == 0x50 && h[2] == 0x4E && h[3] == 0x47) return ".png";
            if (h[0] == 'G' && h[1] == 'I' && h[2] == 'F' && h[3] == '8') return ".gif";
            if (read >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F'
                && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P') return ".webp";
            return null;
        }
    }
}
