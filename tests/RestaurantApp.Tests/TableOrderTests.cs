using System.Collections.Generic;
using System.Linq;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    [TestClass]
    public class TableOrderTests
    {
        private static AppTables T(int id, string name, string section) => new AppTables { TableId = id, TableNumber = name, Section = section };

        [TestMethod]
        public void Once_alan_sirasi_sonra_masa_numarasi()
        {
            var tables = new[]
            {
                T(9, "Bahçe-2", "Bahçe"), T(1, "Masa-10", "Salon"), T(2, "Teras-1", "Teras"), T(3, "Masa-2", null),
                T(4, "Bahçe-1", "bahçe"), T(5, "Masa-1", "Salon")
            };
            var sorted = TableOrder.Sort(tables, new List<string> { "Salon", "Bahçe" }).Select(t => t.TableNumber);
            Assert.AreEqual("Masa-1, Masa-2, Masa-10, Bahçe-1, Bahçe-2, Teras-1", string.Join(", ", sorted));
        }
    }
}
