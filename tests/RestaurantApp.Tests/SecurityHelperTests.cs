using System;
using System.IO;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using RestaurantApp.Web.Helpers;

namespace RestaurantApp.Tests
{
    [TestClass]
    public class PasswordHasherTests
    {
        [TestMethod]
        public void Hash_verifies_and_is_salted()
        {
            string a = PasswordHasher.Hash("Gizli123!"), b = PasswordHasher.Hash("Gizli123!");
            Assert.AreNotEqual(a, b, "aynı şifre her seferinde farklı tuzla özetlenir");
            StringAssert.StartsWith(a, "PBKDF2$");
            bool upgrade;
            Assert.IsTrue(PasswordHasher.Verify("Gizli123!", a, out upgrade));
            Assert.IsFalse(upgrade);
            Assert.IsFalse(PasswordHasher.Verify("gizli123!", a, out upgrade));
        }

        [TestMethod]
        public void Legacy_plain_text_is_accepted_once_and_flagged_for_upgrade()
        {
            bool upgrade;
            Assert.IsTrue(PasswordHasher.Verify("123456", "123456", out upgrade));
            Assert.IsTrue(upgrade);
        }

        [TestMethod]
        public void Broken_or_empty_values_never_verify()
        {
            bool upgrade;
            Assert.IsFalse(PasswordHasher.Verify("x", null, out upgrade));
            Assert.IsFalse(PasswordHasher.Verify("x", "", out upgrade));
            Assert.IsFalse(PasswordHasher.Verify("x", "PBKDF2$abc$!!$!!", out upgrade));
            Assert.IsFalse(PasswordHasher.Verify(null, PasswordHasher.Hash("x"), out upgrade));
        }

        [TestMethod]
        public void Numeric_code_has_only_digits()
        {
            string code = PasswordHasher.GenerateNumericCode(6);
            Assert.AreEqual(6, code.Length);
            foreach (char c in code) Assert.IsTrue(char.IsDigit(c));
        }
    }

    [TestClass]
    public class LoginThrottleTests
    {
        [TestMethod]
        public void Fifth_failure_blocks_the_account_and_success_clears_it()
        {
            string user = "throttle-" + Guid.NewGuid().ToString("N") + "@example.com";
            string ip = "10.0.0." + new Random().Next(1, 250);
            int minutes;
            for (int i = 0; i < 4; i++) LoginThrottle.RecordFailure(user, ip);
            Assert.IsFalse(LoginThrottle.IsBlocked(user, ip, out minutes));
            LoginThrottle.RecordFailure(user, ip);
            Assert.IsTrue(LoginThrottle.IsBlocked(user, ip, out minutes));
            Assert.IsTrue(minutes >= 1 && minutes <= 15);
            Assert.IsTrue(LoginThrottle.IsBlocked(user.ToUpperInvariant(), ip, out minutes), "e-posta büyük/küçük harf fark etmez");
            LoginThrottle.RecordSuccess(user);
            Assert.IsFalse(LoginThrottle.IsBlocked(user, "10.9.9.9", out minutes));
        }
    }

    [TestClass]
    public class ImageSignatureTests
    {
        private static string Ext(params byte[] head)
        {
            var bytes = new byte[16];
            Array.Copy(head, bytes, head.Length);
            using (var s = new MemoryStream(bytes)) return ImageSignature.Extension(s);
        }

        [TestMethod]
        public void Recognises_image_types_by_content()
        {
            Assert.AreEqual(".jpg", Ext(0xFF, 0xD8, 0xFF, 0xE0));
            Assert.AreEqual(".png", Ext(0x89, 0x50, 0x4E, 0x47));
            Assert.AreEqual(".gif", Ext((byte)'G', (byte)'I', (byte)'F', (byte)'8'));
            Assert.AreEqual(".webp", Ext((byte)'R', (byte)'I', (byte)'F', (byte)'F', 0, 0, 0, 0, (byte)'W', (byte)'E', (byte)'B', (byte)'P'));
        }

        [TestMethod]
        public void Rejects_html_and_scripts_named_as_images()
        {
            Assert.IsNull(Ext((byte)'<', (byte)'h', (byte)'t', (byte)'m'));
            Assert.IsNull(Ext((byte)'M', (byte)'Z', 0x90, 0x00));
        }

        [TestMethod]
        public void Stream_is_rewound_for_saving()
        {
            using (var s = new MemoryStream(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 6, 7, 8 }))
            {
                ImageSignature.Extension(s);
                Assert.AreEqual(0, s.Position);
            }
        }
    }
}
