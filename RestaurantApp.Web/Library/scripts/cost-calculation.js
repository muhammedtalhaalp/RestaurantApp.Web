// MALİYET HESAPLAMA (Views/Cost/Index.cshtml, CostController)
// Bütün hesap CostCalc'tadır; liste, düzenleyici ve özet kartları aynı fonksiyonları kullanır.

var CostCalc = {
    // Kartta kullanılan birim: kg -> g, lt -> ml, adet -> adet
    useUnit: function (unit) { return unit === "kg" ? "g" : unit === "lt" ? "ml" : "adet"; },

    // Fire dahil, kullanılan birim başına değil alış birimi başına net fiyat (1 kg temiz malzemenin maliyeti)
    netUnitPrice: function (ing) {
        var waste = Math.min(Math.max(Number(ing.wastePercent) || 0, 0), 90);
        return (Number(ing.unitPrice) || 0) / (1 - waste / 100);
    },

    lineCost: function (ing, quantity) {
        if (!ing) return 0;
        var q = Number(quantity) || 0;
        var amount = ing.unit === "adet" ? q : q / 1000;
        return amount * CostCalc.netUnitPrice(ing);
    },

    // Aylık porsiyon: elle girilen varsa o, yoksa son 30 günün gerçek satışı
    monthlyPortions: function (data) {
        if (data.settings.monthlyPortions) return { value: data.settings.monthlyPortions, source: "manual" };
        var sales = data.sales.totalPortions || 0;
        return { value: Math.round(sales * 30 / data.sales.days), source: sales > 0 ? "sales" : "none" };
    },

    totalExpenses: function (data) {
        return data.expenses.reduce(function (s, e) { return s + (Number(e.monthlyAmount) || 0); }, 0);
    },

    overheadPerPortion: function (data) {
        var p = CostCalc.monthlyPortions(data).value;
        return p > 0 ? CostCalc.totalExpenses(data) / p : 0;
    },

    // recipe: { yield, profitPercent, items:[{ingredientId, quantity}] }
    calc: function (recipe, data, ingredientMap) {
        var yieldCount = Math.max(parseInt(recipe.yield, 10) || 1, 1);
        var batch = 0;
        (recipe.items || []).forEach(function (it) { batch += CostCalc.lineCost(ingredientMap[it.ingredientId], it.quantity); });

        var vat = Number(data.settings.vatPercent) || 0;
        var profit = recipe.profitPercent === null || recipe.profitPercent === undefined || recipe.profitPercent === ""
            ? Number(data.settings.defaultProfitPercent) || 0
            : Number(recipe.profitPercent) || 0;

        var ingredient = batch / yieldCount;
        var overhead = CostCalc.overheadPerPortion(data);
        var full = ingredient + overhead;
        var net = full * (1 + profit / 100);
        var gross = net * (1 + vat / 100);

        return {
            ingredient: ingredient,
            overhead: overhead,
            full: full,
            profitPercent: profit,
            profitAmount: net - full,
            vatPercent: vat,
            vatAmount: gross - net,
            suggested: gross,
            rounded: CostCalc.roundPrice(gross)
        };
    },

    // Menüde kullanılabilecek bir fiyata yukarı yuvarlar: 50 ₺ ve üstü 5'in katı, altı tam lira
    roundPrice: function (v) {
        if (!(v > 0)) return 0;
        return v >= 50 ? Math.ceil(v / 5 - 1e-9) * 5 : Math.ceil(v - 1e-9);
    },

    // Verilen KDV dahil satış fiyatında porsiyon başı kâr ve oranlar
    atPrice: function (result, price) {
        var net = price / (1 + result.vatPercent / 100);
        var profit = net - result.full;
        return {
            profit: profit,
            margin: net > 0 ? profit / net * 100 : 0,
            foodCost: net > 0 ? result.ingredient / net * 100 : 0
        };
    }
};

var costState = { data: null, ingredientMap: {}, productMap: {}, salesMap: {} };
var recipeModal, ingredientModal, addToMenuModal;
var editingRecipe = null;

