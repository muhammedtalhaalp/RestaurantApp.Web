using System;
using System.Collections.Generic;
using System.Linq;
using System.Web;
using System.Web.Mvc;
using System.Web.Routing;

namespace RestaurantApp.Web
{
    public class MvcApplication : System.Web.HttpApplication
    {
        protected void Application_Start()
        {
            MvcHandler.DisableMvcResponseHeader = true;   // "X-AspNetMvc-Version" başlığı gönderilmez
            AreaRegistration.RegisterAllAreas();
            FilterConfig.RegisterGlobalFilters(GlobalFilters.Filters);
            RouteConfig.RegisterRoutes(RouteTable.Routes);

            // Tutarlar JS'ten "125.5" biçiminde gelir; tr-TR kültüründe yanlış okunmasın diye (bkz. InvariantDecimalModelBinder)
            ModelBinders.Binders.Add(typeof(decimal), new Helpers.InvariantDecimalModelBinder());
            ModelBinders.Binders.Add(typeof(decimal?), new Helpers.InvariantDecimalModelBinder());
        }

        // Yakalanmamış hatalar da ayrıntısıyla App_Data/logs'a yazılır; ziyaretçi customErrors sayfasını görür
        protected void Application_Error()
        {
            var ex = Server.GetLastError();
            if (ex != null && !(ex is HttpException && ((HttpException)ex).GetHttpCode() == 404))
            {
                Helpers.ErrorLog.Write(ex);
            }
        }
    }
}
