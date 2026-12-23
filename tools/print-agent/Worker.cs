using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace LezzetYazici
{
    // Arka planda çalışır: birkaç saniyede bir sunucuya yazıcıların durumunu bildirir, sıradaki fişleri alır ve basar.
    public sealed class Worker
    {
        private class PairAnswer { public bool success { get; set; } public string message { get; set; } public string token { get; set; } public string company { get; set; } }
        private class Job { public int id { get; set; } public string printer { get; set; } public int paper { get; set; } public string lines { get; set; } }
        public class UsedPrinter { public string name { get; set; } public string label { get; set; } }
        private class PollAnswer
        {
            public bool success { get; set; }
            public string code { get; set; }
            public string message { get; set; }
            public string company { get; set; }
            public string latest { get; set; }   // sunucudaki programın sürümü
            public List<UsedPrinter> used { get; set; }
            public List<Job> jobs { get; set; }
        }
        private class Done { public int Id { get; set; } public string Error { get; set; } }

        public class State
        {
            public bool Paired;
            public bool Connected;
            public string Company;
            public string Message;                                  // bağlanamama nedeni
            public List<UsedPrinter> Used = new List<UsedPrinter>();   // fiş basması istenen yazıcılar
            public List<PrinterInfo> Printers = new List<PrinterInfo>();
            public int PrintedCount;
            public DateTime? LastPrinted;
        }

        private static readonly TimeSpan PollEvery = TimeSpan.FromSeconds(2);
        private static readonly TimeSpan RetryEvery = TimeSpan.FromSeconds(5);
        public static readonly string Version = typeof(Worker).Assembly.GetName().Version.ToString();

        private readonly Settings settings;
        private readonly HttpClient http = new HttpClient(new HttpClientHandler { UseCookies = false }) { Timeout = TimeSpan.FromSeconds(20) };
        private readonly AutoResetEvent wake = new AutoResetEvent(false);
        private readonly List<Done> done;
        private volatile List<PrinterInfo> printers;   // null = henüz okunamadı
        private List<UsedPrinter> used = new List<UsedPrinter>();
        private int printedCount;
        private DateTime? lastPrinted;

        public event Action<State> Changed;
        public event Action Restart;   // yeni sürüm kuruldu: bu kopya kapanmalı

        private static readonly TimeSpan UpdateRetry = TimeSpan.FromHours(1);
        private DateTime lastUpdateTry = DateTime.MinValue;

        public Worker(Settings settings)
        {
            this.settings = settings;
            done = settings.Printed.Select(id => new Done { Id = id }).ToList();
        }

        public void Start()
        {
            // Yazıcı durumunu okumak ağ yazıcılarında uzun sürebilir; fişleri bekletmesin diye ayrı iş parçacığındadır
            new Thread(() => { while (true) { printers = Printers.Read(); Thread.Sleep(5000); } }) { IsBackground = true, Name = "yazicilar" }.Start();
            new Thread(Loop) { IsBackground = true, Name = "fisler" }.Start();
        }

        // Başarılıysa null, değilse hata metni
        public string Pair(string server, string code)
        {
            try
            {
                // Bu bilgisayar aynı sunucuya zaten bağlıysa eski anahtar da gider: kaydı ve yazıcı ayarları korunur
                string old = string.Equals(server, settings.Server, StringComparison.OrdinalIgnoreCase) ? settings.Token : null;
                var answer = Post<PairAnswer>(server, "/PrintAgent/Pair", new { code, computer = Environment.MachineName, version = Version }, old);
                if (!answer.success) return answer.message;
                settings.Server = server;
                settings.Token = answer.token;
                settings.Company = answer.company;
                settings.Save();
                Settings.Log("Bağlandı: " + server);
                wake.Set();
                return null;
            }
            catch (Exception ex)
            {
                Settings.Log("Eşleştirilemedi: " + ex.Message);
                return Explain(ex);
            }
        }

        public void Unpair()
        {
            settings.Token = null;
            settings.Company = null;
            settings.Save();
            wake.Set();
        }

        private T Post<T>(string server, string path, object body, string token)
        {
            using (var request = new HttpRequestMessage(HttpMethod.Post, server + path))
            {
                request.Content = new StringContent(new JavaScriptSerializer().Serialize(body), Encoding.UTF8, "application/json");
                request.Headers.Add("X-Client-App", "lezzet-yazici");
                if (token != null) request.Headers.Add("X-Print-Agent", token);
                using (var response = http.SendAsync(request).GetAwaiter().GetResult())
                {
                    string text = response.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                    if (!response.IsSuccessStatusCode) throw new HttpRequestException("Sunucu " + (int)response.StatusCode + " cevabı verdi.");
                    return new JavaScriptSerializer { MaxJsonLength = 20000000 }.Deserialize<T>(text);
                }
            }
        }

        private static string Explain(Exception ex)
        {
            if (ex is ArgumentException || ex is InvalidOperationException) return "Bu adreste LezzetPOS bulunamadı.";
            return "Sunucuya ulaşılamıyor. İnternet bağlantısını kontrol edin.";
        }

        private void Loop()
        {
            while (true)
            {
                var wait = PollEvery;
                try
                {
                    string token = settings.Token;
                    if (settings.Server == null || token == null) { Notify(false, false, null); wake.WaitOne(RetryEvery); continue; }
                    if (Poll(token)) continue;   // fiş basıldı: sonucu hemen bildir, sıradakini al
                }
                catch (Exception ex)
                {
                    if (!(ex is HttpRequestException) && !(ex is System.Threading.Tasks.TaskCanceledException)) Settings.Log("Hata: " + ex.Message);
                    Notify(true, false, Explain(ex));
                    wait = RetryEvery;
                }
                wake.WaitOne(wait);
            }
        }

        private bool Poll(string token)
        {
            var list = printers;
            var sent = done.ToList();
            var answer = Post<PollAnswer>(settings.Server, "/PrintAgent/Poll", new { printers = list, done = sent, version = Version }, token);
            if (!answer.success)
            {
                if (answer.code == "unpaired" && settings.Token == token)
                {
                    Settings.Log("Bağlantı sunucudan kaldırılmış.");
                    Unpair();
                    Notify(false, false, answer.message);
                    return false;
                }
                Notify(true, false, answer.message);
                return false;
            }

            // Sunucu sonuçları aldı; artık yinelenen fiş gelmez
            foreach (var d in sent) done.Remove(d);
            if (settings.Printed.RemoveAll(id => sent.Any(d => d.Id == id)) > 0 || settings.Company != answer.company)
            {
                settings.Company = answer.company;
                settings.Save();
            }
            used = answer.used ?? new List<UsedPrinter>();

            foreach (var job in answer.jobs ?? new List<Job>())
            {
                string error = null;
                try
                {
                    ReceiptPrinter.Print(job.printer, job.paper, new JavaScriptSerializer().Deserialize<List<ReceiptLine>>(job.lines), job.id);
                    settings.Printed.Add(job.id);
                    settings.Save();
                    printedCount++;
                    lastPrinted = DateTime.Now;
                }
                catch (Exception ex)
                {
                    error = ex.Message;
                    Settings.Log("Fiş " + job.id + " basılamadı (" + job.printer + "): " + ex.Message);
                }
                done.Add(new Done { Id = job.id, Error = error });
            }
            Notify(true, true, null);
            if ((answer.jobs == null || answer.jobs.Count == 0) && !done.Any()) TryUpdate(answer.latest, token);
            return done.Any(d => d.Error == null);
        }

        // Sunucuda daha yeni sürüm varsa boşta iken indirip kurar ve yeni sürümü başlatır. Yalnız kurulu kopya güncellenir.
        private void TryUpdate(string latest, string token)
        {
            Version current = new Version(Version), target;
            if (string.IsNullOrEmpty(latest) || !System.Version.TryParse(latest, out target) || target <= current) return;
            if (DateTime.Now - lastUpdateTry < UpdateRetry) return;
            string exe = System.Diagnostics.Process.GetCurrentProcess().MainModule.FileName;
            if (!Installer.IsInstalledCopy(exe)) return;
            lastUpdateTry = DateTime.Now;

            try
            {
                byte[] content;
                using (var request = new HttpRequestMessage(HttpMethod.Get, settings.Server + "/PrintAgent/Update"))
                {
                    request.Headers.Add("X-Client-App", "lezzet-yazici");
                    request.Headers.Add("X-Print-Agent", token);
                    using (var response = http.SendAsync(request).GetAwaiter().GetResult())
                    {
                        if (!response.IsSuccessStatusCode) throw new HttpRequestException("Sunucu " + (int)response.StatusCode + " cevabı verdi.");
                        content = response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult();
                    }
                }
                Installer.Replace(content, target);
                Settings.Log("Güncellendi: " + current + " → " + target);
                Restart?.Invoke();
            }
            catch (Exception ex)
            {
                Settings.Log("Güncellenemedi (" + target + "): " + ex.Message);
            }
        }

        private void Notify(bool paired, bool connected, string message)
        {
            Changed?.Invoke(new State
            {
                Paired = paired, Connected = connected, Message = message, Company = settings.Company, Used = used,
                Printers = printers ?? new List<PrinterInfo>(), PrintedCount = printedCount, LastPrinted = lastPrinted
            });
        }
    }
}
