$(document).ready(function () {
    loadUserProfile();

    // 1. Profil Bilgilerini Kaydet
    $("#formProfileSettings").on("submit", function (e) {
        e.preventDefault();
        saveProfileInfo();
    });

    // 2. Şifre Değiştir: e-postaya kod gönderilir, doğrulama penceresi açılır (Library/scripts/lz-otp.js)
    $("#btnOpenOtpModal").on("click", function () {
        startPasswordChange();
    });
});

// ŞİFRE DEĞİŞTİRME: kod gönder → 4 haneli kodu doğrula (animasyon) → yeni şifre → güncellendi
function startPasswordChange() {
    var $btn = $("#btnOpenOtpModal");
    var original = $btn.html();
    $btn.prop("disabled", true).html('<i class="fa-solid fa-spinner fa-spin me-1"></i>Kod gönderiliyor...');

    LzOtp.post("/Auth/SendPasswordResetCode", {}).then(function (r) {
        $btn.prop("disabled", false).html(original);
        if (!r.success) {
            Swal.fire("Hata", r.message || "Kod gönderilemedi.", "error");
            return;
        }
        LzOtp.open(passwordCodeView());
    });
}

function passwordCodeView() {
    var email = ($("#txtEmail").val() || "").trim();
    return {
        icon: "fa-lock",
        title: "Kimlik doğrulama",
        subtitle: "4 haneli güvenlik kodunu e-postanıza gönderdik" + (email ? ":" : "."),
        subtitleStrong: email || null,
        length: 4,
        autoSubmit: true,
        submitText: "Kodu doğrula",
        onSubmit: function (code) {
            return LzOtp.post("/Auth/VerifyOtpCode", { code: code }).then(function (r) {
                if (!r.success) return r;
                return {
                    success: true,
                    successTitle: "Kod doğrulandı",
                    successText: "Şimdi yeni şifrenizi belirleyin.",
                    continueText: "Devam et",
                    onContinue: function (dialog) { dialog.setView(newPasswordView()); }
                };
            });
        },
        resend: {
            seconds: 60,
            onResend: function () { return LzOtp.post("/Auth/SendPasswordResetCode", {}); }
        }
    };
}

function newPasswordView() {
    return {
        icon: "fa-key",
        title: "Yeni şifre belirle",
        subtitle: "Doğrulama tamam. Yeni şifreniz en az 6 karakter olmalı.",
        length: 0,
        fields: [
            { name: "pass", type: "password", placeholder: "Yeni şifre", autocomplete: "new-password" },
            { name: "pass2", type: "password", placeholder: "Yeni şifre (tekrar)", autocomplete: "new-password" }
        ],
        validate: function (v) {
            if (v.pass.length < 6) return "Yeni şifre en az 6 karakter olmalı.";
            if (v.pass !== v.pass2) return "Şifreler birbirini tutmuyor.";
            return null;
        },
        submitText: "Şifreyi güncelle",
        busyText: "Güncelleniyor…",
        onSubmit: function (code, v) {
            return LzOtp.post("/Auth/ConfirmNewPassword", { newPassword: v.pass }).then(function (r) {
                if (!r.success) return r;
                return {
                    success: true,
                    successTitle: "Şifreniz güncellendi",
                    successText: "Bir sonraki girişte yeni şifrenizi kullanın.",
                    continueText: "Tamam"
                };
            });
        }
    };
}

// Rol başına kısa yetki özeti (yalnız bilgi; asıl yetki sunucuda JwtAuthorize ile denetlenir)
var ROLE_PERMS = {
    "Admin": { title: "Yönetici", items: [
        ["fa-chart-line", "Raporlar, ciro ve satış tahmini"],
        ["fa-utensils", "Menü, masa ve kroki yönetimi"],
        ["fa-users", "Personel ve hesap yönetimi"],
        ["fa-calculator", "Maliyet hesaplama ve gün sonu"]] },
    "Kasiyer": { title: "Kasa ve ödeme", items: [
        ["fa-cash-register", "Sipariş alma ve ödeme"],
        ["fa-motorcycle", "Paket servis ve kurye takibi"],
        ["fa-calendar-check", "Gün sonu ve kasa sayımı"]] },
    "Garson": { title: "Salon ve servis", items: [
        ["fa-chair", "Masalar ve sipariş alma"],
        ["fa-bell-concierge", "Hazır siparişleri servis etme"]] },
    "Mutfak Şefi": { title: "Mutfak yönetimi", items: [
        ["fa-fire-burner", "Mutfak ekranı ve sipariş hazırlama"],
        ["fa-book-open", "Ürün reçeteleri ve mutfak performansı"],
        ["fa-shield-virus", "Hijyen ihlal kayıtlarını yönetme"]] },
    "Mutfak": { title: "Mutfak", items: [
        ["fa-fire-burner", "Mutfak ekranı ve sipariş hazırlama"],
        ["fa-book-open", "Ürün reçeteleri ve mutfak performansı"]] },
    "Kurye": { title: "Teslimat", items: [
        ["fa-route", "Size atanan teslimatlar"],
        ["fa-money-bill-wave", "Kapıda tahsilat"]] }
};