function money(v) {
    return (Number(v) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
}
function num(v, digits) {
    return (Number(v) || 0).toLocaleString("tr-TR", { maximumFractionDigits: digits === undefined ? 0 : digits });
}
function pct(v) { return "%" + num(v, 1); }
function escapeHtml(s) { return $("<div>").text(s === null || s === undefined ? "" : String(s)).html(); }
function toast(icon, title) {
    Swal.fire({ toast: true, position: "top-end", icon: icon, title: title, showConfirmButton: false, timer: 2200 });
}
function failAlert(res) {
    Swal.fire({ icon: "warning", title: "İşlem yapılamadı", text: (res && res.message) || "Sunucuya ulaşılamadı.", confirmButtonColor: "#4a154b" });
}

$(function () {
    recipeModal = new bootstrap.Modal(document.getElementById("recipeModal"));
    ingredientModal = new bootstrap.Modal(document.getElementById("ingredientModal"));
    addToMenuModal = new bootstrap.Modal(document.getElementById("addToMenuModal"));

    $("#recipesBody").html(lzLoader("Maliyet kartları yükleniyor…"));
    bindEvents();
    loadCostData();
});

function loadCostData(done) {
    $.getJSON("/Cost/GetData", function (res) {
        if (!res.success) { failAlert(res); return; }
        var d = res.data;
        costState.data = d;
        costState.ingredientMap = {};
        d.ingredients.forEach(function (i) { costState.ingredientMap[i.id] = i; });
        costState.productMap = {};
        d.products.forEach(function (p) { costState.productMap[p.productId] = p; });
        costState.salesMap = {};
        d.sales.byProduct.forEach(function (s) { costState.salesMap[s.productId] = s.quantity; });
        renderAll();
        if (done) done();
    }).fail(function () { failAlert(); });
}

function renderAll() {
    renderStats();
    renderRecipes();
    renderIngredients();
    renderExpenses();
    renderSettings();
}

// ---------------------------------------------------------------- ÖZET

function renderStats() {
    var d = costState.data;
    var total = CostCalc.totalExpenses(d);
    var portions = CostCalc.monthlyPortions(d);

    $("#statExpenses").text(money(total));
    $("#statExpensesNote").text(d.expenses.length ? d.expenses.length + " gider kalemi" : "Henüz gider girilmedi");
    $("#statPortions").text(portions.value > 0 ? num(portions.value) : "–");
    $("#statPortionsNote").text(portions.source === "manual" ? "Elle girildi"
        : portions.source === "sales" ? "Son " + d.sales.days + " günün gerçek satışı" : "Satış yok, ayarlardan girin");
    $("#statOverhead").text(portions.value > 0 ? money(CostCalc.overheadPerPortion(d)) : "–");

    var losing = 0;
    d.recipes.forEach(function (r) {
        var p = r.productId ? costState.productMap[r.productId] : null;
        if (p && CostCalc.atPrice(CostCalc.calc(r, d, costState.ingredientMap), p.price).profit < 0) losing++;
    });
    $("#statRecipes").text(d.recipes.length);
    $("#statRecipesNote").html(losing > 0
        ? '<span class="text-danger fw-semibold"><i class="fa-solid fa-triangle-exclamation me-1"></i>' + losing + " ürün zararına satılıyor</span>"
        : (d.recipes.length ? "Zararına satılan ürün yok" : "Henüz kart yok"));
}

// ---------------------------------------------------------------- KARTLAR

function renderRecipes() {
    var d = costState.data;
    var $b = $("#recipesBody");

    if (!d.recipes.length) {
        $b.html(
            '<div class="cost-empty">' +
            '<div class="cost-empty-icon"><i class="fa-solid fa-calculator"></i></div>' +
            '<h6 class="fw-bold">Ürünlerinizin gerçek maliyetini hesaplayın</h6>' +
            '<p class="text-muted small mb-3">Üç adımda hazır:</p>' +
            '<div class="cost-steps">' +
            step(1, "fa-basket-shopping", "Malzemeleri girin", "Kaşar 450 ₺/kg, sucuk 600 ₺/kg gibi alış fiyatları.", d.ingredients.length > 0) +
            step(2, "fa-file-invoice", "Aylık giderleri girin", "Kira, elektrik, su, doğalgaz, personel.", d.expenses.length > 0) +
            step(3, "fa-layer-group", "Maliyet kartı oluşturun", "Pizza için 100 g kaşar, 110 g sucuk… yazın.", false) +
            '</div>' +
            '<button type="button" class="btn btn-purple btn-sm px-3 mt-3 js-new-recipe"><i class="fa-solid fa-plus me-1"></i>İlk maliyet kartını oluştur</button>' +
            '</div>');
        return;
    }

    var rows = d.recipes.map(function (r) {
        var res = CostCalc.calc(r, d, costState.ingredientMap);
        var p = r.productId ? costState.productMap[r.productId] : null;
        var menuCell, profitCell, foodCell;

        if (p) {
            var at = CostCalc.atPrice(res, p.price);
            menuCell = '<b>' + money(p.price) + '</b>' + (p.isActive ? '' : '<div class="small text-muted">menüde pasif</div>');
            profitCell = '<span class="profit-pill ' + (at.profit < 0 ? "is-loss" : at.margin < 10 ? "is-low" : "is-ok") + '">' +
                (at.profit < 0 ? "−" : "+") + money(Math.abs(at.profit)) + '</span>';
            foodCell = foodBadge(at.foodCost);
        } else {
            menuCell = '<button type="button" class="btn btn-outline-purple btn-xs js-add-menu" data-id="' + r.id + '"><i class="fa-solid fa-plus me-1"></i>Menüye ekle</button>';
            profitCell = '<span class="text-muted small">—</span>';
            foodCell = foodBadge(CostCalc.atPrice(res, res.rounded).foodCost);
        }

        var sold = p ? costState.salesMap[p.productId] || 0 : 0;
        return '<tr>' +
            '<td><div class="fw-semibold">' + escapeHtml(r.name) + '</div><div class="small text-muted">' + r.items.length + ' malzeme' +
            (r.yield > 1 ? ' · ' + r.yield + ' porsiyon' : '') + (p && sold ? ' · son 30 günde ' + num(sold) + ' adet' : '') + '</div></td>' +
            '<td class="text-end">' + money(res.ingredient) + '</td>' +
            '<td class="text-end text-muted">' + money(res.overhead) + '</td>' +
            '<td class="text-end fw-semibold">' + money(res.full) + '</td>' +
            '<td class="text-end"><span class="suggest">' + money(res.rounded) + '</span><div class="small text-muted">kâr ' + pct(res.profitPercent) + '</div></td>' +
            '<td class="text-end">' + menuCell + '</td>' +
            '<td class="text-end">' + profitCell + '</td>' +
            '<td class="text-center">' + foodCell + '</td>' +
            '<td class="text-end text-nowrap">' +
            '<button type="button" class="btn btn-light btn-sm js-edit-recipe" data-id="' + r.id + '" title="Düzenle"><i class="fa-solid fa-pen"></i></button> ' +
            '<button type="button" class="btn btn-light btn-sm text-danger js-delete-recipe" data-id="' + r.id + '" title="Sil"><i class="fa-solid fa-trash"></i></button>' +
            '</td></tr>';
    }).join("");

    $b.html(
        '<div class="table-responsive"><table class="table align-middle cost-table mb-0"><thead><tr>' +
        '<th>Ürün</th><th class="text-end">Malzeme</th><th class="text-end">Gider payı</th><th class="text-end">Her şey dahil</th>' +
        '<th class="text-end">Önerilen fiyat</th><th class="text-end">Menü fiyatı</th><th class="text-end">Porsiyon kârı</th>' +
        '<th class="text-center">Gıda maliyeti</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<p class="small text-muted mt-3 mb-0"><i class="fa-solid fa-circle-info me-1"></i>Tutarlar porsiyon başınadır. Önerilen fiyat KDV dahildir ve yukarı yuvarlanmıştır. Porsiyon kârı, menü fiyatından KDV ve her şey dahil maliyet düşüldükten sonra kalan tutardır.</p>');
}

function step(n, icon, title, text, done) {
    return '<div class="cost-step' + (done ? " is-done" : "") + '"><span class="cost-step-no">' + (done ? '<i class="fa-solid fa-check"></i>' : n) + '</span>' +
        '<div><b><i class="fa-solid ' + icon + ' me-1"></i>' + title + '</b><p>' + text + '</p></div></div>';
}

// Gıda maliyeti oranı: %35'e kadar iyi, %45'e kadar dikkat, üstü yüksek
function foodBadge(v) {
    var cls = v <= 35 ? "is-ok" : v <= 45 ? "is-low" : "is-loss";
    return '<span class="food-pill ' + cls + '">' + pct(v) + '</span>';
}

// ---------------------------------------------------------------- MALZEMELER

function renderIngredients() {
    var d = costState.data;
    var q = ($("#txtIngredientSearch").val() || "").toLocaleLowerCase("tr-TR").trim();
    $("#ingredientCount").text(d.ingredients.length);

    if (!d.ingredients.length) {
        $("#ingredientsBody").html('<div class="text-center text-muted py-4 small"><i class="fa-solid fa-basket-shopping fa-2x mb-2 d-block opacity-50"></i>Henüz malzeme yok. “Malzeme Ekle” ile kaşar, sucuk, un gibi alış fiyatlarınızı girin.</div>');
        return;
    }

    var list = d.ingredients.filter(function (i) { return !q || i.name.toLocaleLowerCase("tr-TR").indexOf(q) >= 0; });
    var rows = list.map(function (i) {
        return '<tr>' +
            '<td class="fw-semibold">' + escapeHtml(i.name) + '</td>' +
            '<td class="text-end">' + money(i.unitPrice) + ' <span class="text-muted small">/ ' + i.unit + '</span></td>' +
            '<td class="text-center">' + (Number(i.wastePercent) > 0 ? pct(i.wastePercent) : '<span class="text-muted">—</span>') + '</td>' +
            '<td class="text-end">' + (Number(i.wastePercent) > 0 ? money(CostCalc.netUnitPrice(i)) + ' <span class="text-muted small">/ ' + i.unit + '</span>' : '<span class="text-muted">aynı</span>') + '</td>' +
            '<td class="text-center">' + (i.usedIn ? '<span class="count-pill ms-0">' + i.usedIn + ' kart</span>' : '<span class="text-muted small">kullanılmıyor</span>') + '</td>' +
            '<td class="text-muted small">' + i.updatedDate + '</td>' +
            '<td class="text-end text-nowrap">' +
            '<button type="button" class="btn btn-light btn-sm js-edit-ingredient" data-id="' + i.id + '" title="Düzenle"><i class="fa-solid fa-pen"></i></button> ' +
            '<button type="button" class="btn btn-light btn-sm text-danger js-delete-ingredient" data-id="' + i.id + '" title="Sil"><i class="fa-solid fa-trash"></i></button>' +
            '</td></tr>';
    }).join("");

    $("#ingredientsBody").html(
        '<div class="table-responsive"><table class="table align-middle cost-table mb-0"><thead><tr>' +
        '<th>Malzeme</th><th class="text-end">Alış fiyatı</th><th class="text-center">Fire</th><th class="text-end">Fire dahil fiyat</th>' +
        '<th class="text-center">Kullanım</th><th>Güncelleme</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="7" class="text-center text-muted small py-3">Aramaya uyan malzeme yok.</td></tr>') +
        '</tbody></table></div>');
}

