// ALERJENLER (Menü Yönetimi penceresi). Sunucu: AdminController.GetAllergens / SaveAllergens.
// Öneriler reçetedeki malzemelerden gelir; yalnızca yöneticinin onayladığı bilgi QR menüde görünür.
(function () {
    "use strict";

    var all = [], products = [];
    var label = {};

    window.openAllergenModal = function () {
        $("#allergenList").html(lzLoader("Ürünler yükleniyor…", true));
        bootstrap.Modal.getOrCreateInstance(document.getElementById("allergenModal")).show();
        $.getJSON("/Admin/GetAllergens").done(function (res) {
            all = res.all;
            all.forEach(function (a) { label[a.key] = a.label; });
            products = res.data.map(function (p) {
                // Onaylanmamış üründe öneriler seçili gelir; kullanıcı düzeltip onaylar
                p.selected = p.isChecked ? p.allergens.slice() : p.suggested.slice();
                return p;
            });
            render();
        }).fail(function () { $("#allergenList").html('<p class="text-danger">Ürünler yüklenemedi.</p>'); });
    };

    function find(id) { return products.find(function (p) { return p.productId === id; }); }

    function rowHtml(p) {
        var extra = p.isChecked ? p.suggested.filter(function (k) { return p.selected.indexOf(k) < 0; }) : [];
        var note = p.isChecked
            ? (extra.length ? '<small class="al-warn"><i class="fa-solid fa-triangle-exclamation me-1"></i>Reçetede şunlar da olabilir: ' + extra.map(function (k) { return label[k]; }).join(", ") + "</small>" : "")
            : "<small>" + (p.hasRecipe ? "Seçili olanlar reçeteden önerildi." : "Reçetesi yok, siz işaretleyin.") + "</small>";
        return '<div class="al-row ' + (p.isChecked ? "is-ok" : "") + '" data-id="' + p.productId + '">' +
            '<div class="al-head"><div><b>' + escapeHtml(p.productName) + "</b>" + note + "</div>" +
            (p.isChecked
                ? '<button type="button" class="btn btn-sm btn-light border al-undo"><i class="fa-solid fa-circle-check text-success me-1"></i>Onaylı · Değiştir</button>'
                : '<button type="button" class="btn btn-sm btn-purple-main al-save">' + (p.selected.length ? "Onayla" : "Alerjen yok, onayla") + "</button>") + "</div>" +
            '<div class="al-chips">' + (p.isChecked
                ? (p.selected.length ? p.selected.map(function (k) { return '<span class="al-tag">' + label[k] + "</span>"; }).join("") : "<small>Alerjen yok</small>")
                : all.map(function (a) {
                    var on = p.selected.indexOf(a.key) >= 0;
                    return '<button type="button" class="lz-chip ' + (on ? "is-active" : "") + '" data-key="' + a.key + '" aria-pressed="' + on + '">' + a.label + "</button>";
                }).join("")) + "</div></div>";
    }

    function render() {
        var pendingOnly = $("#allergenPending").is(":checked");
        var done = products.filter(function (p) { return p.isChecked; }).length;
        $("#allergenCount").text(done + " / " + products.length + " ürün onaylandı");
        var list = products.filter(function (p) { return !pendingOnly || !p.isChecked; });
        var category = null;
        $("#allergenList").html(list.length ? list.map(function (p) {
            var head = p.categoryName !== category ? '<h6 class="al-cat">' + escapeHtml(p.categoryName) + "</h6>" : "";
            category = p.categoryName;
            return head + rowHtml(p);
        }).join("") : '<p class="text-muted text-center py-4 mb-0">' + (products.length ? "Bütün ürünler onaylandı." : "Menüde ürün yok.") + "</p>");
    }

    function save(p, checked) {
        $.post("/Admin/SaveAllergens", { productId: p.productId, allergens: p.selected.join(","), isChecked: checked }).done(function (res) {
            if (!res.success) { Swal.fire("Hata", res.message, "error"); return; }
            p.isChecked = checked;
            render();
        }).fail(function () { Swal.fire("Hata", "Kaydedilemedi.", "error"); });
    }

    $(document).on("click", "#allergenList .lz-chip", function () {
        var p = find($(this).closest(".al-row").data("id")), key = $(this).data("key"), i = p.selected.indexOf(key);
        if (i >= 0) p.selected.splice(i, 1); else p.selected.push(key);
        $(this).closest(".al-row").replaceWith(rowHtml(p));
    });
    $(document).on("click", "#allergenList .al-save", function () { save(find($(this).closest(".al-row").data("id")), true); });
    $(document).on("click", "#allergenList .al-undo", function () { save(find($(this).closest(".al-row").data("id")), false); });
    $(document).on("change", "#allergenPending", render);
})();
