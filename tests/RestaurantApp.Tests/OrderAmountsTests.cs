using Microsoft.VisualStudio.TestTools.UnitTesting;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    // AppOrders.TotalAmount kalan borçtur; siparişin değeri = tahsil edilen + kalan (CLAUDE.md)
    [TestClass]
    public class OrderAmountsTests
    {
        [TestMethod]
        public void Value_is_paid_plus_remaining()
        {
            var o = new AppOrders { TotalAmount = 40m, CashAmount = 100m, CreditCardAmount = 50m, MealCardAmount = 10m };
            Assert.AreEqual(160m, OrderAmounts.PaidAtRestaurant(o));
            Assert.AreEqual(200m, OrderAmounts.Value(o));
        }

        [TestMethod]
        public void Online_payment_is_paid_but_not_in_the_till()
        {
            var o = new AppOrders { TotalAmount = 0m, OnlineAmount = 320m };
            Assert.AreEqual(0m, OrderAmounts.PaidAtRestaurant(o));
            Assert.AreEqual(320m, OrderAmounts.Paid(o));
            Assert.AreEqual(320m, OrderAmounts.Value(o));
        }

        [TestMethod]
        public void Unpaid_order_value_is_the_remaining_balance()
        {
            var o = new AppOrders { TotalAmount = 275.5m };
            Assert.AreEqual(275.5m, OrderAmounts.Value(o));
        }

        [TestMethod]
        public void Commission_uses_the_rate_stored_on_the_order()
        {
            var o = new AppOrders { OnlineAmount = 200m, CommissionRate = 12.5m };
            Assert.AreEqual(25m, DeliveryOptions.CommissionAmount(o));
            Assert.AreEqual(0m, DeliveryOptions.CommissionAmount(new AppOrders { OnlineAmount = 200m }));
        }
    }
}
