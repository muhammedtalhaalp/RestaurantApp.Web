// QR MENÜ (Views/Admin/QrMenu.cshtml): restoranın logosu ve bütün masalarda kullanılan tek menü QR'ı.
// Veri: /Admin/GetQrCode. Müşteri tarafı sayfa: Views/Menu/Index.cshtml (qr-menu.js).

var qrData = null;

$(document).ready(function () {
    loadQr();

    $("#btnLogoPick").on("click", function () { $("#logoFile").val("").trigger("click"); });
    $("#logoFile").on("change", function () { if (this.files[0]) saveLogo(this.files[0]); });
    $("#btnLogoRemove").on("click", function () {
        Swal.fire({ title: "Logo kaldırılsın mı?", text: "QR menüde yalnızca restoran adı görünür.", icon: "question", showCancelButton: true, confirmButtonText: "Kaldır", cancelButtonText: "Vazgeç" })
            .then(function (r) { if (r.isConfirmed) saveLogo(null); });
    });

    $("#btnCopyGeneral").on("click", function () { copyText(qrData.menuUrl); });
    $("#btnDownloadGeneral").on("click", function () {
        downloadQr(qrData.qrImageUrl, safeFileName(qrData.companyName) + "-menu-qr.png");
    });
    $("#btnPrintGeneral").on("click", function () {
        var count = Math.min(200, Math.max(1, Math.floor(Number($("#printCount").val())) || 1));
        $("#printCount").val(count);
        printLabels(count);
    });
});

function loadQr() {
    $.get("/Admin/GetQrCode", function (res) {
        if (!res || !res.success) {
            Swal.fire("Hata", (res && res.message) || "QR kodu yüklenemedi.", "error");
            return;
        }
        qrData = res.data;

        renderLogo();
        $("#generalQr").attr("src", qrData.qrImageUrl).on("load", function () {
            $("#generalQrLoading").addClass("d-none");
            $(this).removeClass("d-none");
        });
        $("#generalUrl").text(qrData.menuUrl).attr("title", qrData.menuUrl);
        $("#btnPreviewMenu").attr("href", qrData.menuUrl);
        $("#printCount").val(Math.max(1, qrData.tableCount));
    });
}

function renderLogo() {
    var url = qrData.logoUrl;
    $("#logoFrame").html(url ? `<img src="${escapeHtml(url)}" alt="Restoran logosu">` : '<i class="fa-regular fa-image"></i><small>Logo yok</small>');
    $("#btnLogoPick span").text(url ? "Logoyu Değiştir" : "Logo Yükle");
    $("#btnLogoRemove").toggleClass("d-none", !url);
}

// file = null: logoyu kaldırır
function saveLogo(file) {
    var form = new FormData();
    if (file) form.append("imageFile", file);
    $("#btnLogoPick, #btnLogoRemove").prop("disabled", true);
    if (file) $("#btnLogoPick span").text("Yükleniyor…");
    $.ajax({ url: "/Admin/SaveLogo", type: "POST", data: form, processData: false, contentType: false }).done(function (res) {
        if (!res.success) { Swal.fire("Hata", res.message, "error"); return; }
        qrData.logoUrl = res.logoUrl;
    }).fail(function () {
        Swal.fire("Hata", "Logo kaydedilemedi. Resim 5 MB'tan büyük olabilir.", "error");
    }).always(function () {
        $("#btnLogoPick, #btnLogoRemove").prop("disabled", false);
        renderLogo();
    });
}

// Yazdırma: her etiket logo, restoran adı, QR ve karekodla bilgilendirme notundan (Etiketleme Kılavuzu 41.4) oluşur;
// görseller yüklenince yazdırma penceresi açılır
function printLabels(count) {
    var win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
        Swal.fire("Açılır pencere engellendi", "Yazdırmak için tarayıcınızda bu site için açılır pencerelere izin verin.", "warning");
        return;
    }

    var label = `<div class="label">
                    ${qrData.logoUrl ? `<img class="logo" src="${location.origin + escapeHtml(qrData.logoUrl)}" alt="">` : ""}
                    <div class="brand">${escapeHtml(qrData.companyName)}</div>
                    <img src="${qrData.qrImageUrl}" alt="">
                    <div class="title">Menü</div>
                    <div class="hint">Menü için telefonunuzla okutun</div>
                    <div class="note">İçindekiler ve alerjen bilgisine karekodla ulaşabilirsiniz. Karekod okutacak cihazınız yoksa personelimizden isteyebilirsiniz.</div>
                </div>`;

    win.document.write(`<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>QR Etiketi</title>
        <style>
            @page { size: A4; margin: 12mm; }
            body { font-family: "Segoe UI", Arial, sans-serif; margin: 0; }
            .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8mm; }
            .label { border: 1.5px dashed #b9a6bf; border-radius: 10px; padding: 6mm 4mm; text-align: center; page-break-inside: avoid; }
            .brand { font-size: 11pt; font-weight: 700; color: #4a154b; letter-spacing: .04em; text-transform: uppercase; }
            img { width: 42mm; height: 42mm; margin: 3mm auto; display: block; }
            img.logo { width: auto; height: auto; max-width: 42mm; max-height: 18mm; margin: 0 auto 2mm; }
            .title { font-size: 16pt; font-weight: 800; }
            .hint { font-size: 9pt; color: #6b6475; margin-top: 1mm; }
            .note { font-size: 7.5pt; line-height: 1.3; color: #3d3645; margin-top: 2mm; }
        </style></head><body><div class="grid">${label.repeat(count)}</div></body></html>`);
    win.document.close();

    var images = Array.prototype.slice.call(win.document.images);
    Promise.all(images.map(function (img) {
        return img.complete ? Promise.resolve() : new Promise(function (r) { img.onload = img.onerror = r; });
    })).then(function () {
        win.focus();
        win.print();
    });
}

// QR görseli başka bir alan adında olduğu için önce indirilip dosya olarak kaydedilir
function downloadQr(url, fileName) {
    fetch(url).then(function (r) {
        if (!r.ok) throw new Error();
        return r.blob();
    }).then(function (blob) {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }).catch(function () {
        window.open(url, "_blank");   // indirilemezse yeni sekmede açılır; sağ tık → farklı kaydet
    });
}

function copyText(text) {
    navigator.clipboard.writeText(text).then(function () {
        Swal.fire({ toast: true, position: "top-end", icon: "success", title: "Bağlantı kopyalandı", timer: 1800, showConfirmButton: false });
    }, function () {
        Swal.fire("Bağlantı", text, "info");
    });
}

function safeFileName(text) {
    return (text || "menu").toString().trim().replace(/[^\wçğıöşüÇĞİÖŞÜ-]+/g, "-");
}

