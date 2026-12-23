// FİŞ YAZICI sayfası (Views/Receipt/Index.cshtml): kullanılan fişler, yazıcılar, fiş bilgileri ve canlı önizleme.
(function () {
    "use strict";

    var FIELDS = { title: "#rcTitle", address: "#rcAddress", phone: "#rcPhone", footerNote: "#rcFooter" };
    var KINDS = [["bill", "Hesap"], ["delivery", "Paket"], ["kitchen", "Mutfak"]];
    var header = { title: "", address: "", phone: "", footerNote: "" };
    var tab = "bill", lines = [], previewTimer, previewNo = 0;
    var canManage = window.canManagePrinters === true;
    var shown = null;        // ekrandaki yazıcı listesi; değişmediyse yeniden çizilmez
    var waitingInstall = false;

    function error(title, res) {
        Swal.fire({ icon: "error", title: title, text: (res && res.message) || "Sunucuya ulaşılamadı.", confirmButtonColor: "#4a154b" });
    }

    // Başarılıysa done(res), değilse hata penceresi ve failed()
    function post(url, data, title, done, failed) {
        return $.post(url, data).done(function (res) {
            if (res && res.success) { done(res); return; }
            error(title, res);
            if (failed) failed();
        }).fail(function () { error(title); if (failed) failed(); });
    }

    // ---------------------------------------------------------------- önizleme

    function draw() {
        var paper = LzReceipt.device().paper, frame = document.getElementById("rcPreview");
        $("#rcPaper button").each(function () {
            var on = Number($(this).data("paper")) === paper;
            $(this).toggleClass("is-active", on).attr("aria-pressed", String(on));
        });
        frame.style.width = paper + "mm";
        frame.onload = function () { frame.style.height = Math.ceil(frame.contentDocument.body.getBoundingClientRect().height) + "px"; };
        frame.srcdoc = LzReceipt.html(lines, paper);
    }

    function preview(wait) {
        clearTimeout(previewTimer);
        previewTimer = setTimeout(function () {
            var no = ++previewNo;
            $.post("/Receipt/Sample", { kind: tab, title: header.title, address: header.address, phone: header.phone, footerNote: header.footerNote })
                .done(function (res) { if (no === previewNo && res.success) { lines = res.lines; draw(); } });
        }, wait || 0);
    }

    // ---------------------------------------------------------------- yazıcılar

    function stateHtml(p) {
        if (p.problem) return '<span class="rc-badge is-bad"><i class="fa-solid fa-triangle-exclamation me-1"></i>' + escapeHtml(p.problem) + (p.waiting ? " · " + p.waiting + " fiş bekliyor" : "") + "</span>";
        if (!p.bill && !p.delivery && !p.kitchen) return '<span class="rc-badge">Kullanılmıyor</span>';
        return '<span class="rc-badge is-ok"><i class="fa-solid fa-circle-check me-1"></i>Hazır</span>';
    }

    function printerHtml(p) {
        var off = canManage ? "" : " disabled";
        return '<div class="rc-printer" data-id="' + p.id + '">' +
            '<div class="rc-printer-head"><div><label class="visually-hidden" for="rcLabel' + p.id + '">Yazıcının adı</label>' +
            '<input type="text" class="form-control form-control-sm rc-label" id="rcLabel' + p.id + '" maxlength="40" value="' + escapeHtml(p.label) + '"' + off + " />" +
            "<small>" + escapeHtml(p.systemName) + "</small></div>" + stateHtml(p) + "</div>" +
            '<div class="rc-printer-body"><div class="rc-checks">' + KINDS.map(function (k) {
                return '<label><input type="checkbox" class="form-check-input" data-kind="' + k[0] + '"' + (p[k[0]] ? " checked" : "") + off + " />" + k[1] + "</label>";
            }).join("") + "</div>" +
            '<select class="form-select form-select-sm rc-width" aria-label="Kâğıt genişliği"' + off + '><option value="80"' + (p.paper === 80 ? " selected" : "") + '>80 mm</option><option value="58"' + (p.paper === 58 ? " selected" : "") + ">58 mm</option></select>" +
            '<button type="button" class="btn btn-sm btn-outline-purple rc-test"' + (p.problem ? " disabled" : "") + ">Deneme bas</button></div></div>";
    }

    function agentHtml(a) {
        return '<section class="rc-agent" data-id="' + a.id + '"><div class="rc-agent-head"><i class="fa-solid fa-desktop"></i><b>' + escapeHtml(a.computer) + "</b>" +
            '<span class="rc-badge ' + (a.online ? "is-ok" : "is-bad") + '">' + (a.online ? "Bağlı" : "Bağlı değil · son görülme " + escapeHtml(a.lastSeen)) + "</span>" +
            (canManage ? '<button type="button" class="btn btn-link p-0 rc-link ms-auto rc-remove">Kaldır</button>' : "") + "</div>" +
            (a.outdated && canManage ? '<p class="rc-hint mb-2">Programın yeni sürümü var. Program birkaç dakika içinde kendini günceller; güncellenmezse o bilgisayarda yeniden indirip açın, ayarlar korunur.</p>' : "") +
            (a.printers.length ? a.printers.map(printerHtml).join("")
                : '<p class="rc-hint mb-0">Bu bilgisayarda yazıcı bulunamadı. Yazıcıyı takıp Windows\'un tanımasını bekleyin, burada kendiliğinden görünür.</p>') + "</section>";
    }

    function installHtml(hasAgent, ready) {
        if (!canManage) return hasAgent ? "" : '<p class="rc-hint mb-0">Henüz yazıcı bağlanmamış. Yazıcıyı işletme yöneticisi bağlar.</p>';
        if (!ready) return '<p class="rc-hint mb-0">Yazıcı programı sunucuda bulunamadı.</p>';
        var button = '<button type="button" class="btn ' + (hasAgent ? "btn-outline-purple btn-sm" : "btn-purple") + '" id="rcDownload"><i class="fa-solid fa-download me-2"></i>' + (hasAgent ? "Başka bilgisayar ekle" : "Yazıcı programını indir") + "</button>";
        var manual = '<details class="rc-help"><summary>Program kod isterse</summary><p class="rc-hint mt-2 mb-2">İndirilen dosyanın adı değiştiyse program adres ve kod sorar.</p>' +
            '<button type="button" class="btn btn-sm btn-outline-purple" id="rcCode">Kod göster</button><span class="rc-codebox" id="rcCodeBox"></span></details>';
        if (hasAgent) return '<div class="mt-3">' + button + manual + "</div>";
        return '<p class="rc-hint">Program, yazıcının bağlı olduğu Windows bilgisayara bir kez kurulur. Sonra fişler pencere açılmadan basılır; tarayıcı kapalıyken de mutfak fişi çıkar.</p>' +
            '<ol class="rc-steps"><li>Bu sayfayı yazıcının bağlı olduğu bilgisayarda açın.</li><li>Programı indirip çift tıklayın. Windows uyarı gösterirse <b>Ek bilgi</b>, sonra <b>Yine de çalıştır</b> deyin.</li><li>Yazıcı bu listede kendiliğinden görünür.</li></ol>' + button + manual +
            '<div class="rc-state d-none" id="rcWaiting"><i class="fa-solid fa-spinner fa-spin me-2"></i>Programın bağlanması bekleniyor…</div>';
    }

    function renderPrinters(res) {
        var kinds = window.receiptKinds || {};
        var all = [].concat.apply([], res.agents.map(function (a) { return a.printers; }));
        // Açık olup hiçbir yazıcıya verilmemiş fiş kendiliğinden çıkmaz
        var missing = all.length ? KINDS.filter(function (k) { return kinds[k[0]] !== false && !all.some(function (p) { return p[k[0]]; }); }).map(function (k) { return k[1]; }) : [];
        $("#rcPrinters").html(
            (all.length ? '<p class="rc-hint">Her yazıcının hangi fişleri basacağını işaretleyin. Örneğin mutfaktaki yalnız Mutfak, kasadaki Hesap ve Paket.</p>' : "") +
            (missing.length ? '<div class="rc-warn"><i class="fa-solid fa-circle-info me-2"></i>Yazıcısı seçilmemiş fiş: ' + missing.join(", ") + "</div>" : "") +
            res.agents.map(agentHtml).join("") + installHtml(res.agents.length > 0, res.programReady));
        if (waitingInstall && !res.agents.length) $("#rcWaiting").removeClass("d-none");
    }

    function loadPrinters(force) {
        return $.ajax({ url: "/Receipt/GetPrinters", cache: false }).done(function (res) {
            if (!res.success) { if (force) $("#rcPrinters").html('<p class="rc-hint mb-0">' + escapeHtml(res.message) + "</p>"); return; }
            var text = JSON.stringify(res);
            if (!force && (text === shown || $("#rcPrinters").find("input[type=text]:focus, select:focus").length)) return; // yazarken alan silinmesin
            shown = text;
            var open = $("#rcPrinters details").prop("open"), code = $("#rcCodeBox").html();
            renderPrinters(res);
            if (open) { $("#rcPrinters details").prop("open", true); $("#rcCodeBox").html(code); }
        });
    }

    function savePrinter($p) {
        var data = { printerId: $p.data("id"), label: $p.find(".rc-label").val().trim(), paper: $p.find(".rc-width").val() };
        KINDS.forEach(function (k) { data[k[0]] = $p.find("[data-kind=" + k[0] + "]").prop("checked"); });
        var reload = function () { loadPrinters(true); };
        post("/Receipt/SavePrinter", data, "Yazıcı kaydedilemedi", function (res) { LzReceipt.toast("success", res.message); reload(); }, reload);
    }

    // ---------------------------------------------------------------- olaylar

    $(function () {
        $.ajax({ url: "/Receipt/GetSettings", cache: false }).done(function (res) {
            if (!res.success) { error("Fiş bilgileri yüklenemedi", res); return; }
            header = res.data;
            window.receiptKinds = res.data.kinds;
            Object.keys(FIELDS).forEach(function (k) { $(FIELDS[k]).val(header[k] || ""); });
            $("#rcKinds input").each(function () { $(this).prop({ checked: res.data.kinds[$(this).data("kind")], disabled: false }); });
        }).fail(function () { error("Fiş bilgileri yüklenemedi"); }).always(function () { preview(); loadPrinters(true); });

        setInterval(function () { if (!document.hidden) loadPrinters(false); }, 4000);

        $("#rcKinds").on("change", "input", function () {
            var kinds = {}, input = this;
            $("#rcKinds input").each(function () { kinds[$(this).data("kind")] = this.checked; });
            post("/Receipt/SaveKinds", kinds, "Ayar kaydedilemedi", function () {
                window.receiptKinds = kinds;
                LzReceipt.toast("success", "Kaydedildi");
                loadPrinters(true);
            }, function () { input.checked = !input.checked; });
        });

        $("#rcForm").on("input", "input", function () {
            Object.keys(FIELDS).forEach(function (k) { header[k] = $(FIELDS[k]).val().trim(); });
            preview(300);
        }).on("submit", function (e) {
            e.preventDefault();
            $("#rcSave").prop("disabled", true);
            post("/Receipt/SaveSettings", { title: header.title, address: header.address, phone: header.phone, footerNote: header.footerNote }, "Kaydedilemedi", function (res) {
                header = res.data;
                $(FIELDS.title).val(header.title || "");
                preview();
                LzReceipt.toast("success", res.message);
            }).always(function () { $("#rcSave").prop("disabled", false); });
        });

        $("#rcTabs").on("click", "button", function () {
            tab = $(this).data("tab");
            $("#rcTabs button").removeClass("is-active").attr("aria-pressed", "false");
            $(this).addClass("is-active").attr("aria-pressed", "true");
            preview();
        });
        $("#rcPaper").on("click", "button", function () { LzReceipt.saveDevice({ paper: Number($(this).data("paper")) }); draw(); });
        $("#rcTest").on("click", function () { if (lines.length) LzReceipt.print(lines); });

        $("#rcPrinters").on("change", ".rc-printer input, .rc-printer select", function () { savePrinter($(this).closest(".rc-printer")); })
            .on("click", ".rc-test", function () {
                post("/Receipt/TestPrint", { printerId: $(this).closest(".rc-printer").data("id") }, "Deneme fişi basılamadı", function (res) {
                    LzReceipt.toast("success", "Deneme fişi " + res.printer + " yazıcısına gönderildi");
                    LzReceipt.watch(res.jobId, res.printer);
                });
            })
            .on("click", ".rc-remove", function () {
                var $agent = $(this).closest(".rc-agent");
                Swal.fire({
                    icon: "warning", title: "Bilgisayar kaldırılsın mı?", text: $agent.find(".rc-agent-head b").text() + " bilgisayarındaki yazıcılar artık fiş basmaz. Yeniden bağlamak için programı tekrar indirmeniz gerekir.",
                    showCancelButton: true, confirmButtonText: "Kaldır", cancelButtonText: "Vazgeç", confirmButtonColor: "#b42318"
                }).then(function (r) {
                    if (r.isConfirmed) post("/Receipt/DeleteAgent", { agentId: $agent.data("id") }, "Kaldırılamadı", function () { loadPrinters(true); });
                });
            })
            .on("click", "#rcDownload", function () {
                waitingInstall = true;
                $("#rcWaiting").removeClass("d-none");
                location.href = "/Receipt/DownloadAgent";
            })
            .on("click", "#rcCode", function () {
                post("/Receipt/NewPairingCode", {}, "Kod alınamadı", function (res) {
                    $("#rcCodeBox").html("Adres: <b>" + escapeHtml(location.origin) + "</b><br>Kod: <b>" + escapeHtml(res.code) + "</b> (" + res.minutes + " dakika geçerli, bir kez kullanılır)");
                });
            });
    });
})();
