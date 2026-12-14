using System;
using System.Collections.Generic;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using RestaurantApp.Web.Data;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    // Paket servis adımları: web panosu (DeliveryController) ve kurye (CourierController) aynı kuralları kullanır
    [TestClass]
    public class DeliveryWorkflowTests
    {
        private static readonly DateTime Now = new DateTime(2026, 12, 14, 20, 0, 0);

        private static AppOrders Order(string channel, string status, decimal due, params string[] itemStates)
        {
            var o = new AppOrders { OrderType = "PaketServis", OrderChannel = channel, Status = status, TotalAmount = due };
            o.AppOrderDetails = new List<AppOrderDetails>();
            foreach (var s in itemStates) o.AppOrderDetails.Add(new AppOrderDetails { ReturnReason = s });
            return o;
        }

        [TestMethod]
        public void Kitchen_ready_needs_every_active_item_ready()
        {
            Assert.IsFalse(DeliveryOptions.IsKitchenReady(Order("Telefon", "Hazırlanıyor", 0, "Hazır", null)));
            Assert.IsTrue(DeliveryOptions.IsKitchenReady(Order("Telefon", "Hazırlanıyor", 0, "Hazır", "Servis Edildi")));
            Assert.IsFalse(DeliveryOptions.IsKitchenReady(Order("Telefon", "Hazırlanıyor", 0)), "kalemsiz sipariş hazır sayılmaz");
        }

        [TestMethod]
        public void Returned_items_do_not_block_ready()
        {
            var o = Order("Telefon", "Hazırlanıyor", 0, "Hazır");
            o.AppOrderDetails.Add(new AppOrderDetails { ReturnReason = "Yanlış ürün", IsReturned = true });
            Assert.IsTrue(DeliveryOptions.IsKitchenReady(o));
        }

        [TestMethod]
        public void Cannot_leave_before_the_kitchen_is_done()
        {
            var o = Order("Telefon", "Hazırlanıyor", 150, new string[] { null });
            Assert.IsNotNull(DeliveryWorkflow.MarkOutForDelivery(o, Now));
            Assert.AreEqual("Hazırlanıyor", o.Status);
        }

        [TestMethod]
        public void Out_for_delivery_marks_items_served()
        {
            var o = Order("Telefon", "Hazırlanıyor", 150, "Hazır", "Hazır");
            Assert.IsNull(DeliveryWorkflow.MarkOutForDelivery(o, Now));
            Assert.AreEqual(DeliveryOptions.StatusOutForDelivery, o.Status);
            Assert.AreEqual(Now, o.OutForDeliveryDate);
            foreach (var d in o.AppOrderDetails) Assert.AreEqual("Servis Edildi", d.ReturnReason);
        }

        [TestMethod]
        public void Pickup_never_goes_out_for_delivery()
        {
            Assert.IsNotNull(DeliveryWorkflow.MarkOutForDelivery(Order(DeliveryOptions.ChannelPickup, "Hazırlanıyor", 0, "Hazır"), Now));
        }

        [TestMethod]
        public void Cash_on_delivery_books_the_remaining_amount_as_cash()
        {
            var o = Order("Telefon", "Yolda", 180, "Servis Edildi");
            Assert.IsNull(DeliveryWorkflow.CompleteDelivery(o, "Nakit", Now));
            Assert.AreEqual(180m, o.CashAmount);
            Assert.AreEqual(0m, o.TotalAmount);
            Assert.AreEqual("Tamamlandı", o.Status);
            Assert.AreEqual(180m, OrderAmounts.Value(o), "teslimatta sipariş değeri değişmez");
        }

        [TestMethod]
        public void Payment_method_is_required_when_money_is_due()
        {
            var o = Order("Telefon", "Yolda", 90, "Servis Edildi");
            Assert.IsNotNull(DeliveryWorkflow.CompleteDelivery(o, null, Now));
            Assert.AreEqual("Yolda", o.Status);
            Assert.AreEqual(90m, o.TotalAmount);
        }

        [TestMethod]
        public void Prepaid_online_order_completes_without_payment_method()
        {
            var o = Order("Yemeksepeti", "Yolda", 0, "Servis Edildi");
            o.OnlineAmount = 240m;
            Assert.IsNull(DeliveryWorkflow.CompleteDelivery(o, null, Now));
            Assert.IsNull(o.CashAmount);
            Assert.AreEqual(240m, OrderAmounts.Value(o));
        }

        [TestMethod]
        public void Delivery_must_be_on_the_way_before_completing()
        {
            Assert.IsNotNull(DeliveryWorkflow.CompleteDelivery(Order("Telefon", "Hazırlanıyor", 50, "Hazır"), "Kart", Now));
        }

        [TestMethod]
        public void Pickup_completes_at_the_counter_when_ready()
        {
            var o = Order(DeliveryOptions.ChannelPickup, "Hazırlanıyor", 60, "Hazır");
            Assert.IsNull(DeliveryWorkflow.CompleteDelivery(o, "Kart", Now));
            Assert.AreEqual(60m, o.CreditCardAmount);
            Assert.AreEqual("Gişede Kart", o.PaymentType);
        }

        [TestMethod]
        public void Closed_orders_cannot_be_changed()
        {
            Assert.IsNotNull(DeliveryWorkflow.CompleteDelivery(Order("Telefon", "İptal", 50, "Hazır"), "Nakit", Now));
            Assert.IsNotNull(DeliveryWorkflow.MarkOutForDelivery(Order("Telefon", "Tamamlandı", 0, "Hazır"), Now));
        }
    }
}
