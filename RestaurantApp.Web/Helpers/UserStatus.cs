using System;
using System.Linq;
using System.Runtime.Caching;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Helpers
{
    // Token 8 saat geçerlidir; bu sürede hesap pasife alınır ya da silinirse token kendiliğinden geçersiz olmaz.
    // JwtAuthorizeAttribute her istekte buna sorar: kullanıcı hâlâ aktif mi, rolü ve şirketi token'dakiyle aynı mı.
    // Veritabanına her istekte gitmemek için 30 saniye önbellekte tutulur; hesap değişen yerler Forget çağırır.
    public static class UserStatus
    {
        private static readonly TimeSpan CacheFor = TimeSpan.FromSeconds(30);

        private sealed class Entry { public bool Exists; public bool IsActive; public string Role; public int CompanyId; }

        private static string Key(int userId) => "UserStatus_" + userId;

        public static bool IsValid(int userId, string role, int companyId)
        {
            var e = MemoryCache.Default.Get(Key(userId)) as Entry;
            if (e == null)
            {
                using (var db = new RestaurantAppDBEntities())
                {
                    var u = db.AppUsers.Where(x => x.UserId == userId)
                        .Select(x => new { x.IsActive, x.Role, x.CompanyId }).FirstOrDefault();
                    e = u == null ? new Entry() : new Entry { Exists = true, IsActive = u.IsActive, Role = u.Role, CompanyId = u.CompanyId };
                }
                MemoryCache.Default.Set(Key(userId), e, DateTimeOffset.Now.Add(CacheFor));
            }
            return e.Exists && e.IsActive && e.Role == role && e.CompanyId == companyId;
        }

        public static void Forget(int userId) => MemoryCache.Default.Remove(Key(userId));
    }
}