function openIngredientModal(ing) {
    $("#ingredientModalTitle").text(ing ? "Malzemeyi Düzenle" : "Malzeme Ekle");
    $("#ingId").val(ing ? ing.id : 0);
    $("#ingName").val(ing ? ing.name : "");
    $("#ingUnit").val(ing ? ing.unit : "kg");
    $("#ingPrice").val(ing ? ing.unitPrice : "");
    $("#ingWaste").val(ing ? ing.wastePercent : 0);
    updateIngredientPreview();
    ingredientModal.show();
    setTimeout(function () { $("#ingName").trigger("focus"); }, 300);
}

function updateIngredientPreview() {
    var unit = $("#ingUnit").val();
    $("#ingPriceUnit").text("₺ / " + unit);
    var ing = { unit: unit, unitPrice: $("#ingPrice").val(), wastePercent: $("#ingWaste").val() };
    if (!(Number(ing.unitPrice) > 0)) { $("#ingPreview").html(""); return; }
    var sample = unit === "adet" ? 1 : 100;
    $("#ingPreview").html('<i class="fa-solid fa-calculator me-1"></i>' + sample + ' ' + CostCalc.useUnit(unit) +
        ' kullanımı <b>' + money(CostCalc.lineCost(ing, sample)) + '</b> tutar' +
        (Number(ing.wastePercent) > 0 ? ' (fire dahil)' : '') + '.');
}

