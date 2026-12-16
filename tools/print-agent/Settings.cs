using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

namespace LezzetYazici
{
    // Programın kaydı: %LOCALAPPDATA%\LezzetYazici\ayar.json. Anahtar, Windows hesabıyla şifreli durur (DPAPI).
    public class Settings
    {
        // LEZZET_YAZICI_KLASOR yalnız geliştirme denemesi içindir: program kurulmadan, ayrı bir klasörle çalışır
        public static readonly string TestFolder = Environment.GetEnvironmentVariable("LEZZET_YAZICI_KLASOR");
        public static readonly string Folder = TestFolder ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LezzetYazici");

        private static readonly object Sync = new object();
        private static string FilePath { get { return Path.Combine(Folder, "ayar.json"); } }

        public string Server { get; set; }
        public string ProtectedToken { get; set; }
        public string Company { get; set; }

        // Basılmış ama sunucuya bildirildiği kesinleşmemiş fişler: program yeniden açılırsa ikinci kez basılmaz
        public List<int> Printed { get; set; } = new List<int>();

        [ScriptIgnore]
        public string Token
        {
            get
            {
                if (string.IsNullOrEmpty(ProtectedToken)) return null;
                try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(ProtectedToken), null, DataProtectionScope.CurrentUser)); }
                catch (Exception) { return null; }
            }
            set { ProtectedToken = value == null ? null : Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(value), null, DataProtectionScope.CurrentUser)); }
        }

        public static Settings Load()
        {
            try { return new JavaScriptSerializer().Deserialize<Settings>(File.ReadAllText(FilePath, Encoding.UTF8)) ?? new Settings(); }
            catch (Exception) { return new Settings(); }   // dosya yok ya da bozuk: yeniden eşleştirilir
        }

        // Önce yan dosyaya yazılır; elektrik kesilirse eski kayıt bozulmaz
        public void Save()
        {
            lock (Sync)
            {
                Directory.CreateDirectory(Folder);
                string temp = FilePath + ".yeni";
                File.WriteAllText(temp, new JavaScriptSerializer().Serialize(this), new UTF8Encoding(false));
                if (File.Exists(FilePath)) File.Replace(temp, FilePath, null); else File.Move(temp, FilePath);
            }
        }

        public static void Log(string message)
        {
            try
            {
                lock (Sync)
                {
                    Directory.CreateDirectory(Folder);
                    string path = Path.Combine(Folder, "gunluk.txt");
                    if (File.Exists(path) && new FileInfo(path).Length > 500000)
                    {
                        var all = File.ReadAllLines(path);
                        File.WriteAllLines(path, all.Skip(all.Length - 500));
                    }
                    File.AppendAllText(path, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + message + Environment.NewLine);
                }
            }
            catch (Exception) { /* günlük yazılamasa da fiş basılmalı */ }
        }
    }
}
