using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using Microsoft.Win32;

namespace LezzetYazici
{
    // Kurulum yönetici izni istemez: program kullanıcının kendi klasörüne kopyalanır ve oturum açılınca arka planda başlar.
    public static class Installer
    {
        private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        private const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\LezzetYazici";
        private const string ValueName = "LezzetYazici";

        public static readonly string InstalledPath = Path.Combine(Settings.Folder, "LezzetYazici.exe");

        private static string ShortcutPath { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "LezzetPOS Yazıcı.lnk"); } }

        public static bool IsInstalledCopy(string exePath)
        {
            return string.Equals(Path.GetFullPath(exePath), Path.GetFullPath(InstalledPath), StringComparison.OrdinalIgnoreCase);
        }

        public static void Install(string exePath)
        {
            Directory.CreateDirectory(Settings.Folder);
            byte[] content = File.ReadAllBytes(exePath);   // bayt olarak kopyalanır: "internetten indirildi" işareti taşınmaz
            for (int i = 0; ; i++)
            {
                try { File.WriteAllBytes(InstalledPath, content); break; }
                catch (IOException) { if (i == 20) throw; Thread.Sleep(500); }   // eski sürüm kapanıyor
            }

            using (var key = Registry.CurrentUser.CreateSubKey(RunKey)) key.SetValue(ValueName, "\"" + InstalledPath + "\" --arkaplan");
            using (var key = Registry.CurrentUser.CreateSubKey(UninstallKey))
            {
                key.SetValue("DisplayName", "LezzetPOS Yazıcı");
                key.SetValue("DisplayVersion", Worker.Version);
                key.SetValue("Publisher", "LezzetPOS");
                key.SetValue("DisplayIcon", InstalledPath);
                key.SetValue("UninstallString", "\"" + InstalledPath + "\" --kaldir");
                key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            }
            try
            {
                dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                dynamic link = shell.CreateShortcut(ShortcutPath);
                link.TargetPath = InstalledPath;
                link.Save();
            }
            catch (Exception ex) { Settings.Log("Başlat menüsü kısayolu oluşturulamadı: " + ex.Message); }
        }

        // Çalışan program kendi dosyasını silemez; klasörü, program kapandıktan sonra cmd siler
        public static void Uninstall()
        {
            using (var key = Registry.CurrentUser.OpenSubKey(RunKey, true)) key?.DeleteValue(ValueName, false);
            Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);
            File.Delete(ShortcutPath);
            Process.Start(new ProcessStartInfo("cmd.exe", "/c ping -n 4 127.0.0.1 >nul & rmdir /s /q \"" + Settings.Folder + "\"") { CreateNoWindow = true, UseShellExecute = false });
        }
    }
}
