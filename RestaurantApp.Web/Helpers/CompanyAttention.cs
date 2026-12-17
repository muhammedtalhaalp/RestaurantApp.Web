using System;
using System.Collections.Generic;

namespace RestaurantApp.Web.Helpers
{
    // Yönetim panelinin "İlgilenmen gerekenler" kutusu: bir işletme neden listeye girer. Önem sırasıyla döner.
    // Çoktan bırakılmış işletmeler listeyi doldurmasın diye her sebebin bir süresi vardır.
    public static class CompanyAttention
    {
        public const int EndingDays = 7;
        public const int NewDays = 7;
        public const int QuietFrom = 3;
        public const int QuietUntil = 30;

        public class Reason
        {
            public string Key { get; set; }    // destek | not | sure | hata | sessiz | yeni
            public string Text { get; set; }
        }

        public static List<Reason> For(DateTime now, DateTime? created, DateTime? endsAt, DateTime? lastOrder, int errors, int waitingTickets, int dueNotes)
        {
            var list = new List<Reason>();
            Action<string, string> add = (key, text) => list.Add(new Reason { Key = key, Text = text });

            if (waitingTickets > 0) add("destek", waitingTickets == 1 ? "Destek talebi cevap bekliyor" : waitingTickets + " destek talebi cevap bekliyor");
            if (dueNotes > 0) add("not", dueNotes == 1 ? "Hatırlatman var" : dueNotes + " hatırlatman var");

            bool closed = endsAt.HasValue && endsAt.Value <= now;
            if (endsAt.HasValue)
            {
                int days = (endsAt.Value.Date - now.Date).Days;
                if (closed && days >= -EndingDays) add("sure", "Kullanımı kapandı");
                else if (!closed && days <= EndingDays) add("sure", days == 0 ? "Süresi bugün bitiyor" : "Süresi " + days + " gün sonra bitiyor");
            }
            if (errors > 0) add("hata", "Son 24 saatte " + errors + " hata");

            if (!closed)
            {
                int age = created.HasValue ? (now.Date - created.Value.Date).Days : int.MaxValue;
                int quiet = lastOrder.HasValue ? (now.Date - lastOrder.Value.Date).Days : age;
                if (quiet >= QuietFrom && quiet <= QuietUntil)
                    add("sessiz", lastOrder.HasValue ? quiet + " gündür sipariş girmedi" : "Henüz hiç sipariş girmedi");
                if (age >= 0 && age <= NewDays) add("yeni", "Yeni kayıt");
            }
            return list;
        }
    }
}
