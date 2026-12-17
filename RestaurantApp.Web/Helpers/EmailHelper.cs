using System;
using System.Configuration;
using System.Linq;
using System.Net;
using System.Net.Mail;
using System.Web.Hosting;

namespace RestaurantApp.Web.Helpers
{
    public static class EmailHelper
    {
        // SMTP bilgileri Secrets.config dosyasından okunur
        private static string senderEmail => ConfigurationManager.AppSettings["SmtpSenderEmail"];
        private static string senderPassword => ConfigurationManager.AppSettings["SmtpSenderPassword"];

        // Geliştirme / test: LEZZET_MAIL_PICKUP_DIR ortam değişkeni verilmişse e-posta gönderilmez, o klasöre .eml
        // dosyası olarak yazılır (gerçek adreslere deneme postası gitmesin). Canlı sunucuda bu değişken tanımlanmaz.
        private static void Send(MailMessage mail)
        {
            string pickup = Environment.GetEnvironmentVariable("LEZZET_MAIL_PICKUP_DIR");
            if (!string.IsNullOrWhiteSpace(pickup))
            {
                System.IO.Directory.CreateDirectory(pickup);
                using (var smtp = new SmtpClient { DeliveryMethod = SmtpDeliveryMethod.SpecifiedPickupDirectory, PickupDirectoryLocation = pickup })
                {
                    smtp.Send(mail);
                }
                return;
            }
            using (var smtp = new SmtpClient("smtp.gmail.com", 587))
            {
                smtp.Credentials = new NetworkCredential(senderEmail, senderPassword);
                smtp.EnableSsl = true;
                smtp.Send(mail);
            }
        }

        // Yeni işletme kaydı: e-posta adresinin gerçekten kayıt olana ait olduğu bu kodla doğrulanır
        public static bool SendRegistrationCode(string toEmail, string code)
        {
            try
            {
                var mail = new MailMessage();
                mail.From = new MailAddress(senderEmail ?? "noreply@lezzetpos.local", "LezzetPOS");
                mail.To.Add(toEmail);
                mail.Subject = "LezzetPOS - Kayıt Doğrulama Kodu";
                mail.Body = $@"
                    <div style='font-family: Arial, sans-serif; padding: 20px; color: #333;'>
                        <h2>LezzetPOS'a hoş geldiniz</h2>
                        <p>İşletme kaydınızı tamamlamak için aşağıdaki {code.Length} haneli kodu kayıt ekranına yazın:</p>
                        <h1 style='color: #4a154b; letter-spacing: 5px;'>{code}</h1>
                        <p style='font-size: 12px; color: #777;'>Kod 10 dakika geçerlidir. Kaydı siz başlatmadıysanız bu e-postayı dikkate almayın; hesap açılmaz.</p>
                    </div>";
                mail.IsBodyHtml = true;
                Send(mail);
                return true;
            }
            catch (Exception)
            {
                return false;
            }
        }

        // 1. Şifre Sıfırlama Doğrulama Kodu Gönderimi
        public static bool SendVerificationCode(string toEmail, string code)
        {
            try
            {
                var mail = new MailMessage();
                mail.From = new MailAddress(senderEmail ?? "noreply@lezzetpos.local", "LezzetPOS Güvenlik");
                mail.To.Add(toEmail);
                mail.Subject = "LezzetPOS - Şifre Değiştirme Doğrulama Kodu";
                mail.Body = $@"
                    <div style='font-family: Arial, sans-serif; padding: 20px; color: #333;'>
                        <h2>Şifre Değiştirme Talebi</h2>
                        <p>Hesabınızın şifresini değiştirmek için aşağıdaki {code.Length} haneli doğrulama kodunu kullanabilirsiniz:</p>
                        <h1 style='color: #4a154b; letter-spacing: 5px;'>{code}</h1>
                        <p style='font-size: 12px; color: #777;'>Bu talebi siz yapmadıysanız lütfen bu e-postayı dikkate almayın.</p>
                    </div>";
                mail.IsBodyHtml = true;

                Send(mail);
                return true;
            }
            catch (Exception)
            {
                return false;
            }
        }

