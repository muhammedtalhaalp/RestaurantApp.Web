using System;
using System.Threading.Tasks;
using Microsoft.AspNet.SignalR;
using Microsoft.AspNet.SignalR.Hubs;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Web.Hubs
{
    // Her bağlantı, token'daki şirketin grubuna eklenir; bildirimler sadece aynı restorana gider.
    // İstemci bağlanmadan önce token'ı göndermelidir: $.connection.hub.qs = { access_token: ... }
    [HubName("orderHub")]
    public class OrderHub : Hub
    {
        public static string CompanyGroup(int companyId)
        {
            return "company-" + companyId;
        }

        public override async Task OnConnected()
        {
            await JoinCompanyGroup();
            await base.OnConnected();
        }

        public override async Task OnReconnected()
        {
            await JoinCompanyGroup();
            await base.OnReconnected();
        }

        private async Task JoinCompanyGroup()
        {
            int? companyId = GetCallerCompanyId();
            if (companyId.HasValue)
            {
                await Groups.Add(Context.ConnectionId, CompanyGroup(companyId.Value));
            }
        }

        // Geçerli token yoksa null döner; bu durumda bağlantı hiçbir gruba katılmaz ve bildirim gönderemez
        private int? GetCallerCompanyId()
        {
            string token = Context.QueryString["access_token"];
            if (string.IsNullOrEmpty(token)) return null;

            try
            {
                var principal = JwtHelper.ValidateToken(token);
                int companyId = int.Parse(principal.FindFirst(JwtHelper.CompanyIdClaim).Value);
                int userId = int.Parse(principal.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier).Value);
                // Pasife alınmış / silinmiş hesabın eski token'ı bildirim almaz
                return UserStatus.IsValid(userId, principal.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value, companyId)
                    ? companyId : (int?)null;
            }
            catch (Exception)
            {
                return null;
            }
        }

        // Bütün bildirimler (onNewOrderCreated, onOrderReady, onOrderDelivered, receiveHygieneAlert,
        // onTableCameraStatus) sunucudan, işlemi yapan controller'dan gönderilir. İstemcinin çağırabileceği
        // gönderme metodu bilerek yoktur: aksi hâlde şirketteki herhangi bir kullanıcı başkalarının ekranına
        // istediği metni (HTML dahil) yollayabilirdi.
    }
}
