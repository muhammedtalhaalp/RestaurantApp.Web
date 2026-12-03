using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.Caching;

namespace RestaurantApp.Web.Helpers
{
    // Şifre deneme saldırısını yavaşlatır. Personel şifreleri 6 haneli sayı olarak üretildiği için sınırsız
    // denemeyle tahmin edilebilir; bu yüzden hem hesap hem IP başına hatalı giriş sayılır.
    // Sayaçlar sunucu belleğindedir (uygulama yeniden başlayınca sıfırlanır); oturumdan bağımsızdır.
    public static class LoginThrottle
    {
        public static readonly TimeSpan Window = TimeSpan.FromMinutes(15);
        public const int MaxFailuresPerAccount = 5;
        public const int MaxFailuresPerIp = 20;
        public const int MaxRegistrationsPerIpPerHour = 5;

        private static readonly object Sync = new object();

        private static string AccountKey(string username) { return "LoginFail_U_" + (username ?? "").Trim().ToLowerInvariant(); }
        private static string IpKey(string ip) { return "LoginFail_IP_" + ip; }
        private static string RegisterKey(string ip) { return "Register_IP_" + ip; }

        // Giriş denenebilir mi? Engelliyse kaç dakika sonra tekrar denenebileceği döner.
        public static bool IsBlocked(string username, string ip, out int minutesLeft)
        {
            lock (Sync)
            {
                var now = DateTime.Now;
                TimeSpan wait = TimeSpan.Zero;
                foreach (var pair in new[] { Tuple.Create(AccountKey(username), MaxFailuresPerAccount), Tuple.Create(IpKey(ip), MaxFailuresPerIp) })
                {
                    var list = Recent(pair.Item1, Window, now);
                    if (list.Count >= pair.Item2)
                    {
                        var until = list[list.Count - pair.Item2] + Window;
                        if (until - now > wait) wait = until - now;
                    }
                }
                minutesLeft = (int)Math.Ceiling(wait.TotalMinutes);
                return wait > TimeSpan.Zero;
            }
        }

        public static void RecordFailure(string username, string ip)
        {
            lock (Sync)
            {
                Add(AccountKey(username), Window);
                Add(IpKey(ip), Window);
            }
        }

        public static void RecordSuccess(string username)
        {
            MemoryCache.Default.Remove(AccountKey(username));
        }

        // Yeni işletme kaydı: aynı IP'den saatte en fazla MaxRegistrationsPerIpPerHour. Kabul edilirse sayar.
        public static bool TryRegister(string ip)
        {
            lock (Sync)
            {
                var hour = TimeSpan.FromHours(1);
                if (Recent(RegisterKey(ip), hour, DateTime.Now).Count >= MaxRegistrationsPerIpPerHour) return false;
                Add(RegisterKey(ip), hour);
                return true;
            }
        }

        private static List<DateTime> Recent(string key, TimeSpan window, DateTime now)
        {
            var list = MemoryCache.Default.Get(key) as List<DateTime>;
            return list == null ? new List<DateTime>() : list.Where(t => now - t < window).ToList();
        }

        private static void Add(string key, TimeSpan window)
        {
            var now = DateTime.Now;
            var list = Recent(key, window, now);
            list.Add(now);
            MemoryCache.Default.Set(key, list, now.Add(window));
        }
    }
}
