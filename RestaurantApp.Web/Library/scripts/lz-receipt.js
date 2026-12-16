// FİŞ YAZDIRMA: hesap, paket ve mutfak fişi. _Layout bütün sayfalarda yükler (kurye hariç).
// Fişin satırları sunucudan gelir (Helpers/ReceiptLayout). Yazıcı programı bağlıysa fiş ona gönderilir ve penceresiz basılır;
// değilse burada çizilip tarayıcının yazdırma penceresiyle basılır. Satır türleri yazıcı programındaki çizici ile aynıdır.
var LzReceipt = (function () {
    "use strict";

    var DEVICE_KEY = "lzReceiptDevice";

    // ---------------------------------------------------------------- cihaz ayarı

    // paper: tarayıcıdan yazdırırken kâğıt genişliği. printers: birden çok yazıcı varsa bu cihazın fiş başına seçtiği yazıcı.
    function device() {
        var d = {};
        try { d = JSON.parse(localStorage.getItem(DEVICE_KEY)) || {}; } catch (e) { /* bozuk kayıt: varsayılanlar */ }
        return { paper: d.paper === 58 ? 58 : 80, printers: d.printers || {} };
    }

    function saveDevice(changes) {
        localStorage.setItem(DEVICE_KEY, JSON.stringify(Object.assign(device(), changes)));
    }

    // Çıkışta tarayıcı kayıtları temizlenir; yazıcı ayarı bilgisayara ait olduğu için kalır
    function clearStorageKeepDevice() {
        var d = localStorage.getItem(DEVICE_KEY);
        localStorage.clear();
        if (d) localStorage.setItem(DEVICE_KEY, d);
    }

    // İşletme bu fişi kullanıyor mu? (Fiş Yazıcı sayfası; _Layout'ta window.receiptKinds)
    function enabled(kind) {
        return !window.receiptKinds || window.receiptKinds[kind] !== false;
    }

    // ---------------------------------------------------------------- görünüm

    // Termal yazıcı yalnız siyah basar: gri ve renk kullanılmaz. Kenarlarda yazıcının basamadığı pay bırakılır.
    function css(paper) {
        var small = paper === 58;
        return "*{box-sizing:border-box;margin:0;padding:0}" +
            "body{width:" + paper + "mm;padding:3mm " + (small ? 5 : 4) + "mm 6mm;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif;font-size:" + (small ? 11 : 12.5) + "px;line-height:1.35;overflow-wrap:anywhere}" +
            ".title,.center,.kind,.small,.boxc,.flag,.place{text-align:center}" +
            ".title{font-size:" + (small ? 16 : 20) + "px;font-weight:700;line-height:1.2}" +
            ".kind{font-weight:700;letter-spacing:.5px;margin-top:2mm}.strong{font-weight:700}" +
            "hr{border:0;border-top:1px dashed #000;margin:2mm 0}" +
            ".row,.head,.item,.total{display:flex;justify-content:space-between;gap:2mm}.row>b,.head>b,.item>b,.total>b{white-space:nowrap;text-align:right;font-weight:inherit}" +
            ".head>span{font-weight:700}.item{margin:.8mm 0}" +
            ".total{font-size:" + (small ? 15 : 18) + "px;font-weight:700;margin-top:1mm}" +
            ".box,.boxc{border:2px solid #000;padding:1.5mm 2mm;margin:2mm 0;font-weight:700}" +
            ".flag{background:#000;color:#fff;font-weight:700;font-size:" + (small ? 13 : 16) + "px;padding:1.2mm;margin:1.5mm 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
            ".place{font-size:" + (small ? 22 : 28) + "px;font-weight:700;line-height:1.15}" +
            ".kitem{display:flex;gap:3mm;font-size:" + (small ? 16 : 20) + "px;font-weight:700;line-height:1.25;padding:1.5mm 0;border-bottom:1px dashed #000}" +
            ".kitem>span:first-child{min-width:" + (small ? 7 : 9) + "mm}.small{font-size:" + (small ? 10 : 11) + "px}";
    }

    function lineHtml(l) {
        if (l.t === "hr") return "<hr>";
        var cls = String(l.t).replace(/[^a-z]/g, "");
        if (l.t === "kitem") return '<div class="kitem"><span>' + escapeHtml(l.a) + "</span><span>" + escapeHtml(l.b) + "</span></div>";
        if (l.b != null) return '<div class="' + cls + '"><span>' + escapeHtml(l.a) + "</span><b>" + escapeHtml(l.b) + "</b></div>";
        return '<div class="' + cls + '">' + escapeHtml(l.a) + "</div>";
    }

    // Önizleme de tarayıcıdan yazdırma da aynı çıktıyı kullanır
    function html(lines, paper) {
        return '<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Fiş</title><style>' + css(paper) + "</style></head><body>" +
            lines.map(lineHtml).join("") + "</body></html>";
    }

    // ---------------------------------------------------------------- tarayıcıdan yazdırma

    var printing = Promise.resolve(); // fişler sırayla basılır

    function print(lines) {
        printing = printing.catch(function () { }).then(function () { return printNow(lines); });
        return printing;
    }

    function printNow(lines) {
        return new Promise(function (resolve) {
            var paper = device().paper;
            var frame = document.createElement("iframe");
            frame.setAttribute("aria-hidden", "true");
            frame.tabIndex = -1;
            frame.style.cssText = "position:fixed;left:-9999px;top:0;width:" + paper + "mm;height:10px;border:0";
            document.body.appendChild(frame);

            var doc = frame.contentDocument;
            doc.open();
            doc.write(html(lines, paper));
            doc.close();

            // Kâğıt, fişin boyu kadar ilerler: sayfa yüksekliği içerikten ölçülür
            var height = Math.max(40, Math.ceil(doc.body.getBoundingClientRect().height * 25.4 / 96) + 2);
            var page = doc.createElement("style");
            page.textContent = "@page{size:" + paper + "mm " + height + "mm;margin:0}";
            doc.head.appendChild(page);

            setTimeout(function () {
                try {
                    frame.contentWindow.focus();
                    frame.contentWindow.print(); // yazdırma penceresi kapanana kadar bekler
                } finally {
                    setTimeout(resolve, 400);
                    setTimeout(function () { frame.remove(); }, 20000); // yazıcıya giderken belge silinmesin
                }
            }, 60);
        });
    }

    // ---------------------------------------------------------------- fişi iste

    function swal(options) {
        return Swal.fire(Object.assign({ target: document.querySelector(".modal.show") || "body", confirmButtonColor: "#4a154b" }, options));
    }

    function toast(icon, title, ms) {
        Swal.fire({ toast: true, position: "top-end", icon: icon, title: title, showConfirmButton: false, timer: ms || 2200 });
    }

    function fail(message) {
        swal({ icon: "error", title: "Fiş yazdırılamadı", text: message || "Sunucuya ulaşılamadı." });
    }

    // Sıraya konan fiş birkaç saniye içinde basılmadıysa haber verir
    function watch(jobId, printer) {
        setTimeout(function () {
            $.ajax({ url: "/Receipt/JobStatus", data: { jobId: jobId }, cache: false }).done(function (res) {
                if (res && res.success && !res.printed)
                    toast("warning", printer + " yazıcısı fişi henüz basmadı. Kâğıdını ve kablosunu kontrol edin.", 6000);
            });
        }, 10000);
    }

    function request(kind, params) {
        var data = Object.assign({ kind: kind, printerId: device().printers[kind] }, params);
        $.post("/Receipt/Print", data).done(function (res) {
            if (!res || !res.success) { fail(res && res.message); return; }
            if (res.lines) { print(res.lines); return; }
            if (res.choose) { choose(kind, params, res.choose); return; }
            if (res.unreachable) {
                swal({
                    icon: "warning", title: res.unreachable + " yazıcısına ulaşılamıyor", text: res.problem + ". Fiş bu cihazın yazdırma penceresinden basılsın mı?",
                    showCancelButton: true, confirmButtonText: "Bu cihazdan yazdır", cancelButtonText: "Vazgeç"
                }).then(function (r) { if (r.isConfirmed) request(kind, Object.assign({}, params, { browser: true })); });
                return;
            }
            toast("success", "Fiş " + res.printer + " yazıcısına gönderildi");
            watch(res.jobId, res.printer);
        }).fail(function () { fail(); });
    }

    // Birden çok hesap/paket yazıcısı varsa bir kez sorulur, seçim bu cihazda kalır
    function choose(kind, params, printers) {
        var options = {};
        printers.forEach(function (p) { options["p" + p.id] = p.label; });
        swal({
            title: "Hangi yazıcıdan basılsın?", text: "Bu cihaz bundan sonra hep seçtiğiniz yazıcıyı kullanır.", input: "select", inputOptions: options,
            showCancelButton: true, confirmButtonText: "Yazdır", cancelButtonText: "Vazgeç"
        }).then(function (r) {
            if (!r.isConfirmed) return;
            var chosen = Object.assign({}, device().printers);
            chosen[kind] = Number(r.value.slice(1));
            saveDevice({ printers: chosen });
            request(kind, params);
        });
    }

    return {
        device: device,
        saveDevice: saveDevice,
        clearStorageKeepDevice: clearStorageKeepDevice,
        enabled: enabled,
        html: html,
        print: print,
        watch: watch,
        toast: toast,
        printTableBill: function (tableId) { request("bill", { tableId: tableId }); },
        printDelivery: function (orderId) { request("delivery", { orderId: orderId }); },
        printKitchen: function (orderId) { request("kitchen", { orderId: orderId }); }
    };
})();
