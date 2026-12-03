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

        private sealed class Entry { public bool Exists; public bool IsActive; public string Role; public int CompanyId; public bool MustChangePassword; }

        private static string Key(int userId) => "UserStatus_" + userId;

        public static bool IsValid(int userId, string role, int companyId)
        {
            var e = Get(userId);
            return e.Exists && e.IsActive && e.Role == role && e.CompanyId == companyId;
        }

        // Yöneticinin verdiği geçici şifreyle ilk giriş: kendi şifresini belirlemeden devam edemez (Database/017)
        public static bool MustChangePassword(int userId) => Get(userId).MustChangePassword;

        private static Entry Get(int userId)
        {
            var e = MemoryCache.Default.Get(Key(userId)) as Entry;
            if (e == null)
            {
                using (var db = new RestaurantAppDBEntities())
                {
                    var u = db.AppUsers.Where(x => x.UserId == userId)
                        .Select(x => new { x.IsActive, x.Role, x.CompanyId, x.MustChangePassword }).FirstOrDefault();
                    e = u == null ? new Entry() : new Entry { Exists = true, IsActive = u.IsActive, Role = u.Role, CompanyId = u.CompanyId, MustChangePassword = u.MustChangePassword };
                }
                MemoryCache.Default.Set(Key(userId), e, DateTimeOffset.Now.Add(CacheFor));
            }
            return e;
        }

        public static void Forget(int userId) => MemoryCache.Default.Remove(Key(userId));
    }
}
