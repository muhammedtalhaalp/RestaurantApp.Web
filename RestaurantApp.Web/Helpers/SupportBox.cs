using System;
using System.Linq;
using RestaurantApp.Web.Data;

namespace RestaurantApp.Web.Helpers
{
    // Destek talepleri: işletme tarafı (SupportController) ve panel (PanelController) aynı kuralları ve aynı JSON'u kullanır.
    public static class SupportBox
    {
        public const string Waiting = "bekliyor";      // panelden cevap bekliyor
        public const string Answered = "cevaplandi";
        public const string Closed = "kapandi";
        public const int MaxSubject = 120;
        public const int MaxText = 2000;

        // Metin uygunsa null, değilse kullanıcıya gösterilecek cümle
        public static string CheckText(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return "Mesajınızı yazın.";
            return text.Trim().Length > MaxText ? $"Mesaj en fazla {MaxText} karakter olabilir." : null;
        }

        public static void AddMessage(RestaurantAppDBEntities db, SupportTickets ticket, bool fromPanel, string author, string text)
        {
            ticket.Status = fromPanel ? Answered : Waiting;
            ticket.HasUnreadReply = fromPanel;
            ticket.UpdatedDate = DateTime.Now;
            db.SupportMessages.Add(new SupportMessages
            {
                TicketId = ticket.Id, FromPanel = fromPanel, AuthorName = ActivityText.Cut(author, 100) ?? "-", Text = text.Trim(), CreatedDate = ticket.UpdatedDate
            });
        }

        public static object Row(SupportTickets t, bool unread = false, string company = null)
        {
            return new
            {
                id = t.Id, subject = t.Subject, status = t.Status, user = t.UserName, role = t.UserRole, companyId = t.CompanyId, company,
                unread, updated = t.UpdatedDate.ToString("yyyy-MM-ddTHH:mm:ss")
            };
        }

        public static object Messages(RestaurantAppDBEntities db, int ticketId)
        {
            return db.SupportMessages.Where(m => m.TicketId == ticketId).OrderBy(m => m.Id).ToList()
                .Select(m => new { fromPanel = m.FromPanel, author = m.AuthorName, text = m.Text, date = m.CreatedDate.ToString("yyyy-MM-ddTHH:mm:ss") }).ToList();
        }
    }
}