function saveIngredient(payload, done) {
    $.post("/Cost/SaveIngredient", payload, function (res) {
        if (!res.success) { failAlert(res); return; }
        done(res);
    }).fail(function () { failAlert(); });
}

// ---------------------------------------------------------------- GİDERLER VE AYARLAR

var EXPENSE_PRESETS = ["Kira", "Elektrik", "Su", "Doğalgaz", "Personel maaşları", "SGK primleri", "İnternet ve telefon", "Muhasebe", "Temizlik malzemesi"];

function renderExpenses() {
    var d = costState.data;
    var names = d.expenses.map(function (e) { return e.name.toLocaleLowerCase("tr-TR"); });
    $("#expenseQuick").html(EXPENSE_PRESETS.filter(function (n) { return names.indexOf(n.toLocaleLowerCase("tr-TR")) < 0; })
        .map(function (n) { return '<button type="button" class="btn btn-light btn-xs js-expense-preset" data-name="' + escapeHtml(n) + '"><i class="fa-solid fa-plus me-1"></i>' + escapeHtml(n) + '</button>'; }).join(""));

    $("#expenseList").html(d.expenses.length ? d.expenses.map(expenseRow).join("")
        : '<div class="text-muted small py-2">Henüz gider yok. Yukarıdaki hazır kalemlerden seçebilir ya da kendi satırınızı ekleyebilirsiniz.</div>');
    $("#expenseTotal").text(money(CostCalc.totalExpenses(d)));
}

function expenseRow(e) {
    return '<div class="expense-row" data-id="' + e.id + '">' +
        '<input type="text" class="form-control form-control-sm js-exp-name" maxlength="100" value="' + escapeHtml(e.name) + '" />' +
        '<div class="input-group input-group-sm expense-amount"><input type="number" min="0" step="1" class="form-control js-exp-amount" value="' + (Number(e.monthlyAmount) || "") + '" placeholder="0" /><span class="input-group-text">₺ / ay</span></div>' +
        '<button type="button" class="btn btn-light btn-sm text-danger js-exp-delete" title="Sil"><i class="fa-solid fa-trash"></i></button>' +
        '</div>';
}

function addExpense(name) {
    $.post("/Cost/SaveExpense", { id: 0, name: name, monthlyAmount: 0 }, function (res) {
        if (!res.success) { failAlert(res); return; }
        costState.data.expenses.push({ id: res.id, name: name, monthlyAmount: 0 });
        renderExpenses();
        renderStats();
        $('.expense-row[data-id="' + res.id + '"] .js-exp-' + (name === "Yeni gider" ? "name" : "amount")).trigger("focus").trigger("select");
    }).fail(function () { failAlert(); });
}

var expenseTimers = {};
function queueExpenseSave($row) {
    var id = $row.data("id");
    var e = costState.data.expenses.find(function (x) { return x.id === id; });
    if (!e) return;
    e.name = $row.find(".js-exp-name").val().trim();
    e.monthlyAmount = Number($row.find(".js-exp-amount").val()) || 0;
    $("#expenseTotal").text(money(CostCalc.totalExpenses(costState.data)));
    renderStats();

    clearTimeout(expenseTimers[id]);
    expenseTimers[id] = setTimeout(function () {
        if (!e.name) return;
        $.post("/Cost/SaveExpense", { id: id, name: e.name, monthlyAmount: e.monthlyAmount }, function (res) {
            if (!res.success) { failAlert(res); return; }
            renderRecipes();
            $row.addClass("is-saved");
            setTimeout(function () { $row.removeClass("is-saved"); }, 900);
        });
    }, 600);
}

function renderSettings() {
    var d = costState.data;
    $(".js-sales-days").text(d.sales.days);
    $("#lblSalesPortions").text(num(Math.round(d.sales.totalPortions * 30 / d.sales.days)));
    var manual = !!d.settings.monthlyPortions;
    $("#portionModeManual").prop("checked", manual);
    $("#portionModeSales").prop("checked", !manual);
    $("#txtMonthlyPortions").val(d.settings.monthlyPortions || "");
    $("#manualPortionsWrap").toggle(manual);
    $("#txtVat").val(num(d.settings.vatPercent, 2).replace(",", "."));
    $("#txtDefaultProfit").val(num(d.settings.defaultProfitPercent, 2).replace(",", "."));
}

