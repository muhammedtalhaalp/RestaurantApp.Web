// Yönetim paneli girişi (/Panel/Login): e-posta + şifre, ardından e-postaya gelen 6 haneli kod (LzOtp penceresi)
(function () {
    const el = id => document.getElementById(id);
    const MIN_PASSWORD = 10;   // PanelController.MinPasswordLength ile aynı

    function busy(on) {
        el("pnSubmit").disabled = on;
        el("pnSubmit").textContent = on ? "Kontrol ediliyor…" : "Giriş yap";
    }

    // Kod doğruysa pencere onay animasyonunu gösterir, sonra panele geçilir
    function done(title, text) {
        return r => r.success
            ? { success: true, successTitle: title, successText: text, continueText: "Panele git", onContinue: () => { location.href = r.redirectUrl; } }
            : { success: false, message: r.message, clearCode: !/şifre en az/i.test(r.message || "") };
    }

    el("pnLogin").addEventListener("submit", function (e) {
        e.preventDefault();
        const email = el("pnEmail").value.trim(), password = el("pnPassword").value;
        el("pnError").textContent = "";
        if (!email || !password) { el("pnError").textContent = "E-posta ve şifrenizi yazın."; return; }
        busy(true);
        LzOtp.post("/Panel/SignIn", { email: email, password: password }).then(function (r) {
            busy(false);
            if (!r.success) { el("pnError").textContent = r.message; return; }
            if (r.redirectUrl) { location.href = r.redirectUrl; return; }
            LzOtp.open({
                icon: "fa-shield-halved",
                title: "Giriş kodu",
                subtitle: "6 haneli kod şu adrese gönderildi:",
                subtitleStrong: email,
                length: 6,
                autoSubmit: true,
                submitText: "Giriş yap",
                onSubmit: code => LzOtp.post("/Panel/ConfirmSignIn", { code: code, remember: el("pnRemember").checked })
                    .then(done("Giriş yapıldı", "Yönetim paneline geçebilirsiniz."))
            });
        });
    });

    // İlk şifre de unutulan şifre de aynı yoldan belirlenir
    el("pnForgot").addEventListener("click", function () {
        LzOtp.open({
            icon: "fa-envelope",
            title: "Şifre belirle",
            subtitle: "Yönetim paneline yetkili e-posta adresinizi yazın; 6 haneli kod gönderelim.",
            length: 0,
            fields: [{ name: "email", type: "email", placeholder: "E-posta", autocomplete: "email", value: el("pnEmail").value.trim() }],
            validate: v => /^\S+@\S+\.\S+$/.test(v.email.trim()) ? null : "Geçerli bir e-posta adresi yazın.",
            submitText: "Kod gönder",
            busyText: "Gönderiliyor…",
            onSubmit: (code, v) => LzOtp.post("/Panel/SendPasswordCode", { email: v.email.trim() })
                .then(r => r.success ? { success: true, next: passwordView(v.email.trim()) } : r)
        });
    });

    function passwordView(email) {
        return {
            icon: "fa-shield-halved",
            title: "Panel şifrenizi belirleyin",
            subtitle: "Bu adres yetkiliyse 6 haneli kod gönderildi:",
            subtitleStrong: email,
            length: 6,
            fields: [
                { name: "pass", type: "password", placeholder: "Yeni şifre (en az " + MIN_PASSWORD + " karakter)", autocomplete: "new-password" },
                { name: "pass2", type: "password", placeholder: "Yeni şifre (tekrar)", autocomplete: "new-password" }
            ],
            validate: v => v.pass.length < MIN_PASSWORD ? "Şifre en az " + MIN_PASSWORD + " karakter olmalı."
                : v.pass !== v.pass2 ? "Şifreler birbirini tutmuyor." : null,
            submitText: "Kaydet ve gir",
            onSubmit: (code, v) => LzOtp.post("/Panel/SetPassword", { code: code, newPassword: v.pass })
                .then(done("Şifreniz kaydedildi", "Yönetim paneline geçebilirsiniz.")),
            resend: { seconds: 60, onResend: () => LzOtp.post("/Panel/SendPasswordCode", { email: email }) }
        };
    }
})();