        // Sistem yönetim paneli: giriş ve şifre belirleme kodu
        public static bool SendPanelCode(string toEmail, string code)
        {
            return SendSimple(toEmail, "LezzetPOS - Yönetim paneli kodu", $@"
                        <h2>Yönetim paneli</h2>
                        <p>Yönetim paneline girmek için kodunuz:</p>
                        <h1 style='color: #4a154b; letter-spacing: 5px;'>{code}</h1>
                        <p style='font-size: 12px; color: #777;'>Kod 10 dakika geçerlidir. Siz istemediyseniz biri şifrenizi biliyor olabilir; panel şifrenizi değiştirin.</p>");
        }

        // Sistem yönetim panelinden sıfırlanan şifre: kullanıcı ilk girişte kendi şifresini belirler
        public static bool SendTemporaryPassword(string toEmail, string fullName, string tempPassword)
        {
            return SendSimple(toEmail, "LezzetPOS - Geçici şifreniz", $@"
                        <h2>Şifreniz sıfırlandı</h2>
                        <p>Sayın <strong>{WebUtility.HtmlEncode(fullName)}</strong>, isteğiniz üzerine LezzetPOS destek ekibi size geçici bir şifre verdi:</p>
                        <h1 style='color: #4a154b; letter-spacing: 3px;'>{tempPassword}</h1>
                        <p>Girişte yalnız sizin bildiğiniz yeni bir şifre belirlemeniz istenecek.</p>");
        }

        // Yeni destek talebi: yönetim paneline girebilen adreslere, isteği bekletmeden arka planda
        public static void QueueSupportAlert(string company, string userName, string subject, string text)
        {
            var addresses = (ConfigurationManager.AppSettings["PanelAdminEmails"] ?? "").Split(',').Select(x => x.Trim()).Where(x => x.Length > 0).ToList();
            string body = $@"
                        <h2>Yeni destek talebi</h2>
                        <p><strong>{WebUtility.HtmlEncode(company)}</strong> · {WebUtility.HtmlEncode(userName)}</p>
                        <p><strong>{WebUtility.HtmlEncode(subject)}</strong></p>
                        <p style='white-space: pre-line;'>{WebUtility.HtmlEncode(text)}</p>
                        <p style='font-size: 12px; color: #777;'>Cevabı yönetim panelindeki Destek sayfasından yazın; bu e-postaya verilen cevap işletmeye ulaşmaz.</p>";
            HostingEnvironment.QueueBackgroundWorkItem(ct =>
            {
                foreach (string address in addresses) SendSimple(address, "LezzetPOS - Yeni destek talebi", body);
            });
        }

        private static bool SendSimple(string toEmail, string subject, string body)
        {
            try
            {
                var mail = new MailMessage();
                mail.From = new MailAddress(senderEmail ?? "noreply@lezzetpos.local", "LezzetPOS");
                mail.To.Add(toEmail);
                mail.Subject = subject;
                mail.Body = $"<div style='font-family: Arial, sans-serif; padding: 20px; color: #333;'>{body}</div>";
                mail.IsBodyHtml = true;
                Send(mail);
                return true;
            }
            catch (Exception)
            {
                return false;
            }
        }

        // 2. Yeni Eklenen Personel İçin Hoş Geldin & Giriş Şifresi E-postası
        public static bool SendWelcomeEmail(string toEmail, string fullName, string tempPassword, string role)
        {
            try
            {
                var mail = new MailMessage();
                mail.From = new MailAddress(senderEmail ?? "noreply@lezzetpos.local", "LezzetPOS Ekibi");
                mail.To.Add(toEmail);
                mail.Subject = "LezzetPOS Ailesine Hoş Geldiniz! Giriş Bilgileriniz";
                mail.Body = $@"
                    <div style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #e0e0e0; border-radius: 12px; background-color: #ffffff;'>
                        <div style='text-align: center; margin-bottom: 20px;'>
                            <h2 style='color: #4a154b; margin: 0;'>LezzetPOS</h2>
                            <p style='color: #666; font-size: 14px;'>Restoran Otomasyon & Yönetim Sistemi</p>
                        </div>
                        <hr style='border: none; border-top: 1px solid #eee; margin: 20px 0;'>
                        <p>Sayın <strong>{WebUtility.HtmlEncode(fullName)}</strong>,</p>
                        <p>LezzetPOS sistemine <strong>{role}</strong> rolüyle kaydınız başarıyla tamamlanmıştır. Aramıza hoş geldiniz!</p>
                        <p>Sisteme giriş yapabilmeniz için geçici şifreniz otomatik olarak oluşturulmuştur:</p>
                        
                        <div style='background-color: #fce7f3; border-left: 4px solid #d63384; padding: 15px; margin: 20px 0; border-radius: 6px;'>
                            <p style='margin: 0; font-size: 13px; color: #555;'><strong>Giriş E-Posta:</strong> {toEmail}</p>
                            <p style='margin: 5px 0 0 0; font-size: 18px; color: #4a154b; font-weight: bold;'><strong>Geçici Şifreniz:</strong> {tempPassword}</p>
                        </div>

                        <p>İlk girişinizde bu geçici şifre yerine yalnızca sizin bildiğiniz bir şifre belirlemeniz istenecek.</p>
                        <p style='margin-top: 30px; font-size: 12px; color: #888;'>İyi çalışmalar dileriz,<br><strong>LezzetPOS Yönetimi</strong></p>
                    </div>";
                mail.IsBodyHtml = true;

                Send(mail);
                return true;
            }
            catch (Exception)
            {
                return false;
            }
        }
    }
}