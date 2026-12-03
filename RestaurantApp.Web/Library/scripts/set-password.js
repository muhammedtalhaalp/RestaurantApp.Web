// İlk girişte şifre belirleme (Views/Auth/SetPassword.cshtml). Sunucu: AuthController.SetInitialPassword
$(function () {
    $("#txtCurrentPassword").trigger("focus");

    $("#frmSetPassword").on("submit", function (e) {
        e.preventDefault();
        var current = $("#txtCurrentPassword").val();
        var pass = $("#txtNewPassword").val();
        var pass2 = $("#txtNewPassword2").val();

        if (!current || !pass) {
            Swal.fire("Eksik bilgi", "Geçici şifreyi ve yeni şifrenizi yazın.", "warning");
            return;
        }
        if (pass.length < 6) {
            Swal.fire("Şifre çok kısa", "Yeni şifre en az 6 karakter olmalıdır.", "warning");
            return;
        }
        if (pass !== pass2) {
            Swal.fire("Şifreler aynı değil", "Yeni şifreyi iki kez aynı yazın.", "warning");
            return;
        }

        var $btn = $("#btnSetPassword").prop("disabled", true);
        $.post("/Auth/SetInitialPassword", { currentPassword: current, newPassword: pass })
            .done(function (res) {
                if (res && res.success) {
                    Swal.fire({ icon: "success", title: "Şifreniz belirlendi", showConfirmButton: false, timer: 1400 })
                        .then(function () { window.location.href = res.redirectUrl || "/"; });
                } else {
                    Swal.fire("Kaydedilemedi", (res && res.message) || "Lütfen tekrar deneyin.", "error");
                    $btn.prop("disabled", false);
                }
            })
            .fail(function () {
                Swal.fire("Bağlantı hatası", "Sunucuya ulaşılamadı. Lütfen tekrar deneyin.", "error");
                $btn.prop("disabled", false);
            });
    });
});