// ---------------------------------------------------------------- KART DÜZENLEYİCİ

function openRecipeModal(recipe) {
    var d = costState.data;
    editingRecipe = recipe
        ? { id: recipe.id, name: recipe.name, productId: recipe.productId, yield: recipe.yield, profitPercent: recipe.profitPercent,
            items: recipe.items.map(function (i) { return { ingredientId: i.ingredientId, quantity: i.quantity }; }) }
        : { id: 0, name: "", productId: null, yield: 1, profitPercent: null, items: [{ ingredientId: "", quantity: "" }] };

    $("#recipeModalTitle").text(recipe ? "Maliyet Kartını Düzenle" : "Yeni Maliyet Kartı");
    $("#txtRecipeName").val(editingRecipe.name);
    $("#txtRecipeYield").val(editingRecipe.yield);
    $("#txtRecipeProfit").val(editingRecipe.profitPercent === null ? "" : editingRecipe.profitPercent)
        .attr("placeholder", num(d.settings.defaultProfitPercent, 2) + " (varsayılan)");

    // Başka karta bağlı ürünler seçilemez
    var taken = {};
    d.recipes.forEach(function (r) { if (r.productId && r.id !== editingRecipe.id) taken[r.productId] = true; });
    $("#ddlRecipeProduct").html('<option value="">Menüde yok (yeni ürün)</option>' + d.products.map(function (p) {
        return '<option value="' + p.productId + '"' + (taken[p.productId] ? " disabled" : "") + '>' + escapeHtml(p.name) + ' · ' + money(p.price) +
            (taken[p.productId] ? " (kartı var)" : "") + '</option>';
    }).join("")).val(editingRecipe.productId || "");

    $("#quickIngredient").addClass("d-none");
    renderRecipeLines();
    renderRecipeResult();
    recipeModal.show();
    if (!recipe) setTimeout(function () { $("#txtRecipeName").trigger("focus"); }, 300);
}

function ingredientOptions(selected) {
    var list = costState.data.ingredients;
    return '<option value="">Malzeme seçin…</option>' + list.map(function (i) {
        return '<option value="' + i.id + '"' + (String(i.id) === String(selected) ? " selected" : "") + '>' + escapeHtml(i.name) + ' (' + money(i.unitPrice) + '/' + i.unit + ')</option>';
    }).join("");
}

function renderRecipeLines() {
    var html = editingRecipe.items.map(function (it, idx) {
        var ing = costState.ingredientMap[it.ingredientId];
        return '<div class="recipe-line" data-idx="' + idx + '">' +
            '<select class="form-select form-select-sm js-line-ing">' + ingredientOptions(it.ingredientId) + '</select>' +
            '<div class="input-group input-group-sm line-qty"><input type="number" min="0" step="any" class="form-control js-line-qty" value="' + (it.quantity === "" ? "" : Number(it.quantity)) + '" placeholder="0" />' +
            '<span class="input-group-text js-line-unit">' + (ing ? CostCalc.useUnit(ing.unit) : "g") + '</span></div>' +
            '<span class="line-cost js-line-cost">' + money(CostCalc.lineCost(ing, it.quantity)) + '</span>' +
            '<button type="button" class="btn btn-light btn-sm text-danger js-line-delete" title="Satırı sil"><i class="fa-solid fa-xmark"></i></button>' +
            '</div>';
    }).join("");

    if (!costState.data.ingredients.length) {
        html = '<div class="alert alert-light small mb-2"><i class="fa-solid fa-circle-info me-1"></i>Henüz malzeme yok. “Yeni malzeme” ile buradan hızlıca ekleyebilirsiniz.</div>' + html;
    }
    $("#recipeLines").html(html);
}

function readRecipeForm() {
    editingRecipe.name = $("#txtRecipeName").val().trim();
    editingRecipe.productId = $("#ddlRecipeProduct").val() ? parseInt($("#ddlRecipeProduct").val(), 10) : null;
    editingRecipe.yield = parseInt($("#txtRecipeYield").val(), 10) || 1;
    var prof = $("#txtRecipeProfit").val();
    editingRecipe.profitPercent = prof === "" ? null : Number(prof);
}

