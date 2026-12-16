using Microsoft.VisualStudio.TestTools.UnitTesting;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    [TestClass]
    public class KitchenPrintTests
    {
        // 2 adet basılmış satırdan 1 düşülüp sonra 1 eklenirse yeni ürün yine basılmalı
        [TestMethod]
        public void BasilmisSatirdanDusulunceBasilmisSayiDaDuser()
        {
            Assert.AreEqual(1, KitchenPrint.AfterRemoval(2, 2, 1));
            Assert.AreEqual(0, KitchenPrint.AfterRemoval(1, 1, 1));
        }

        [TestMethod]
        public void OnceBasilmamisAdetDusulur()
        {
            Assert.AreEqual(2, KitchenPrint.AfterRemoval(2, 3, 1));
            Assert.AreEqual(0, KitchenPrint.AfterRemoval(0, 3, 1));
        }

        // Bölünen satırda toplam basılmış adet korunur ve hiçbir parça kendi adedini aşmaz
        [TestMethod]
        public void BolunenSatirdaBasilmisAdetKorunur()
        {
            for (int quantity = 2; quantity <= 5; quantity++)
                for (int printed = 0; printed <= quantity; printed++)
                    for (int moved = 1; moved < quantity; moved++)
                    {
                        int share = KitchenPrint.SplitShare(printed, moved);
                        Assert.IsTrue(share >= 0 && share <= moved);
                        Assert.IsTrue(printed - share >= 0 && printed - share <= quantity - moved);
                    }
        }
    }
}
