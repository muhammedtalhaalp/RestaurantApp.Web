using System;

namespace RestaurantApp.Web.Helpers
{
    // Mutfak fişi kuralları. AppOrderDetails.KitchenPrintedQuantity = satırın fişi basılmış adedi;
    // Quantity'den küçükse aradaki fark henüz basılmamıştır. Satır adedini değiştiren kod bu sütunu da güncellemeli.
    public static class KitchenPrint
    {
        // Satırdan adet düşülünce: önce basılmamış adetler düşülür, basılmış sayı yeni adedi aşamaz
        public static int AfterRemoval(int printed, int quantity, int removed)
        {
            return Math.Max(0, Math.Min(printed, quantity - removed));
        }

        // Satır ikiye bölününce yeni satıra geçen basılmış adet
        public static int SplitShare(int printed, int movedQuantity)
        {
            return Math.Max(0, Math.Min(printed, movedQuantity));
        }
    }
}
