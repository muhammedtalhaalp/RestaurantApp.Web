using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.Caching;
using System.Security.Claims;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Helpers
{
    // İşletme ekranlarının üstündeki duyurular ve "destek talebinize cevap geldi" işareti.
    // _Layout sayfayla birlikte çizer; açık kalan ekranlar (mutfak, POS) /Support/GetStatus ile tazeler.
    public static class Notices
    {
        private const string Key = "ActiveAnnouncements";

        private class Row { public int Id; public int? CompanyId; public string Text; public bool AdminsOnly; public DateTime EndsAt; }

        private static List<Row> Active()
        {
            var rows = MemoryCache.Default.Get(Key) as List<Row>;
            if (rows == null)
            {
                DateTime now = DateTime.Now;
                using (var db = new RestaurantAppDBEntities())
                {
                    rows = db.Announcements.Where(a => a.EndsAt > now).OrderByDescending(a => a.Id)
                        .Select(a => new Row { Id = a.Id, CompanyId = a.CompanyId, Text = a.Text, AdminsOnly = a.AdminsOnly, EndsAt = a.EndsAt }).ToList();
                }
                MemoryCache.Default.Set(Key, rows, DateTimeOffset.Now.AddMinutes(1));
            }
            return rows;
        }

        public static void Forget() => MemoryCache.Default.Remove(Key);

        // Oturumdaki kullanıcının göreceği duyurular ve okumadığı destek cevabı sayısı
        public static object ForUser(ClaimsPrincipal user)
        {
            int userId, companyId;
            if (!int.TryParse(user?.FindFirst(ClaimTypes.NameIdentifier)?.Value, out userId)
                || !int.TryParse(user.FindFirst(JwtHelper.CompanyIdClaim)?.Value, out companyId)) return new { items = new object[0], unread = 0 };

            bool isAdmin = user.FindFirst(ClaimTypes.Role)?.Value == "Admin";
            DateTime now = DateTime.Now;
            using (var db = new RestaurantAppDBEntities())
            {
                return new
                {
                    items = Active().Where(a => a.EndsAt > now && (a.CompanyId == null || a.CompanyId == companyId) && (isAdmin || !a.AdminsOnly))
                        .Select(a => new { id = a.Id, text = a.Text }).ToList(),
                    unread = db.SupportTickets.Count(t => t.CompanyId == companyId && t.UserId == userId && t.HasUnreadReply)
                };
            }
        }
    }
}