var profileOriginal = { fullName: "", email: "" };

function profileInitials(name) {
    var parts = (name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "";
    var first = parts[0].charAt(0);
    var last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : "";
    return (first + last).toLocaleUpperCase("tr-TR");
}

function renderProfileHeader(fullName) {
    $("#lblProfileName").text(fullName || "-");
    var initials = profileInitials(fullName);
    if (initials) $("#profileAvatar").text(initials);
}

function renderRolePerms(role) {
    var info = ROLE_PERMS[role] || { title: role || "-", items: [] };
    $("#lblRoleTitle").text(info.title);
    var $list = $("#listRolePerms").empty();
    info.items.forEach(function (it) {
        $("<li>").append($("<i>").addClass("fa-solid " + it[0])).append($("<span>").text(it[1])).appendTo($list);
    });
    if (!info.items.length) $("<li>").append($("<span>").text("Yetkileriniz yöneticiniz tarafından belirlenir.")).appendTo($list);
}

function formatMemberSince(iso) {
    if (!iso) return "";
    var d = new Date(iso + "T00:00:00");
    if (isNaN(d.getTime())) return "";
    return "Üyelik: " + d.toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
}

// Formda kaydedilmemiş değişiklik var mı: düğmeyi ve durum yazısını günceller
function updateFormState() {
    var dirty = $("#txtFullName").val().trim() !== profileOriginal.fullName ||
                $("#txtEmail").val().trim() !== profileOriginal.email;
    $("#btnSaveProfile").prop("disabled", !dirty);
    $("#btnResetProfile").toggleClass("d-none", !dirty);
    $("#lblFormState").toggleClass("is-dirty", dirty).html(dirty
        ? '<i class="fa-solid fa-circle-exclamation"></i>Kaydedilmemiş değişiklik var'
        : '<i class="fa-regular fa-circle-check"></i>Bilgileriniz güncel');
}

$(function () {
    $("#txtFullName, #txtEmail").on("input", updateFormState);
    $("#btnResetProfile").on("click", function () {
        $("#txtFullName").val(profileOriginal.fullName);
        $("#txtEmail").val(profileOriginal.email);
        updateFormState();
    });
});

// Kullanıcı Bilgilerini Çekme
function loadUserProfile() {
    $.ajax({
        url: "/Auth/GetUserProfile",
        type: "GET",
        success: function (response) {
            if (response.success && response.data) {
                var user = response.data;
                profileOriginal = { fullName: (user.fullName || "").trim(), email: (user.email || "").trim() };
                $("#txtFullName").val(user.fullName);
                $("#txtCompanyName").val(user.companyName);
                $("#txtEmail").val(user.email);
                $("#txtRole").val(user.role);

                renderProfileHeader(user.fullName);
                $("#lblProfileRoleBadge span").text(user.role || "-");
                $("#lblProfileCompany").text(user.companyName || "LezzetPOS");
                $("#lblProfileEmail").text(user.email || "-");
                $("#lblMemberSince").text(formatMemberSince(user.memberSince));
                renderRolePerms(user.role);
                updateFormState();

                // Rol bilgisi localStorage'a yazılır ki Layout doğru sidebar'ı çizebilsin
                if (user.role) {
                    localStorage.setItem("Role", user.role);
                }
            } else {
                $("#lblProfileName").text("Profil yüklenemedi");
            }
        },
        error: function () {
            $("#lblProfileName").text("Profil yüklenemedi");
        }
    });
}

// Profil Ad/E-posta Güncelleme
function saveProfileInfo() {
    var fullName = $("#txtFullName").val().trim();
    var email = $("#txtEmail").val().trim();

    if (!fullName || !email) {
        Swal.fire("Eksik bilgi", "Ad Soyad ve e-posta boş bırakılamaz.", "warning");
        return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        Swal.fire("Geçersiz e-posta", "Lütfen geçerli bir e-posta adresi yazın.", "warning");
        return;
    }

    var saveHtml = '<i class="fa-solid fa-check me-1"></i>Değişiklikleri Kaydet';
    var $btn = $("#btnSaveProfile");
    $btn.prop("disabled", true).html('<i class="fa-solid fa-spinner fa-spin me-1"></i>Kaydediliyor...');

    $.ajax({
        url: "/Auth/UpdateUserProfile",
        type: "POST",
        data: { FullName: fullName, Email: email },
        success: function (response) {
            $btn.html(saveHtml);
            if (response.success) {
                profileOriginal = { fullName: response.fullName, email: email };
                $("#txtFullName").val(response.fullName);
                renderProfileHeader(response.fullName);
                $("#lblProfileEmail").text(email);
                $("#lblFullName").text(response.fullName);
                localStorage.setItem("FullName", response.fullName);
                updateFormState();
                Swal.fire({ icon: "success", title: "Kaydedildi", text: response.message, timer: 1800, showConfirmButton: false });
            } else {
                updateFormState();
                Swal.fire("Hata", response.message, "error");
            }
        },
        error: function () {
            $btn.html(saveHtml);
            updateFormState();
            Swal.fire("Hata", "Güncelleme hatası.", "error");
        }
    });
}