function renderRecipeResult() {
    readRecipeForm();
    var d = costState.data;
    var items = editingRecipe.items.filter(function (i) { return i.ingredientId && Number(i.quantity) > 0; });
    var res = CostCalc.calc({ yield: editingRecipe.yield, profitPercent: editingRecipe.profitPercent, items: items }, d, costState.ingredientMap);
    var portions = CostCalc.monthlyPortions(d);
    var p = editingRecipe.productId ? costState.productMap[editingRecipe.productId] : null;

    // Fiyatın içindeki paylar
    var total = res.suggested || 1;
    var parts = [
        { cls: "seg-ing", label: "Malzeme", v: res.ingredient },
        { cls: "seg-ovh", label: "Gider payı", v: res.overhead },
        { cls: "seg-pro", label: "Kâr", v: res.profitAmount },
        { cls: "seg-vat", label: "KDV", v: res.vatAmount }
    ];
    var bar = res.suggested > 0
        ? '<div class="price-bar">' + parts.map(function (x) { return '<span class="' + x.cls + '" style="width:' + (x.v / total * 100) + '%"></span>'; }).join("") + '</div>' +
          '<div class="price-legend">' + parts.map(function (x) { return '<span><i class="' + x.cls + '"></i>' + x.label + ' ' + pct(x.v / total * 100) + '</span>'; }).join("") + '</div>'
        : "";

    var overheadNote = "";
    if (!d.expenses.length) overheadNote = '<div class="result-note"><i class="fa-solid fa-circle-info me-1"></i>Aylık gider girilmediği için gider payı 0. “Aylık Giderler” sekmesinden ekleyin.</div>';
    else if (!(portions.value > 0)) overheadNote = '<div class="result-note"><i class="fa-solid fa-circle-info me-1"></i>Satış verisi yok; gider payı için ayarlardan aylık porsiyon sayısı girin.</div>';

    var html =
        '<div class="result-head">Porsiyon başına</div>' +
        resultRow("Malzeme maliyeti", money(res.ingredient)) +
        resultRow("Gider payı", money(res.overhead), portions.value > 0 ? money(CostCalc.totalExpenses(d)) + " ÷ " + num(portions.value) + " porsiyon" : "") +
        resultRow("Her şey dahil maliyet", money(res.full), "", "is-strong") +
        resultRow("Kâr (" + pct(res.profitPercent) + ")", "+ " + money(res.profitAmount)) +
        resultRow("KDV (" + pct(res.vatPercent) + ")", "+ " + money(res.vatAmount)) +
        '<div class="result-price"><span>Önerilen satış fiyatı</span><b>' + money(res.rounded) + '</b>' +
        '<small>Hesaplanan ' + money(res.suggested) + ', yukarı yuvarlandı · KDV dahil</small></div>' +
        bar +
        '<div class="result-food">Bu fiyatta gıda maliyeti oranı ' + foodBadge(CostCalc.atPrice(res, res.rounded).foodCost) + '</div>' +
        overheadNote;

    if (p) {
        var at = CostCalc.atPrice(res, p.price);
        html += '<div class="result-menu">' +
            '<div class="d-flex justify-content-between"><span>Menüdeki fiyat</span><b>' + money(p.price) + '</b></div>' +
            '<div class="d-flex justify-content-between"><span>Bu fiyatta porsiyon kârı</span><b class="' + (at.profit < 0 ? "text-danger" : "text-success") + '">' +
            (at.profit < 0 ? "−" : "+") + money(Math.abs(at.profit)) + ' (' + pct(at.margin) + ')</b></div>' +
            '<div class="d-flex justify-content-between"><span>Gıda maliyeti oranı</span>' + foodBadge(at.foodCost) + '</div>' +
            (Math.abs(p.price - res.rounded) >= 0.01 && res.rounded > 0
                ? '<button type="button" class="btn btn-outline-purple btn-sm w-100 mt-2 js-apply-price" data-price="' + res.rounded + '"><i class="fa-solid fa-tag me-1"></i>Menü fiyatını ' + money(res.rounded) + ' yap</button>'
                : '') +
            '</div>';
    }

    $("#recipeResult").html(html);
}

function resultRow(label, value, hint, cls) {
    return '<div class="result-row ' + (cls || "") + '"><span>' + label + (hint ? '<small>' + hint + '</small>' : '') + '</span><b>' + value + '</b></div>';
}

function saveRecipe(after) {
    readRecipeForm();
    var items = editingRecipe.items.filter(function (i) { return i.ingredientId && Number(i.quantity) > 0; })
        .map(function (i) { return { IngredientId: parseInt(i.ingredientId, 10), Quantity: Number(i.quantity) }; });

    if (!editingRecipe.name) { failAlert({ message: "Kart adını yazın." }); return; }
    if (!items.length) { failAlert({ message: "En az bir malzeme seçip miktarını girin." }); return; }

    var $btn = $("#btnSaveRecipe").prop("disabled", true);
    $.ajax({
        url: "/Cost/SaveRecipe",
        type: "POST",
        contentType: "application/json; charset=utf-8",
        data: JSON.stringify({
            Id: editingRecipe.id, Name: editingRecipe.name, ProductId: editingRecipe.productId,
            Yield: editingRecipe.yield, ProfitPercent: editingRecipe.profitPercent, Items: items
        })
    }).done(function (res) {
        if (!res.success) { failAlert(res); return; }
        editingRecipe.id = res.id;
        loadCostData(function () {
            if (after) { after(res.id); return; }
            recipeModal.hide();
            toast("success", res.message);
        });
    }).fail(function () { failAlert(); })
      .always(function () { $btn.prop("disabled", false); });
}

function openAddToMenu(recipeId) {
    var d = costState.data;
    var r = d.recipes.find(function (x) { return x.id === recipeId; });
    if (!r) return;
    var res = CostCalc.calc(r, d, costState.ingredientMap);
    var cats = d.categories.filter(function (c) { return c.isActive; });
    if (!cats.length) {
        failAlert({ message: "Önce Menü Yönetimi'nden bir kategori ekleyin." });
        return;
    }
    $("#atmRecipeId").val(r.id);
    $("#atmName").val(r.name);
    $("#atmCategory").html(cats.map(function (c) { return '<option value="' + c.categoryId + '">' + escapeHtml(c.name) + '</option>'; }).join(""));
    $("#atmPrice").val(res.rounded || "");
    $("#atmHint").html("Her şey dahil maliyet " + money(res.full) + ". Önerilen fiyat " + money(res.rounded) + ".");
    addToMenuModal.show();
}

