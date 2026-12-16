// ADİSYON İŞLEMLERİ: ikram, indirim ve "sebep seç" penceresi.
// Masa Kontrolü (table-control.js), Masa Yönetimi (table-management.js) ve Sipariş Takip sayfaları kullanır.
// Sunucu: TableController (MakeComplimentary, UndoComplimentary, ApplyDiscount, RemoveDiscount).
// İkram ve indirim düğmeleri yalnızca window.canDiscountBill true iken (Admin, Kasiyer) görünür.
var BillActions = (function () {
    "use strict";

    var state = { tableId: null, remaining: 0, discount: 0, reload: function () { } };

    function money(v) {
        return (Number(v) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
    }

    // Açık bir Bootstrap penceresinin üstünde yazı alanları çalışsın diye pencere onun içine açılır
    function target() { return document.querySelector(".modal.show") || "body"; }

    function reasonFields(reasons) {
        return '<select id="baReason" class="form-select" aria-label="Sebep"><option value="">Sebep seçin…</option>' +
            reasons.map(function (r) { return "<option>" + escapeHtml(r) + "</option>"; }).join("") + '<option value="*">Diğer…</option></select>' +
            '<input id="baOther" class="form-control mt-2 d-none" maxlength="200" placeholder="Sebebi yazın" aria-label="Sebep" autocomplete="off">';
    }

    function readReason() {
        var v = $("#baReason").val();
        return v === "*" ? $("#baOther").val().trim() : v;
    }

    // Sebep soran onay penceresi. opts: {title, text, confirm, reasons, extra (html), read (ek alanları okur; hata metni de dönebilir)}
    // Vazgeçilirse null, yoksa {reason, ...read()} ile biter.
    function ask(opts) {
        return Swal.fire({
            target: target(),
            title: opts.title,
            html: (opts.text ? '<p class="mb-3">' + escapeHtml(opts.text) + "</p>" : "") + '<div class="text-start">' + (opts.extra || "") + reasonFields(opts.reasons) + "</div>",
            showCancelButton: true,
            confirmButtonColor: "#4a154b",
            confirmButtonText: opts.confirm,
            cancelButtonText: "Vazgeç",
            didOpen: function (popup) {
                $(popup).on("change", "#baReason", function () {
                    $("#baOther").toggleClass("d-none", this.value !== "*");
                    if (this.value === "*") $("#baOther").trigger("focus");
                });
                if (opts.didOpen) opts.didOpen($(popup));
            },
            preConfirm: function () {
                var data = opts.read ? opts.read() : {};
                if (typeof data === "string") { Swal.showValidationMessage(data); return false; }
                data.reason = readReason();
                if (!data.reason) { Swal.showValidationMessage("Sebep seçin ya da yazın."); return false; }
                return data;
            }
        }).then(function (r) { return r.isConfirmed ? r.value : null; });
    }

    function send(url, data) {
        $.post(url, data).done(function (res) {
            if (!res.success) { Swal.fire({ target: target(), icon: "error", title: "Yapılamadı", text: res.message }); return; }
            Swal.fire({ toast: true, position: "top-end", icon: "success", title: res.message, showConfirmButton: false, timer: 1800 });
            state.reload();
        }).fail(function () { Swal.fire({ target: target(), icon: "error", title: "Hata", text: "Sunucuya ulaşılamadı." }); });
    }

    // ---------------------------------------------------------------- adisyon satırı

    // Ürün satırındaki ikram düğmesi (İade düğmesinin yanında)
    function button(item) {
        if (!window.canDiscountBill || item.isReturned || (item.paidQuantity || 0) > 0) return "";
        if (item.isComplimentary)
            return '<button type="button" class="btn btn-sm btn-outline-purple px-2 py-1 ba-undo" data-id="' + item.orderDetailId + '">İkramı geri al</button>';
        if (state.remaining <= 0) return "";
        return '<button type="button" class="btn btn-sm btn-outline-purple px-2 py-1 me-1 ba-comp" data-id="' + item.orderDetailId + '" data-qty="' + item.quantity + '" data-name="' + escapeHtml(item.productName) + '"><i class="fa-solid fa-gift me-1"></i>İkram</button>';
    }

    function badge(item) {
        return item.isComplimentary && !item.isReturned ? ' <span class="badge rounded-pill" style="background:#ecdff0;color:#4a154b">İkram</span>' : "";
    }

    // Adisyon her açıldığında çağrılır: kalan tutar, indirim satırı ve işlem sonrası yenileme
    function setBill(tableId, res, reload) {
        state.tableId = tableId;
        state.remaining = Number(res.remainingTotal) || 0;
        state.discount = Number(res.discountTotal) || 0;
        state.reload = reload;

        var html = "";
        if (state.discount > 0) {
            html += '<span class="fw-semibold"><i class="fa-solid fa-tag me-2 text-purple-main"></i>İndirim: −' + money(state.discount) + "</span>";
            if (window.canDiscountBill) html += '<button type="button" class="btn btn-sm btn-link text-danger p-0 ba-discount-remove">Kaldır</button>';
        }
        html += '<div class="d-flex gap-2 ms-auto">';
        if (window.canDiscountBill && state.remaining > 0)
            html += '<button type="button" class="btn btn-sm btn-outline-purple ba-discount"><i class="fa-solid fa-percent me-1"></i>İndirim yap</button>';
        if (LzReceipt.enabled("bill"))
            html += '<button type="button" class="btn btn-sm btn-outline-purple ba-print"><i class="fa-solid fa-print me-1"></i>Hesap fişi</button>';
        $("#billDiscount").html(html + "</div>").toggleClass("d-none", !/<button|İndirim/.test(html));
    }

    $(document).on("click", ".ba-comp", function () {
        var $b = $(this), id = $b.data("id"), qty = Number($b.data("qty"));
        ask({
            title: "İkram et",
            text: $b.data("name") + (qty > 1 ? "" : " hesaptan düşülecek."),
            confirm: "İkram et",
            reasons: ["Müşteri memnuniyeti", "Gecikme", "Doğum günü / kutlama", "Sürekli müşteri", "Personel"],
            extra: qty > 1 ? '<label class="form-label small fw-semibold" for="baQty">Kaç adedi ikram? (en çok ' + qty + ')</label><input id="baQty" type="number" class="form-control mb-3" min="1" max="' + qty + '" value="' + qty + '">' : "",
            read: function () {
                var n = qty > 1 ? Number($("#baQty").val()) : 1;
                return n >= 1 && n <= qty && n % 1 === 0 ? { quantity: n } : "1 ile " + qty + " arasında bir adet girin.";
            }
        }).then(function (d) { if (d) send("/Table/MakeComplimentary", { orderDetailId: id, quantity: d.quantity, reason: d.reason }); });
    });

    $(document).on("click", ".ba-undo", function () { send("/Table/UndoComplimentary", { orderDetailId: $(this).data("id") }); });
    $(document).on("click", ".ba-print", function () { LzReceipt.printTableBill(state.tableId); });
    $(document).on("click", ".ba-discount-remove", function () { send("/Table/RemoveDiscount", { tableId: state.tableId }); });

    $(document).on("click", ".ba-discount", function () {
        var amountOf = function () {
            var v = parseFloat($("#baValue").val()) || 0;
            return Math.round(($("#baPercent").is(":checked") ? state.remaining * v / 100 : v) * 100) / 100;
        };
        var preview = function () {
            var a = amountOf();
            $("#baPreview").html(a > 0 && a <= state.remaining
                ? "İndirim <b>" + money(a) + "</b> · müşteri <b>" + money(state.remaining - a) + "</b> ödeyecek"
                : "Kalan hesap " + money(state.remaining));
        };
        ask({
            title: "İndirim yap",
            confirm: "İndirimi uygula",
            reasons: ["Sürekli müşteri", "Müşteri memnuniyeti", "Tanıdık / personel", "Kampanya", "Küsurat yuvarlama"],
            extra: '<div class="d-flex gap-4 mb-2"><label><input type="radio" class="form-check-input me-1" name="baKind" id="baPercent" checked>Yüzde (%)</label>' +
                '<label><input type="radio" class="form-check-input me-1" name="baKind">Tutar (₺)</label></div>' +
                '<input id="baValue" type="number" min="0" step="0.01" inputmode="decimal" class="form-control" placeholder="Örn. 10" aria-label="İndirim">' +
                '<div id="baPreview" class="small my-2"></div>',
            didOpen: function ($p) { $p.on("input change", "#baValue, [name=baKind]", preview); preview(); $("#baValue").trigger("focus"); },
            read: function () {
                var a = amountOf();
                return a > 0 && a <= state.remaining + 0.001 ? { value: $("#baValue").val(), isPercent: $("#baPercent").is(":checked") } : "Kalan hesabı (" + money(state.remaining) + ") aşmayan bir indirim girin.";
            }
        }).then(function (d) { if (d) send("/Table/ApplyDiscount", { tableId: state.tableId, isPercent: d.isPercent, value: d.value, reason: d.reason }); });
    });

    // Sipariş Takip'te ürün azaltma/silme sebebi; vazgeçilirse null
    function askDeleteReason() {
        return ask({
            title: "Ürün siparişten düşülsün mü?",
            text: "1 adet azaltılacak. İşlem, adınızla kayda geçer.",
            confirm: "Düş",
            reasons: ["Yanlış girildi", "Müşteri vazgeçti", "Ürün kalmadı"]
        }).then(function (d) { return d && d.reason; });
    }

    // ---------------------------------------------------------------- para üstü

    // Nakit ödemede para üstü hesabı; yalnızca kasiyere yardımcıdır, kaydedilmez.
    // cashInput: pencerenin "Nakit" alanı. Alan değiştikçe showChange yeniden çağrılır.
    var change = { input: null, given: 0 };

    function changeBox(modalId, cashInput) {
        $("#" + modalId).on("show.bs.modal", function (e) {
            if (e.target.id !== modalId) return;
            change.input = cashInput;
            change.given = 0;
            if (!$("#baChange").length) $(this).find(".modal-body").append('<div id="baChange" class="ba-change"></div>');
            showChange();
        });
    }

    function showChange() {
        if (!change.input) return;
        var cash = Math.round((parseFloat($(change.input).val()) || 0) * 100) / 100;
        var $box = $("#baChange");
        if (change.cash !== cash) change.given = 0; // tutar değişti, verilen para yeniden seçilir
        change.cash = cash;
        if (cash <= 0) { $box.empty().hide(); return; }

        // Müşterinin verebileceği yuvarlak tutarlar (ör. 585 → 600, 700, 800, 1000)
        var notes = [];
        [10, 50, 100, 200, 500, 1000].forEach(function (n) {
            var v = Math.ceil(cash / n) * n;
            if (v > cash && notes.indexOf(v) < 0) notes.push(v);
        });
        $box.show().html('<label for="baGiven">Müşterinin verdiği nakit</label><div class="ba-change-row">' +
            '<input id="baGiven" type="number" min="0" step="0.01" inputmode="decimal" class="form-control" placeholder="Verilen tutar">' +
            notes.sort(function (a, b) { return a - b; }).slice(0, 4).map(function (v) { return '<button type="button" class="btn btn-outline-purple ba-note" data-v="' + v + '">' + v.toLocaleString("tr-TR") + " ₺</button>"; }).join("") +
            '</div><div id="baChangeResult" aria-live="polite"></div>');
        if (change.given) $("#baGiven").val(change.given);
        renderChange();
    }

    function renderChange() {
        var diff = Math.round((change.given - change.cash) * 100) / 100;
        $("#baChangeResult").toggleClass("is-short", change.given > 0 && diff < 0).html(!change.given ? ""
            : diff < 0 ? "Eksik <b>" + money(-diff) + "</b>" : diff === 0 ? "<span>Tam para, para üstü yok</span>" : "Para üstü <b>" + money(diff) + "</b>");
    }

    $(document).on("input", "#baGiven", function () { change.given = parseFloat(this.value) || 0; renderChange(); });
    $(document).on("click", ".ba-note", function () { change.given = Number($(this).data("v")); $("#baGiven").val(change.given); renderChange(); });

    return { changeBox: changeBox, showChange: showChange, button: button, badge: badge, setBill: setBill, askDeleteReason: askDeleteReason };
})();
