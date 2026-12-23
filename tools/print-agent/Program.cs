using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Threading;
using System.Windows.Forms;

namespace LezzetYazici
{
    internal static class Program
    {
        // Aynı Windows oturumunda tek kopya çalışır; ikinci açılış çalışanın penceresini gösterir.
        // Deneme klasörüyle çalışan kopya (LEZZET_YAZICI_KLASOR) kurulu programla karışmasın diye ayrı adlar kullanır.
        private static readonly string Suffix = Settings.TestFolder != null ? "Deneme" : "";
        private static readonly string MutexName = @"Local\LezzetYazici" + Suffix, ShowName = @"Local\LezzetYaziciGoster" + Suffix, ExitName = @"Local\LezzetYaziciKapat" + Suffix;

        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            AppDomain.CurrentDomain.UnhandledException += (s, e) => Settings.Log("Beklenmeyen hata: " + e.ExceptionObject);

            string exe = Process.GetCurrentProcess().MainModule.FileName;
            bool test = Settings.TestFolder != null;

            if (args.Contains("--kaldir"))
            {
                if (MessageBox.Show("LezzetPOS Yazıcı kaldırılsın mı? Bu bilgisayardan artık fiş basılmaz.", "LezzetPOS Yazıcı", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
                StopRunningCopy();
                Installer.Uninstall();
                return;
            }

            string server, code;
            bool hasCode = PairingName.TryRead(Path.GetFileName(exe), out server, out code);
            if (args.Length == 3 && args[0] == "--bagla")
            {
                server = PairingName.CleanServer(args[1]);
                code = args[2];
                hasCode = server != null;
            }

            if (!test && !Installer.IsInstalledCopy(exe))
            {
                try
                {
                    StopRunningCopy();
                    Installer.Install(exe);
                    Process.Start(new ProcessStartInfo(Installer.InstalledPath, hasCode ? "--bagla " + server + " " + code : "") { UseShellExecute = false });
                }
                catch (Exception ex)
                {
                    Settings.Log("Kurulamadı: " + ex);
                    MessageBox.Show("Program kurulamadı: " + ex.Message, "LezzetPOS Yazıcı", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                return;
            }

            bool created;
            using (var mutex = new Mutex(true, MutexName, out created))
            using (var show = new EventWaitHandle(false, EventResetMode.AutoReset, ShowName))
            using (var exit = new EventWaitHandle(false, EventResetMode.AutoReset, ExitName))
            {
                // Güncellemeyle başlatılan yeni sürüm, eski kopyanın kapanmasını bekler
                if (!created && args.Contains("--guncellendi"))
                {
                    try { created = mutex.WaitOne(TimeSpan.FromSeconds(30)); }
                    catch (AbandonedMutexException) { created = true; }
                }
                if (!created)
                {
                    show.Set();
                    return;
                }
                if (args.Contains("--guncellendi")) Installer.AfterUpdate();
                exit.Reset();   // kapanmış bir kopyadan kalan işaret
                var settings = Settings.Load();
                var worker = new Worker(settings);
                using (var form = new MainForm(settings, worker, hasCode ? server : null, hasCode ? code : null, args.Contains("--arkaplan")))
                {
                    var signals = new Thread(() =>
                    {
                        while (true)
                        {
                            int which = WaitHandle.WaitAny(new WaitHandle[] { show, exit });
                            form.BeginInvoke((Action)(() => { if (which == 0) form.ShowWindow(); else form.ExitProgram(); }));
                            if (which == 1) return;
                        }
                    }) { IsBackground = true };
                    worker.Restart += () => form.BeginInvoke((Action)form.ExitProgram);
                    var handle = form.Handle;   // pencere görünmese de olayları alabilsin
                    signals.Start();
                    worker.Start();
                    Application.Run(form.Context);
                }
                GC.KeepAlive(mutex);
            }
        }

        private static void StopRunningCopy()
        {
            EventWaitHandle exit;
            if (EventWaitHandle.TryOpenExisting(ExitName, out exit)) using (exit) exit.Set();
            for (int i = 0; i < 20; i++)
            {
                Mutex running;
                if (!Mutex.TryOpenExisting(MutexName, out running)) return;
                running.Dispose();
                Thread.Sleep(300);
            }
        }
    }
}