// ---------------------------------------------------------------- OLAYLAR

function bindEvents() {
    $(document).on("click", "#btnNewRecipe, .js-new-recipe", function () { openRecipeModal(null); });
    $(document).on("click", ".js-edit-recipe", function () {
        var id = $(this).data("id");
        openRecipeModal(costState.data.recipes.find(function (r) { return r.id === id; }));
    });
    $(document).on("click", ".js-delete-recipe", function () {
        var id = $(this).data("id");
        var r = costState.data.recipes.find(function (x) { return x.id === id; });
        Swal.fire({
            icon: "question", title: "Maliyet kartı silinsin mi?",
            html: "<b>" + escapeHtml(r.name) + "</b> kartı silinecek. Menüdeki ürün ve fiyatı değişmez.",
            showCancelButton: true, confirmButtonText: "Sil", cancelButtonText: "Vazgeç", confirmButtonColor: "#dc3545"
        }).then(function (x) {
            if (!x.isConfirmed) return;
            $.post("/Cost/DeleteRecipe", { id: id }, function (res) {
                if (!res.success) { failAlert(res); return; }
                loadCostData(function () { toast("success", res.message); });
            });
        });
    });
    $(document).on("click", ".js-add-menu", function () { openAddToMenu($(this).data("id")); });

    // Düzenleyici
    $("#txtRecipeName, #ddlRecipeProduct, #txtRecipeYield, #txtRecipeProfit").on("input change", renderRecipeResult);
    $("#ddlRecipeProduct").on("change", function () {
        var p = costState.productMap[$(this).val()];
        if (p && !$("#txtRecipeName").val().trim()) $("#txtRecipeName").val(p.name);
        renderRecipeResult();
    });
    $("#recipeLines").on("change", ".js-line-ing", function () {
        var idx = $(this).closest(".recipe-line").data("idx");
        editingRecipe.items[idx].ingredientId = $(this).val();
        var ing = costState.ingredientMap[$(this).val()];
        var $line = $(this).closest(".recipe-line");
        $line.find(".js-line-unit").text(ing ? CostCalc.useUnit(ing.unit) : "g");
        $line.find(".js-line-cost").text(money(CostCalc.lineCost(ing, editingRecipe.items[idx].quantity)));
        renderRecipeResult();
        if (ing) $line.find(".js-line-qty").trigger("focus");
    });
    $("#recipeLines").on("input", ".js-line-qty", function () {
        var $line = $(this).closest(".recipe-line");
        var it = editingRecipe.items[$line.data("idx")];
        it.quantity = $(this).val();
        $line.find(".js-line-cost").text(money(CostCalc.lineCost(costState.ingredientMap[it.ingredientId], it.quantity)));
        renderRecipeResult();
    });
    $("#recipeLines").on("keydown", ".js-line-qty", function (e) {
        if (e.key !== "Enter") return;
        e.preventDefault();
        var idx = $(this).closest(".recipe-line").data("idx");
        if (idx === editingRecipe.items.length - 1) $("#btnAddLine").trigger("click");
    });
    $("#recipeLines").on("click", ".js-line-delete", function () {
        editingRecipe.items.splice($(this).closest(".recipe-line").data("idx"), 1);
        if (!editingRecipe.items.length) editingRecipe.items.push({ ingredientId: "", quantity: "" });
        renderRecipeLines();
        renderRecipeResult();
    });
    $("#btnAddLine").on("click", function () {
        editingRecipe.items.push({ ingredientId: "", quantity: "" });
        renderRecipeLines();
        $("#recipeLines .recipe-line:last .js-line-ing").trigger("focus");
    });
    $("#btnToggleQuickIngredient").on("click", function () {
        $("#quickIngredient").toggleClass("d-none");
        if (!$("#quickIngredient").hasClass("d-none")) $("#qiName").trigger("focus");
    });
    $("#btnQuickIngredientSave").on("click", function () {
        var name = $("#qiName").val().trim();
        if (!name || $("#qiPrice").val() === "") { failAlert({ message: "Malzeme adını ve alış fiyatını yazın." }); return; }
        saveIngredient({ id: 0, name: name, unit: $("#qiUnit").val(), unitPrice: $("#qiPrice").val(), wastePercent: 0 }, function (res) {
            var newId = res.id;
            loadCostData(function () {
                // Boş bir satır varsa yeni malzemeyi oraya yerleştir, yoksa yeni satır aç
                var empty = editingRecipe.items.find(function (i) { return !i.ingredientId; });
                if (empty) empty.ingredientId = String(newId);
                else editingRecipe.items.push({ ingredientId: String(newId), quantity: "" });
                $("#qiName, #qiPrice").val("");
                $("#quickIngredient").addClass("d-none");
                renderRecipeLines();
                renderRecipeResult();
                var idx = editingRecipe.items.findIndex(function (i) { return String(i.ingredientId) === String(newId); });
                $('#recipeLines .recipe-line[data-idx="' + idx + '"] .js-line-qty').trigger("focus");
            });
        });
    });
    $("#btnSaveRecipe").on("click", function () { saveRecipe(); });
    $("#recipeResult").on("click", ".js-apply-price", function () {
        var price = Number($(this).data("price"));
        // Kart değişiklikleri de kaybolmasın: önce kaydet, sonra fiyatı güncelle
        saveRecipe(function (id) {
            $.post("/Cost/UpdateMenuPrice", { recipeId: id, price: price }, function (res) {
                if (!res.success) { failAlert(res); return; }
                loadCostData(function () {
                    var r = costState.data.recipes.find(function (x) { return x.id === id; });
                    openRecipeModal(r);
                    toast("success", res.message);
                });
            });
        });
    });

    // Menüye ekle
    $("#btnAddToMenu").on("click", function () {
        var $btn = $(this).prop("disabled", true);
        $.post("/Cost/AddToMenu", {
            recipeId: $("#atmRecipeId").val(), productName: $("#atmName").val().trim(),
            categoryId: $("#atmCategory").val(), price: $("#atmPrice").val()
        }, function (res) {
            if (!res.success) { failAlert(res); return; }
            addToMenuModal.hide();
            loadCostData(function () {
                Swal.fire({ icon: "success", title: "Menüye eklendi", text: res.message, confirmButtonColor: "#4a154b" });
            });
        }).fail(function () { failAlert(); }).always(function () { $btn.prop("disabled", false); });
    });

    // Malzemeler
    $("#btnNewIngredient").on("click", function () { openIngredientModal(null); });
    $("#txtIngredientSearch").on("input", renderIngredients);
    $(document).on("click", ".js-edit-ingredient", function () { openIngredientModal(costState.ingredientMap[$(this).data("id")]); });
    $(document).on("click", ".js-delete-ingredient", function () {
        var ing = costState.ingredientMap[$(this).data("id")];
        Swal.fire({
            icon: "question", title: "Malzeme silinsin mi?", html: "<b>" + escapeHtml(ing.name) + "</b> listeden kaldırılacak.",
            showCancelButton: true, confirmButtonText: "Sil", cancelButtonText: "Vazgeç", confirmButtonColor: "#dc3545"
        }).then(function (x) {
            if (!x.isConfirmed) return;
            $.post("/Cost/DeleteIngredient", { id: ing.id }, function (res) {
                if (!res.success) { failAlert(res); return; }
                loadCostData(function () { toast("success", res.message); });
            });
        });
    });
    $("#ingUnit, #ingPrice, #ingWaste").on("input change", updateIngredientPreview);
    $("#btnSaveIngredient").on("click", function () {
        var id = parseInt($("#ingId").val(), 10) || 0;
        var old = costState.ingredientMap[id];
        var payload = { id: id, name: $("#ingName").val().trim(), unit: $("#ingUnit").val(), unitPrice: $("#ingPrice").val(), wastePercent: $("#ingWaste").val() || 0 };
        if (!payload.name || payload.unitPrice === "") { failAlert({ message: "Malzeme adını ve alış fiyatını yazın." }); return; }
        saveIngredient(payload, function (res) {
            ingredientModal.hide();
            loadCostData(function () {
                var changed = old && (Number(old.unitPrice) !== Number(payload.unitPrice) || Number(old.wastePercent) !== Number(payload.wastePercent));
                toast("success", changed && old.usedIn ? "Fiyat güncellendi, " + old.usedIn + " kartın maliyeti yeniden hesaplandı." : res.message);
            });
        });
    });

    // Giderler
    $("#btnAddExpense").on("click", function () { addExpense("Yeni gider"); });
    $(document).on("click", ".js-expense-preset", function () { addExpense($(this).data("name")); });
    $("#expenseList").on("input", ".js-exp-name, .js-exp-amount", function () { queueExpenseSave($(this).closest(".expense-row")); });
    $("#expenseList").on("click", ".js-exp-delete", function () {
        var $row = $(this).closest(".expense-row");
        var id = $row.data("id");
        $.post("/Cost/DeleteExpense", { id: id }, function (res) {
            if (!res.success) { failAlert(res); return; }
            costState.data.expenses = costState.data.expenses.filter(function (e) { return e.id !== id; });
            renderExpenses();
            renderStats();
            renderRecipes();
        });
    });

    // Ayarlar
    $("input[name=portionMode]").on("change", function () {
        var manual = $("#portionModeManual").is(":checked");
        $("#manualPortionsWrap").toggle(manual);
        if (manual) $("#txtMonthlyPortions").trigger("focus");
    });
    $("#btnSaveSettings").on("click", function () {
        var manual = $("#portionModeManual").is(":checked");
        var portions = $("#txtMonthlyPortions").val();
        if (manual && !(parseInt(portions, 10) > 0)) { failAlert({ message: "Aylık porsiyon sayısını yazın." }); return; }
        $.post("/Cost/SaveSettings", {
            vatPercent: $("#txtVat").val() || 0,
            defaultProfitPercent: $("#txtDefaultProfit").val() || 0,
            monthlyPortions: manual ? parseInt(portions, 10) : ""
        }, function (res) {
            if (!res.success) { failAlert(res); return; }
            loadCostData(function () { toast("success", res.message); });
        }).fail(function () { failAlert(); });
    });
}
