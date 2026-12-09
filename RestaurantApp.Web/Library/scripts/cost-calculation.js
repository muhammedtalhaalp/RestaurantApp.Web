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
    },

    // Paket servis platformunda verilen KDV dahil fiyatta porsiyon kârı. Komisyon KDV dahil fiyattan kesilir,
    // ambalaj porsiyon başına maliyete eklenir.
    atChannel: function (result, ratePercent, packaging, price) {
        var net = price / (1 + result.vatPercent / 100);
        var commission = price * (Number(ratePercent) || 0) / 100;
        var profit = net - commission - (Number(packaging) || 0) - result.full;
        return { commission: commission, profit: profit, margin: net > 0 ? profit / net * 100 : 0 };
    },

    // Platformda da kartın kâr oranını bırakan fiyat (yukarı yuvarlanmış). Komisyon fiyatın tamamını yiyorsa null.
    channelPrice: function (result, ratePercent, packaging) {
        var keep = 1 / (1 + result.vatPercent / 100) - (Number(ratePercent) || 0) / 100;
        if (keep <= 0.01) return null;
        return CostCalc.roundPrice((result.full + (Number(packaging) || 0)) * (1 + result.profitPercent / 100) / keep);
    }
};

// MUTFAK REÇETESİNDEN KART: reçetenin malzemeleri serbest metindir, satır başına bir malzeme
// ("100 g pirinç", "1 litre süt", "2 yumurta", "1 paket vanilin (5 g)"). Satır miktar + birim + ad olarak okunur,
// miktar kartın birimine çevrilir (kütle -> g, hacim -> ml, sayı -> adet). Kullanıcı önizlemede onaylar.
var RecipeImport = {
    // [ifade, tür, küçük birim çarpanı]; uzun ifadeler önce denenir. "olcu" = kaşık/bardak (yaklaşık g veya ml)
    UNITS: [
        ["yemek kaşığı", "olcu", 15], ["tatlı kaşığı", "olcu", 10], ["çay kaşığı", "olcu", 5], ["kahve kaşığı", "olcu", 2.5],
        ["su bardağı", "olcu", 200], ["çay bardağı", "olcu", 100], ["kahve fincanı", "olcu", 70],
        ["kilogram", "kutle", 1000], ["kilo", "kutle", 1000], ["kg", "kutle", 1000],
        ["gram", "kutle", 1], ["gr", "kutle", 1], ["g", "kutle", 1],
        ["mililitre", "hacim", 1], ["ml", "hacim", 1], ["cl", "hacim", 10], ["litre", "hacim", 1000], ["lt", "hacim", 1000], ["l", "hacim", 1000],
        ["adet", "sayi", 1], ["tane", "sayi", 1], ["paket", "sayi", 1], ["diş", "sayi", 1], ["dilim", "sayi", 1],
        ["demet", "sayi", 1], ["kutu", "sayi", 1], ["şişe", "sayi", 1], ["yaprak", "sayi", 1], ["avuç", "sayi", 1],
        ["tutam", "belirsiz", 0], ["çimdik", "belirsiz", 0], ["miktar", "belirsiz", 0]
    ],
    WORDS: { "yarım": 0.5, "çeyrek": 0.25, "bir": 1, "iki": 2, "üç": 3, "dört": 4, "beş": 5, "altı": 6 },
    LIQUID: /(yağ|^su$| su$|süt|sirke|sos|şurup|krema|ekşisi|suyu|şarap|pekmez)/,

    lower: function (s) { return String(s || "").toLocaleLowerCase("tr-TR"); },
    number: function (s) { return parseFloat(String(s).replace(",", ".")); },
    norm: function (s) { return RecipeImport.lower(s).replace(/[^a-zçğıöşü0-9 ]/g, " ").replace(/\s+/g, " ").trim(); },

    // Reçete metninin satırları; "Hamur için:" gibi başlık satırları atlanır
    lines: function (text) {
        return String(text || "").split(/\r?\n/).map(function (l) { return l.trim(); })
            .filter(function (l) { return l && !/:$/.test(l); });
    },

    // { raw, name, amount (küçük birimde ya da adet; okunamadıysa null), kind }
    parse: function (raw) {
        var R = RecipeImport;
        var text = R.lower(raw).replace(/^\s*(?:[-–•*·]+|\d+[.)])\s+/, "");
        var parens = [];
        text = text.replace(/\(([^)]*)\)/g, function (m, inner) { parens.push(inner); return " "; })
            .replace(/isteğe bağlı|isteğe göre|göz kararı/g, " ").replace(/\s+/g, " ").trim();

        var qty = null, m;
        if ((m = text.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)(?=\s|$)/))) qty = +m[1] + m[2] / m[3];                 // 1 1/2
        else if ((m = text.match(/^(\d+)\s*\/\s*(\d+)(?=\s|$)/))) qty = m[1] / m[2];                             // 1/2
        else if ((m = text.match(/^(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)/))) qty = (R.number(m[1]) + R.number(m[2])) / 2; // 2-3
        else if ((m = text.match(/^(\d+(?:[.,]\d+)?)/))) qty = R.number(m[1]);
        else if ((m = text.match(/^(\S+)\s/)) && R.WORDS[m[1]] !== undefined) qty = R.WORDS[m[1]];

        var rest = m && qty !== null ? text.slice(m[0].length).trim() : text;
        var kind = null, factor = 1;
        if (qty !== null) {
            kind = "sayi";
            for (var i = 0; i < R.UNITS.length; i++) {
                var u = R.UNITS[i][0];
                if (rest.indexOf(u) === 0 && (rest.length === u.length || /[\s.]/.test(rest.charAt(u.length)))) {
                    kind = R.UNITS[i][1]; factor = R.UNITS[i][2];
                    rest = rest.slice(u.length).replace(/^\.?\s*/, "");
                    break;
                }
            }
        }

        var amount = qty !== null && kind !== "belirsiz" ? qty * factor : null;
        if (kind === "belirsiz") kind = null;

        // "1 paket vanilin (5 g)": paketin ağırlığı parantezde yazılıysa o kullanılır
        if (kind === "sayi" && parens.length) {
            var pm = parens.join(" ").match(/(\d+(?:[.,]\d+)?)\s*(kg|gram|gr|g|ml|litre|lt|l)(?=\s|$)/);
            if (pm) {
                var pu = R.UNITS.filter(function (x) { return x[0] === pm[2]; })[0];
                kind = pu[1]; amount = qty * R.number(pm[1]) * pu[2];
            }
        }

        var name = rest.split(",")[0].replace(/[.;:]+$/, "").trim();
        return { raw: raw, name: name || rest, amount: amount > 0 ? Math.round(amount * 1000) / 1000 : null, kind: kind };
    },

    // Yeni malzeme için alış birimi
    unitFor: function (row) {
        if (row.kind === "kutle") return "kg";
        if (row.kind === "hacim") return "lt";
        if (row.kind === "sayi") return "adet";
        return RecipeImport.LIQUID.test(RecipeImport.lower(row.name)) ? "lt" : "kg";
    },

    // Okunan miktarın, verilen alış birimindeki kart karşılığı; birimler uyuşmuyorsa null
    quantityFor: function (row, unit) {
        if (row.amount === null) return null;
        if (unit === "adet") return row.kind === "sayi" ? row.amount : null;
        return row.kind === "sayi" ? null : row.amount;
    },

    // Listede aynı adlı malzeme; yoksa adın içinde geçen (en uzun) malzeme: "toz şeker" -> "Şeker"
    match: function (name, ingredients) {
        var n = RecipeImport.norm(name);
        if (!n) return null;
        var best = null;
        ingredients.forEach(function (i) {
            var k = RecipeImport.norm(i.name);
            if (!k) return;
            if (k === n) { best = { ing: i, exact: true }; return; }
            if (best && best.exact) return;
            if ((" " + n + " ").indexOf(" " + k + " ") >= 0 || (" " + k + " ").indexOf(" " + n + " ") >= 0) {
                if (!best || k.length > RecipeImport.norm(best.ing.name).length) best = { ing: i, exact: false };
            }
        });
        return best ? best.ing : null;
    }
};

// Yazarak aranabilir seçim kutusu. Asıl <select> gizli kalır: değer, seçenekler ve "change" olayı ondadır,
// bu yüzden mevcut kod (val(), change dinleyicileri) değişmeden çalışır. Seçenekler değişince lzCombo yeniden çağrılır.
function lzCombo($selects) {
    $selects.each(function () {
        var sel = this, $s = $(sel);
        var combo = $s.data("combo");
        if (combo) { combo.refresh(); return; }

        var lower = function (t) { return String(t || "").toLocaleLowerCase("tr-TR"); };
        var small = $s.hasClass("form-select-sm");
        var $w = $('<div class="lz-combo"></div>').insertAfter($s);
        var $in = $('<input type="text" class="form-control lz-combo-input' + (small ? " form-control-sm" : "") + '" autocomplete="off" spellcheck="false" />');
        var $list = $('<div class="lz-combo-list" role="listbox"></div>');
        $w.append($in, '<i class="fa-solid fa-magnifying-glass lz-combo-caret"></i>', $list);
        $s.addClass("d-none");

        var items = [], active = -1;
        function current() { var o = sel.options[sel.selectedIndex]; return o && o.value !== "" ? o : null; }
        function refresh() {
            var first = sel.options[0];
            $in.attr("placeholder", (first && first.value === "" ? first.text : "Seçin") + " · yazıp arayın");
            $in.val(current() ? current().text : "");
        }
        function mark(text, q) {
            var i = q ? lower(text).indexOf(q) : -1;
            if (i < 0) return escapeHtml(text);
            return escapeHtml(text.slice(0, i)) + "<mark>" + escapeHtml(text.slice(i, i + q.length)) + "</mark>" + escapeHtml(text.slice(i + q.length));
        }
        function open(query) {
            var q = lower(query).trim();
            // Adı yazılanla başlayanlar önce, sonra bir kelimesi öyle başlayanlar, en son içinde geçenler
            var rank = function (o) { var t = lower(o.text), i = t.indexOf(q); return i === 0 ? 0 : /\s/.test(t.charAt(i - 1)) ? 1 : 2; };
            items = [].filter.call(sel.options, function (o) { return !q || (o.value !== "" && lower(o.text).indexOf(q) >= 0); });
            if (q) items = items.map(function (o, i) { return { o: o, r: rank(o), i: i }; })
                .sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (x) { return x.o; });
            active = items.findIndex(function (o) { return !o.disabled && (q || o.value === sel.value); });
            $list.html(items.length
                ? items.map(function (o, i) {
                    return '<div class="lz-combo-item' + (o.disabled ? " is-disabled" : "") + (o.value === sel.value ? " is-selected" : "") +
                        (i === active ? " is-active" : "") + '" data-i="' + i + '">' + mark(o.text, q) + '</div>';
                }).join("")
                : '<div class="lz-combo-empty">“' + escapeHtml(query) + '” ile eşleşen yok</div>');
            $w.addClass("is-open");
            scrollToActive();
        }
        function close() { $w.removeClass("is-open"); }
        function scrollToActive() {
            var el = $list.find(".is-active")[0];
            if (el) el.scrollIntoView({ block: "nearest" });
        }
        function move(step) {
            if (!items.length) return;
            var i = active;
            do { i += step; } while (i >= 0 && i < items.length && items[i].disabled);
            if (i < 0 || i >= items.length) return;
            active = i;
            $list.find(".lz-combo-item").removeClass("is-active").eq(i).addClass("is-active");
            scrollToActive();
        }
        function choose(o) {
            if (!o || o.disabled) return;
            close();
            if (o.value !== sel.value) { $s.val(o.value); refresh(); $s.trigger("change"); }
            else refresh();
        }

        $in.on("focus", function () { this.select(); open(""); })
            .on("input", function () { open(this.value); })
            .on("keydown", function (e) {
                if (e.key === "ArrowDown") { e.preventDefault(); if (!$w.hasClass("is-open")) open(""); else move(1); }
                else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
                else if (e.key === "Enter") { e.preventDefault(); if ($w.hasClass("is-open")) choose(items[active]); }
                else if (e.key === "Escape" && $w.hasClass("is-open")) { e.preventDefault(); e.stopPropagation(); close(); refresh(); }
            })
            .on("blur", function () { setTimeout(function () { close(); refresh(); }, 120); });
        $list.on("mousedown", function (e) { e.preventDefault(); })
            .on("click", ".lz-combo-item", function () { choose(items[$(this).data("i")]); });

        $s.data("combo", { refresh: refresh });
        refresh();
    });
}

var costState = { data: null, ingredientMap: {}, productMap: {}, salesMap: {}, view: { filter: "all", sort: "attention", q: "" } };
var FOOD_TARGET = 35;   // gıda maliyeti oranı için sektör ölçüsü (%); yalnız bilgi, ürünü "dikkat isteyen" yapmaz
var importState = { rows: [], productId: null };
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
        : portions.source === "sales" ? "Son " + d.sales.days + " günün satışı (içecekler hariç)" : "Satış yok, ayarlardan girin");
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
    var hint = kitchenRecipeHint();

    if (!d.recipes.length) {
        $b.html(hint +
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

    var rows = d.recipes.map(recipeRowData);
    var v = costState.view;
    var counts = {
        all: rows.length,
        loss: rows.filter(function (x) { return x.losing; }).length,
        low: rows.filter(function (x) { return x.lowProfit; }).length,
        update: rows.filter(function (x) { return x.needsUpdate; }).length,
        offmenu: rows.filter(function (x) { return !x.product; }).length
    };
    if (v.filter !== "all" && !counts[v.filter]) v.filter = "all";

    var chip = function (key, label, cls) {
        if (key !== "all" && !counts[key]) return "";
        return '<button type="button" class="filter-chip js-cost-filter' + (cls ? " " + cls : "") + (v.filter === key ? " active" : "") + '" data-filter="' + key + '">' +
            label + ' <span>' + counts[key] + '</span></button>';
    };

    $b.html(hint + profitSummary(rows) +
        '<div class="cost-toolbar">' +
        '<div class="filter-chips">' +
        chip("all", "Tümü") +
        chip("loss", '<i class="fa-solid fa-circle-exclamation"></i>Zararda', "is-loss") +
        chip("low", '<i class="fa-solid fa-scale-unbalanced"></i>Kârı hedefin altında', "is-low") +
        chip("update", '<i class="fa-solid fa-arrow-trend-up"></i>Fiyatı güncellenmeli', "is-low") +
        chip("offmenu", '<i class="fa-regular fa-square-plus"></i>Menüde değil') +
        '</div>' +
        '<div class="cost-toolbar-right">' +
        '<input type="search" class="form-control form-control-sm" id="txtRecipeSearch" placeholder="Ürün ara…" value="' + escapeHtml(v.q) + '" />' +
        '<select class="form-select form-select-sm" id="ddlRecipeSort" aria-label="Sıralama">' +
        sortOption("attention", "Önce dikkat isteyenler") +
        sortOption("name", "Ada göre") +
        sortOption("food", "Gıda maliyeti (yüksekten)") +
        sortOption("profit", "Porsiyon kârı (düşükten)") +
        sortOption("monthly", "30 günlük kâr (yüksekten)") +
        sortOption("sold", "Satış adedi (çoktan)") +
        '</select></div></div>' +
        '<div id="recipeTableWrap"></div>' +
        '<p class="small text-muted mt-3 mb-0"><i class="fa-solid fa-circle-info me-1"></i>Tutarlar porsiyon başınadır. Önerilen fiyat KDV dahildir ve yukarı yuvarlanmıştır. ' +
        'Porsiyon kârı, menü fiyatından KDV ve her şey dahil maliyet düşüldükten sonra kalan tutardır. ' +
        'Dikkat isteyen ürün: zararına satılan ya da kârı kartın kâr hedefinin altında kalan (fiyatı maliyetine çok yakın) üründür. ' +
        'Gıda maliyeti oranı yalnız bilgi içindir; sektörde genelde %' + FOOD_TARGET + ' ve altı hedeflenir.</p>');

    costState.rows = rows;
    renderRecipeTable();
}

function sortOption(key, label) {
    return '<option value="' + key + '"' + (costState.view.sort === key ? " selected" : "") + '>' + label + '</option>';
}

// Platform komisyonu girilmiş paket servis kanalları
function activeChannels() {
    return (costState.data.channels || []).filter(function (c) { return Number(c.commissionRate) > 0; });
}
function packagingCost() { return Number(costState.data.settings.packagingCost) || 0; }

// Listedeki bir kartın bütün hesaplanmış değerleri (liste, özet ve filtreler aynı veriyi kullanır)
function recipeRowData(r) {
    var d = costState.data;
    var res = CostCalc.calc(r, d, costState.ingredientMap);
    var p = r.productId ? costState.productMap[r.productId] : null;
    var price = p ? Number(p.price) : 0;
    var at = p ? CostCalc.atPrice(res, price) : null;
    var sold = p ? costState.salesMap[p.productId] || 0 : 0;
    var worst = null;
    if (p) activeChannels().forEach(function (c) {
        var x = CostCalc.atChannel(res, c.commissionRate, packagingCost(), price);
        x.label = c.label;
        if (!worst || x.profit < worst.profit) worst = x;
    });
    var foodCost = at ? at.foodCost : CostCalc.atPrice(res, res.rounded).foodCost;
    return {
        recipe: r, res: res, product: p, at: at, sold: sold, worst: worst, foodCost: foodCost,
        monthly: at ? at.profit * sold : 0,
        losing: !!at && at.profit < 0,
        // Dikkat: fiyat maliyete çok yakın. Kâr, kartın kâr hedefinin (maliyet × hedef %) altındaysa; zarardakiler ayrıca sayılır.
        // Gıda maliyeti oranı yüksek olsa da kâr hedefi tutuyorsa ürün işaretlenmez.
        lowProfit: !!at && at.profit >= 0 && at.profit < res.full * res.profitPercent / 100 - 0.005,
        needsUpdate: !!p && res.rounded > 0 && res.rounded > price + 0.009
    };
}

// Menü kârlılığı özeti: satış ağırlıklı gıda maliyeti, dikkat isteyen ürünler, fiyatı geride kalanlar, 30 günlük kâr
function profitSummary(rows) {
    var priced = rows.filter(function (x) { return x.product; });
    if (!priced.length) return "";

    var soldTotal = priced.reduce(function (s, x) { return s + x.sold; }, 0);
    var avgFood = soldTotal > 0
        ? priced.reduce(function (s, x) { return s + x.foodCost * x.sold; }, 0) / soldTotal
        : priced.reduce(function (s, x) { return s + x.foodCost; }, 0) / priced.length;
    var losing = priced.filter(function (x) { return x.losing; }).length;
    var low = priced.filter(function (x) { return x.lowProfit; }).length;
    var update = priced.filter(function (x) { return x.needsUpdate; }).length;
    var monthly = priced.reduce(function (s, x) { return s + x.monthly; }, 0);
    var best = priced.filter(function (x) { return x.sold > 0; }).sort(function (a, b) { return b.monthly - a.monthly; })[0];

    var kpi = function (icon, cls, label, value, note) {
        return '<div class="profit-kpi ' + cls + '"><span class="profit-kpi-icon"><i class="fa-solid ' + icon + '"></i></span>' +
            '<div class="min-w-0"><span class="profit-kpi-label">' + label + '</span><b class="profit-kpi-value">' + value + '</b>' +
            '<span class="profit-kpi-note">' + note + '</span></div></div>';
    };
    var foodCls = avgFood <= FOOD_TARGET ? "is-ok" : "is-low";

    return '<div class="profit-kpis">' +
        kpi("fa-chart-pie", foodCls, "Ortalama gıda maliyeti", pct(avgFood),
            (soldTotal > 0 ? "Satışa göre ağırlıklı · " : "") + "sektörde genelde %" + FOOD_TARGET + " ve altı") +
        kpi("fa-triangle-exclamation", losing ? "is-loss" : low ? "is-low" : "is-ok", "Dikkat isteyen ürün", num(losing + low),
            losing || low ? [losing ? losing + " zararda" : "", low ? low + " kârı hedefin altında" : ""].filter(Boolean).join(", ") : "Hepsinin kârı hedefte") +
        kpi("fa-arrow-trend-up", update ? "is-low" : "is-ok", "Fiyatı güncellenmeli", num(update),
            update ? "Önerilen fiyat menü fiyatının üstünde" : "Menü fiyatları maliyetleri karşılıyor") +
        kpi("fa-sack-dollar", monthly < 0 ? "is-loss" : "is-brand", "Son " + costState.data.sales.days + " gün tahmini kâr", (monthly < 0 ? "−" : "") + money(Math.abs(monthly)),
            best ? "En çok kazandıran: " + escapeHtml(best.product.name) : "Kartı olan ürünlerin satışından") +
        '</div>';
}

function renderRecipeTable() {
    var v = costState.view;
    var q = v.q.toLocaleLowerCase("tr-TR").trim();
    var list = (costState.rows || []).filter(function (x) {
        if (q && x.recipe.name.toLocaleLowerCase("tr-TR").indexOf(q) < 0 &&
            !(x.product && x.product.name.toLocaleLowerCase("tr-TR").indexOf(q) >= 0)) return false;
        switch (v.filter) {
            case "loss": return x.losing;
            case "low": return x.lowProfit;
            case "update": return x.needsUpdate;
            case "offmenu": return !x.product;
            default: return true;
        }
    });

    var byName = function (a, b) { return a.recipe.name.localeCompare(b.recipe.name, "tr"); };
    var rank = function (x) { return x.losing ? 0 : x.lowProfit ? 1 : x.needsUpdate ? 2 : !x.product ? 4 : 3; };
    var sorters = {
        attention: function (a, b) { return rank(a) - rank(b) || byName(a, b); },
        name: byName,
        food: function (a, b) { return b.foodCost - a.foodCost; },
        profit: function (a, b) { return (a.at ? a.at.profit : Infinity) - (b.at ? b.at.profit : Infinity); },
        monthly: function (a, b) { return b.monthly - a.monthly || byName(a, b); },
        sold: function (a, b) { return b.sold - a.sold || byName(a, b); }
    };
    list.sort(sorters[v.sort] || byName);

    var showChannels = activeChannels().length > 0;
    var body = list.map(function (x) { return recipeRowHtml(x, showChannels); }).join("");
    var cols = showChannels ? 8 : 7;

    $("#recipeTableWrap").html(
        '<div class="table-responsive"><table class="table align-middle cost-table recipe-table mb-0"><thead><tr>' +
        '<th>Ürün</th><th class="text-end">Maliyet</th><th class="text-end">Menü fiyatı</th><th class="text-center">Gıda maliyeti</th>' +
        '<th class="text-end">Porsiyon kârı</th>' +
        (showChannels ? '<th class="text-end" title="Menü fiyatıyla en yüksek komisyonlu platformda satılırsa">Paket servis</th>' : '') +
        '<th class="text-end">Son ' + costState.data.sales.days + ' gün</th><th></th></tr></thead><tbody>' +
        (body || '<tr><td colspan="' + cols + '" class="text-center text-muted small py-4">Bu filtreye uyan kart yok.</td></tr>') +
        '</tbody></table></div>');
}

function recipeRowHtml(x, showChannels) {
    var r = x.recipe, res = x.res, p = x.product;
    var flag = x.losing ? "is-loss" : x.lowProfit ? "is-low" : "";
    var menuCell, profitCell, foodCell, channelCell = "", salesCell;

    if (p) {
        var differs = res.rounded > 0 && Math.abs(p.price - res.rounded) >= 0.01;
        menuCell = '<b>' + money(p.price) + '</b>' + (p.isActive ? '' : '<div class="small text-muted">menüde pasif</div>') +
            (differs ? '<div class="price-hint ' + (res.rounded > p.price ? "is-up" : "is-down") + '">önerilen ' + money(res.rounded) + '</div>' : '') +
            '<button type="button" class="btn btn-link btn-sm p-0 text-brand js-update-price" data-id="' + r.id + '"><i class="fa-solid fa-tag me-1"></i>Fiyatı güncelle</button>';
        profitCell = profitPill(x.at.profit) + '<div class="small text-muted">' + pct(x.at.margin) + ' marj</div>';
        foodCell = foodBadge(x.foodCost);
        if (showChannels) {
            channelCell = x.worst
                ? profitPill(x.worst.profit, true) + '<div class="small text-muted text-nowrap">' + escapeHtml(x.worst.label) + "'de</div>"
                : '<span class="text-muted small">—</span>';
        }
        salesCell = x.sold
            ? '<b class="' + (x.monthly < 0 ? "text-danger" : "") + '">' + (x.monthly < 0 ? "−" : "+") + money(Math.abs(x.monthly)) + '</b><div class="small text-muted">' + num(x.sold) + ' adet satıldı</div>'
            : '<span class="text-muted small">satış yok</span>';
    } else {
        menuCell = '<div class="small text-muted">önerilen</div><b class="text-brand">' + money(res.rounded) + '</b>' +
            '<div><button type="button" class="btn btn-outline-purple btn-xs mt-1 js-add-menu" data-id="' + r.id + '"><i class="fa-solid fa-plus me-1"></i>Menüye ekle</button></div>';
        profitCell = '<span class="text-muted small">—</span>';
        foodCell = foodBadge(x.foodCost) + '<div class="small text-muted">önerilen fiyatta</div>';
        if (showChannels) channelCell = '<span class="text-muted small">—</span>';
        salesCell = '<span class="text-muted small">—</span>';
    }

    return '<tr class="' + flag + '">' +
        '<td><div class="fw-semibold">' + escapeHtml(r.name) + '</div><div class="small text-muted">' + r.items.length + ' malzeme' +
        (r.yield > 1 ? ' · ' + r.yield + ' porsiyon' : '') + ' · kâr hedefi ' + pct(res.profitPercent) + '</div></td>' +
        '<td class="text-end"><b>' + money(res.full) + '</b><div class="small text-muted text-nowrap">malzeme ' + money(res.ingredient) + '</div>' +
        '<div class="small text-muted text-nowrap">gider payı ' + money(res.overhead) + '</div></td>' +
        '<td class="text-end">' + menuCell + '</td>' +
        '<td class="text-center">' + foodCell + '</td>' +
        '<td class="text-end">' + profitCell + '</td>' +
        (showChannels ? '<td class="text-end">' + channelCell + '</td>' : '') +
        '<td class="text-end">' + salesCell + '</td>' +
        '<td class="text-end text-nowrap">' +
        '<button type="button" class="btn btn-light btn-sm js-edit-recipe" data-id="' + r.id + '" title="Düzenle"><i class="fa-solid fa-pen"></i></button> ' +
        '<button type="button" class="btn btn-light btn-sm text-danger js-delete-recipe" data-id="' + r.id + '" title="Sil"><i class="fa-solid fa-trash"></i></button>' +
        '</td></tr>';
}

function profitPill(v, small) {
    return '<span class="profit-pill ' + (v < 0 ? "is-loss" : "is-ok") + (small ? " is-sm" : "") + '">' + (v < 0 ? "−" : "+") + money(Math.abs(v)) + '</span>';
}

// Mutfak reçetesi olup maliyet kartı olmayan ürünler: kart reçeteden tek tıkla doldurulur
function kitchenRecipeHint() {
    var d = costState.data;
    var withCard = {};
    d.recipes.forEach(function (r) { if (r.productId) withCard[r.productId] = true; });
    var list = d.products.filter(function (p) { return p.recipeText && !withCard[p.productId]; });
    if (!list.length) return "";
    return '<div class="kitchen-recipe-hint">' +
        '<i class="fa-solid fa-book-open"></i>' +
        '<div class="flex-grow-1"><b>Mutfak reçetesi olan ' + list.length + ' ürünün maliyet kartı yok.</b> ' +
        '<span class="text-muted">Malzemeler ve miktarlar reçeteden aktarılır; siz yalnızca alış fiyatlarını girersiniz.</span>' +
        '<div class="kitchen-recipe-chips">' + list.map(function (p) {
            return '<button type="button" class="btn btn-outline-purple btn-xs js-recipe-from-kitchen" data-id="' + p.productId + '">' +
                '<i class="fa-solid fa-wand-magic-sparkles me-1"></i>' + escapeHtml(p.name) + '</button>';
        }).join("") + '</div></div></div>';
}

function step(n, icon, title, text, done) {
    return '<div class="cost-step' + (done ? " is-done" : "") + '"><span class="cost-step-no">' + (done ? '<i class="fa-solid fa-check"></i>' : n) + '</span>' +
        '<div><b><i class="fa-solid ' + icon + ' me-1"></i>' + title + '</b><p>' + text + '</p></div></div>';
}

// Gıda maliyeti oranı (bilgi): sektör ölçüsü %35'e kadar yeşil, üstü sarı. Kırmızı yok; ürünün durumu kâra göre belirlenir.
function foodBadge(v) {
    var cls = v <= FOOD_TARGET ? "is-ok" : "is-low";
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
    $("#txtPackaging").val(packagingCost() > 0 ? num(packagingCost(), 2).replace(",", ".") : "");
    var chans = activeChannels();
    $("#lblChannelRates").html(chans.length
        ? chans.map(function (c) { return escapeHtml(c.label) + " %" + num(c.commissionRate, 2); }).join(" · ")
        : 'Henüz girilmedi. <a href="/Delivery/Index">Paket Servis</a> ekranındaki “Komisyon Oranları”ndan girin.');
}

// ---------------------------------------------------------------- KART DÜZENLEYİCİ

function openRecipeModal(recipe, presetProductId) {
    var d = costState.data;
    editingRecipe = recipe
        ? { id: recipe.id, name: recipe.name, productId: recipe.productId, yield: recipe.yield, profitPercent: recipe.profitPercent,
            items: recipe.items.map(function (i) { return { ingredientId: i.ingredientId, quantity: i.quantity }; }) }
        : { id: 0, name: "", productId: null, yield: 1, profitPercent: null, items: [{ ingredientId: "", quantity: "" }] };
    var preset = !recipe && presetProductId ? costState.productMap[presetProductId] : null;
    if (preset) { editingRecipe.productId = preset.productId; editingRecipe.name = preset.name; }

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
    lzCombo($("#ddlRecipeProduct"));

    $("#quickIngredient").addClass("d-none");
    closeRecipeImport();
    renderRecipeLines();
    renderRecipeResult();
    recipeModal.show();
    if (preset && preset.recipeText) openRecipeImport();
    else if (!recipe) setTimeout(function () { $("#txtRecipeName").trigger("focus"); }, 300);
}

// ---------------------------------------------------------------- REÇETEDEN AKTARMA

function filledLines() {
    return editingRecipe.items.filter(function (i) { return i.ingredientId && Number(i.quantity) > 0; });
}

function updateRecipeImportBanner() {
    var p = costState.productMap[$("#ddlRecipeProduct").val()];
    var show = !!(p && p.recipeText) && $("#recipeImport").hasClass("d-none");
    $("#recipeImportBanner").toggleClass("d-none", !show).toggleClass("d-flex", show);
    if (!show) return;
    $("#recipeImportBannerText").text("Reçetedeki " + RecipeImport.lines(p.recipeText).length + " malzeme satırı karta aktarılabilir" +
        (filledLines().length ? "; karttaki mevcut satırların yerine geçer." : "."));
}

function openRecipeImport() {
    var p = costState.productMap[$("#ddlRecipeProduct").val()];
    if (!p || !p.recipeText) return;
    var ings = costState.data.ingredients;
    importState.productId = p.productId;
    importState.rows = RecipeImport.lines(p.recipeText).map(function (line) {
        var row = RecipeImport.parse(line);
        var ing = RecipeImport.match(row.name, ings);
        row.ingredientId = ing ? String(ing.id) : "new";
        row.newName = row.name ? row.name.charAt(0).toLocaleUpperCase("tr-TR") + row.name.slice(1) : "";
        row.newUnit = RecipeImport.unitFor(row);
        row.price = "";
        row.qty = RecipeImport.quantityFor(row, ing ? ing.unit : row.newUnit);
        row.qtyEdited = false;
        row.use = row.qty !== null;
        return row;
    });
    $("#txtImportYield").val($("#txtRecipeYield").val() || 1);
    $("#recipeLinesWrap, #quickIngredient, #btnToggleQuickIngredient").addClass("d-none");
    $("#recipeImport").removeClass("d-none");
    // Aktarma bitmeden kart kaydedilmesin (satırlar henüz karta geçmedi)
    $("#btnSaveRecipe").prop("disabled", true).attr("title", "Önce “Karta aktar” ya da “Vazgeç”");
    updateRecipeImportBanner();
    renderImportRows();
}

function closeRecipeImport() {
    importState.rows = [];
    $("#recipeImport").addClass("d-none");
    $("#recipeLinesWrap, #btnToggleQuickIngredient").removeClass("d-none");
    $("#btnSaveRecipe").prop("disabled", false).removeAttr("title");
    updateRecipeImportBanner();
}

function importRowUnit(row) {
    if (row.ingredientId === "new") return row.newUnit;
    var ing = costState.ingredientMap[row.ingredientId];
    return ing ? ing.unit : row.newUnit;
}

function renderImportRows() {
    var ings = costState.data.ingredients;
    var html = importState.rows.map(function (row, idx) {
        var isNew = row.ingredientId === "new";
        var ing = isNew ? null : costState.ingredientMap[row.ingredientId];
        var unit = importRowUnit(row);
        var warn = "";
        if (row.use && !(Number(row.qty) > 0)) {
            warn = row.amount !== null
                ? "Reçetedeki birim (" + (row.kind === "sayi" ? "adet" : "ağırlık/hacim") + ") bu malzemenin birimine (" + unit + ") çevrilemedi; miktarı yazın."
                : "Miktar okunamadı; yazın ya da işareti kaldırın.";
        }
        var title = isNew
            ? '<input type="text" class="form-control import-name js-imp-name" maxlength="100" placeholder="Malzeme adı" value="' + escapeHtml(row.newName) + '" />' +
              '<span class="import-badge is-new">Yeni</span>'
            : '<span class="import-name-text">' + escapeHtml(ing ? ing.name : "") + '</span>' +
              '<span class="import-badge is-known"><i class="fa-solid fa-check me-1"></i>Listede var</span>';

        return '<div class="import-row ' + (isNew ? "is-new" : "is-known") + (row.use ? "" : " is-off") + '" data-idx="' + idx + '">' +
            '<input type="checkbox" class="form-check-input js-imp-use" title="Karta ekle"' + (row.use ? " checked" : "") + ' />' +
            '<div class="import-main">' +
            '<div class="import-title">' + title + '</div>' +
            '<div class="import-raw">Reçetede: ' + escapeHtml(row.raw) + '</div>' +
            '</div>' +
            '<div class="import-field import-qty"><label>Miktar</label><div class="input-group input-group-sm">' +
            '<input type="number" min="0" step="any" class="form-control js-imp-qty" value="' + (row.qty === null ? "" : row.qty) + '" />' +
            '<span class="input-group-text">' + CostCalc.useUnit(unit) + '</span></div></div>' +
            (isNew
                ? '<div class="import-field import-price"><label>Alış fiyatı</label><div class="input-group input-group-sm">' +
                  '<input type="number" min="0" step="0.01" class="form-control js-imp-price" placeholder="0,00" value="' + escapeHtml(row.price) + '" />' +
                  '<span class="input-group-text">₺ /</span><select class="form-select js-imp-unit">' +
                  ["kg", "lt", "adet"].map(function (u) { return '<option' + (u === row.newUnit ? " selected" : "") + '>' + u + '</option>'; }).join("") +
                  '</select></div></div>'
                : '<div class="import-field import-price"><label>Alış fiyatı</label><div class="import-known-price">' +
                  (ing ? money(ing.unitPrice) + ' / ' + ing.unit : '') + '</div></div>') +
            '<div class="import-match"><span>Eşleşme:</span><select class="form-select form-select-sm js-imp-ing">' +
            '<option value="new"' + (isNew ? " selected" : "") + '>Yeni malzeme olarak ekle</option>' +
            ings.map(function (i) {
                return '<option value="' + i.id + '"' + (String(i.id) === row.ingredientId ? " selected" : "") + '>' + escapeHtml(i.name) + ' (' + money(i.unitPrice) + '/' + i.unit + ')</option>';
            }).join("") + '</select></div>' +
            (warn ? '<div class="import-warn"><i class="fa-solid fa-triangle-exclamation me-1"></i>' + warn + '</div>' : '') +
            '</div>';
    }).join("");

    var used = importState.rows.filter(function (r) { return r.use; }).length;
    var newCount = importState.rows.filter(function (r) { return r.use && r.ingredientId === "new"; }).length;
    $("#recipeImportRows").html(html +
        '<div class="import-summary">' + used + ' malzeme aktarılacak' + (newCount ? ', ' + newCount + ' tanesi için alış fiyatı gerekiyor' : '') + '.</div>');
    lzCombo($("#recipeImportRows .js-imp-ing"));
}

// Satırın malzemesi ya da birimi değişince okunan miktar yeniden çevrilir (elle yazılmadıysa)
function refreshImportQty(row) {
    if (row.qtyEdited) return;
    row.qty = RecipeImport.quantityFor(row, importRowUnit(row));
}

function applyRecipeImport() {
    var rows = importState.rows.filter(function (r) { return r.use; });
    if (!rows.length) { failAlert({ message: "Karta eklenecek en az bir malzeme seçin." }); return; }
    var yieldCount = parseInt($("#txtImportYield").val(), 10);
    if (!(yieldCount >= 1)) { failAlert({ message: "Reçetenin kaç porsiyon çıkardığını yazın." }); return; }

    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!(Number(r.qty) > 0)) { failAlert({ message: "“" + r.raw + "” için miktarı yazın." }); return; }
        if (r.ingredientId === "new") {
            if (!String(r.newName || "").trim()) { failAlert({ message: "“" + r.raw + "” için malzeme adını yazın." }); return; }
            if (r.price === "" || !(Number(r.price) >= 0)) { failAlert({ message: "“" + r.newName + "” için alış fiyatını girin." }); return; }
        }
    }

    // Aynı yeni malzeme iki satırda geçiyorsa (ör. iki kez "su") bir kez eklenir.
    // Adı listede zaten varsa yeni kayıt açılmaz, o malzeme kullanılır.
    var toCreate = {}, order = [];
    rows.forEach(function (r) {
        if (r.ingredientId !== "new") return;
        var key = RecipeImport.norm(r.newName);
        var existing = costState.data.ingredients.find(function (x) { return RecipeImport.norm(x.name) === key; });
        if (existing) { r.ingredientId = String(existing.id); return; }
        if (!toCreate[key]) { toCreate[key] = { name: r.newName.trim(), unit: r.newUnit, price: r.price, rows: [] }; order.push(key); }
        toCreate[key].rows.push(r);
    });

    var $btn = $("#btnApplyRecipeImport").prop("disabled", true);
    var created = 0;
    function next(k) {
        if (k >= order.length) { finish(); return; }
        var c = toCreate[order[k]];
        $.post("/Cost/SaveIngredient", { id: 0, name: c.name, unit: c.unit, unitPrice: c.price, wastePercent: 0 }, function (res) {
            if (!res.success) { $btn.prop("disabled", false); failAlert(res); loadCostData(); return; }
            created++;
            c.rows.forEach(function (r) { r.ingredientId = String(res.id); });
            next(k + 1);
        }).fail(function () { $btn.prop("disabled", false); failAlert(); });
    }
    function finish() {
        loadCostData(function () {
            $btn.prop("disabled", false);
            editingRecipe.items = rows.map(function (r) { return { ingredientId: r.ingredientId, quantity: Number(r.qty) }; });
            $("#txtRecipeYield").val(yieldCount);
            closeRecipeImport();
            renderRecipeLines();
            renderRecipeResult();
            toast("success", rows.length + " malzeme karta aktarıldı" + (created ? ", " + created + " yeni malzeme eklendi" : ""));
        });
    }
    next(0);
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
    lzCombo($("#recipeLines .js-line-ing"));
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
            menuPriceEditor(res, p) +
            '</div>';
    }
    html += channelSection(res, p);

    $("#recipeResult").html(html);
}

// Menü fiyatını güncelleme: önerilen fiyat hazır gelir, kullanıcı istediği fiyatı yazabilir (145 yerine 150 gibi)
function menuPriceEditor(res, p) {
    var differs = res.rounded > 0 && Math.abs(p.price - res.rounded) >= 0.01;
    var value = editingRecipe.newPrice !== undefined ? editingRecipe.newPrice : (differs ? res.rounded : p.price);
    return '<div class="price-update' + (differs && res.rounded > p.price ? " is-up" : "") + '">' +
        (differs
            ? '<div class="price-update-note"><i class="fa-solid ' + (res.rounded > p.price ? "fa-arrow-trend-up" : "fa-arrow-trend-down") + ' me-1"></i>' +
              'Güncel maliyetlerle önerilen fiyat <b>' + money(res.rounded) + '</b>, menüde ' + money(p.price) + '.</div>'
            : '<div class="price-update-note is-ok"><i class="fa-solid fa-check me-1"></i>Menü fiyatı önerilen fiyatla aynı.</div>') +
        '<label class="form-label small fw-semibold mb-1" for="txtNewMenuPrice">Yeni menü fiyatı</label>' +
        '<div class="input-group input-group-sm">' +
        '<input type="number" min="1" step="0.5" class="form-control" id="txtNewMenuPrice" value="' + value + '" />' +
        '<span class="input-group-text">₺</span>' +
        '<button type="button" class="btn btn-purple js-apply-price"><i class="fa-solid fa-tag me-1"></i>Fiyatı güncelle</button></div>' +
        '<div class="price-update-info" id="newPriceInfo">' + priceInfoText(res, value) + '</div>' +
        '</div>';
}

function priceInfoText(res, price) {
    price = Number(price);
    if (!(price > 0)) return "Bir fiyat yazın.";
    var at = CostCalc.atPrice(res, price);
    return 'Bu fiyatta porsiyon kârı <b class="' + (at.profit < 0 ? "text-danger" : "text-success") + '">' + (at.profit < 0 ? "−" : "+") +
        money(Math.abs(at.profit)) + ' (' + pct(at.margin) + ')</b> · gıda maliyeti ' + pct(at.foodCost);
}

// Paket servis platformları: menü fiyatıyla satılırsa porsiyon kârı ve kartın kâr oranını koruyan platform fiyatı
function channelSection(res, p) {
    if (!(res.full > 0)) return "";
    var chans = activeChannels();
    var pack = packagingCost();
    var html = '<div class="result-channels"><div class="result-head"><i class="fa-solid fa-motorcycle me-1"></i>Paket servis platformlarında</div>';
    if (!chans.length) {
        return html + '<div class="channel-empty">Platform komisyon oranı girilmemiş. <a href="/Delivery/Index">Paket Servis</a> ekranındaki ' +
            '“Komisyon Oranları”ndan girerseniz Yemeksepeti, Getir ve Trendyol için ayrı fiyat önerilir.</div></div>';
    }
    var price = p ? Number(p.price) : res.rounded;
    html += chans.map(function (c) {
        var at = CostCalc.atChannel(res, c.commissionRate, pack, price);
        var sug = CostCalc.channelPrice(res, c.commissionRate, pack);
        return '<div class="channel-row">' +
            '<div class="channel-name"><b>' + escapeHtml(c.label) + '</b><small>%' + num(c.commissionRate, 2) + ' komisyon · ' + money(at.commission) + '</small></div>' +
            '<div class="channel-profit"><small>' + (p ? "Menü fiyatıyla" : "Önerilen fiyatla") + ' kâr</small>' + profitPill(at.profit, true) + '</div>' +
            '<div class="channel-price"><small>Platform fiyatı</small><b>' + (sug ? money(sug) : "—") + '</b></div>' +
            '</div>';
    }).join("");
    return html + '<div class="channel-note">Komisyon KDV dahil fiyattan kesilir. ' +
        (pack > 0 ? 'Porsiyon başına ' + money(pack) + ' ambalaj dahildir. ' : 'Ambalaj maliyetini “Aylık Giderler ve Ayarlar”dan ekleyebilirsiniz. ') +
        'Platform fiyatı, kartın kâr oranını (' + pct(res.profitPercent) + ') platformda da korur; platform panelinizden girilir, menü fiyatınız değişmez.</div></div>';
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

// Listeden fiyat güncelleme: önerilen fiyat hazır gelir, istenen fiyat yazılır
function openPriceUpdate(recipeId) {
    var d = costState.data;
    var r = d.recipes.find(function (x) { return x.id === recipeId; });
    var p = r && r.productId ? costState.productMap[r.productId] : null;
    if (!p) return;
    var res = CostCalc.calc(r, d, costState.ingredientMap);
    var start = res.rounded > 0 ? res.rounded : p.price;
    Swal.fire({
        title: escapeHtml(p.name) + " menü fiyatı",
        html: '<div class="swal-price">' +
            '<div><span>Şu anki menü fiyatı</span><b>' + money(p.price) + '</b></div>' +
            '<div><span>Her şey dahil maliyet</span><b>' + money(res.full) + '</b></div>' +
            '<div><span>Önerilen fiyat (kâr ' + pct(res.profitPercent) + ' + KDV)</span><b class="text-brand">' + money(res.rounded) + '</b></div>' +
            '</div>' +
            '<label class="form-label small fw-semibold mt-3 mb-1 d-block text-start" for="swalNewPrice">Yeni menü fiyatı (₺)</label>' +
            '<input type="number" min="1" step="0.5" class="form-control" id="swalNewPrice" value="' + start + '" />' +
            '<div class="price-update-info text-start" id="swalPriceInfo">' + priceInfoText(res, start) + '</div>',
        showCancelButton: true, confirmButtonText: "Fiyatı güncelle", cancelButtonText: "Vazgeç", confirmButtonColor: "#4a154b",
        didOpen: function () {
            $("#swalNewPrice").on("input", function () { Swal.resetValidationMessage(); $("#swalPriceInfo").html(priceInfoText(res, $(this).val())); }).trigger("focus").trigger("select");
        },
        preConfirm: function () {
            var v = Number($("#swalNewPrice").val());
            if (!(v > 0 && v <= 1000000)) { Swal.showValidationMessage("Geçerli bir satış fiyatı yazın."); return false; }
            return v;
        }
    }).then(function (x) {
        if (!x.isConfirmed) return;
        $.post("/Cost/UpdateMenuPrice", { recipeId: recipeId, price: x.value }, function (res2) {
            if (!res2.success) { failAlert(res2); return; }
            loadCostData(function () { toast("success", res2.message); });
        }).fail(function () { failAlert(); });
    });
}

// ---------------------------------------------------------------- MALZEME FİYATI DEĞİŞİNCE ETKİ

// Malzemeyi kullanan kartların şu anki hesapları (fiyat değişmeden önce alınır)
function recipesUsing(ingredientId) {
    return costState.data.recipes
        .filter(function (r) { return r.items.some(function (i) { return String(i.ingredientId) === String(ingredientId); }); })
        .map(function (r) { return { id: r.id, row: recipeRowData(r) }; });
}

function showIngredientImpact(oldIng, newIng, before) {
    var unit = newIng.unit;
    var oldNet = CostCalc.netUnitPrice(oldIng), newNet = CostCalc.netUnitPrice(newIng);
    var change = oldNet > 0 ? (newNet - oldNet) / oldNet * 100 : 0;
    var up = newNet > oldNet;

    var rows = before.map(function (b) {
        var r = costState.data.recipes.find(function (x) { return x.id === b.id; });
        return r ? { before: b.row, after: recipeRowData(r) } : null;
    }).filter(Boolean).sort(function (a, b) {
        return Math.abs(b.after.res.full - b.before.res.full) - Math.abs(a.after.res.full - a.before.res.full);
    });

    var arrow = function (a, b, fmt, goodWhenUp) {
        var diff = b - a;
        var cls = Math.abs(diff) < 0.005 ? "" : (diff > 0) === goodWhenUp ? "is-good" : "is-bad";
        return '<span class="text-muted">' + fmt(a) + '</span> <i class="fa-solid fa-arrow-right-long mx-1 text-muted"></i> <b class="' + cls + '">' + fmt(b) + '</b>';
    };
    var signed = function (v) { return (v < 0 ? "−" : "") + money(Math.abs(v)); };
    var needUpdate = rows.filter(function (x) { return x.after.needsUpdate; }).length;

    var body = rows.map(function (x) {
        var p = x.after.product;
        return '<tr><td class="text-start"><b>' + escapeHtml(x.after.recipe.name) + '</b>' + (p ? '<div class="small text-muted">menüde ' + money(p.price) + '</div>' : '<div class="small text-muted">menüde değil</div>') + '</td>' +
            '<td>' + arrow(x.before.res.full, x.after.res.full, money, false) + '</td>' +
            '<td>' + arrow(x.before.foodCost, x.after.foodCost, pct, false) + '</td>' +
            '<td>' + (p ? arrow(x.before.at.profit, x.after.at.profit, signed, true)
                        : arrow(x.before.res.rounded, x.after.res.rounded, money, false) + '<div class="small text-muted">önerilen fiyat</div>') + '</td>' +
            '<td class="text-end">' + (p ? '<button type="button" class="btn btn-' + (x.after.needsUpdate ? "purple" : "light") + ' btn-xs js-impact-price" data-id="' + x.after.recipe.id + '">Fiyatı güncelle</button>' : '') + '</td></tr>';
    }).join("");

    Swal.fire({
        title: "Fiyat değişikliğinin etkisi",
        width: 860,
        html: '<div class="impact-head ' + (up ? "is-up" : "is-down") + '"><i class="fa-solid ' + (up ? "fa-arrow-trend-up" : "fa-arrow-trend-down") + '"></i>' +
            '<div><b>' + escapeHtml(newIng.name) + '</b>: ' + money(oldNet) + ' → ' + money(newNet) + ' / ' + unit +
            (Number(newIng.wastePercent) > 0 || Number(oldIng.wastePercent) > 0 ? ' (fire dahil)' : '') +
            ' <span class="impact-change">' + (up ? "+" : "−") + pct(Math.abs(change)) + '</span>' +
            '<div class="small">Bu malzemeyi kullanan ' + rows.length + ' kartın maliyeti yeniden hesaplandı.' +
            (needUpdate ? ' <b>' + needUpdate + ' üründe</b> önerilen fiyat artık menü fiyatının üstünde.' : '') + '</div></div></div>' +
            '<div class="table-responsive"><table class="table table-sm align-middle impact-table mb-0"><thead><tr>' +
            '<th class="text-start">Ürün</th><th>Her şey dahil maliyet</th><th>Gıda maliyeti</th><th>Porsiyon kârı</th><th></th></tr></thead><tbody>' + body + '</tbody></table></div>',
        confirmButtonText: "Tamam", confirmButtonColor: "#4a154b",
        didOpen: function (el) {
            $(el).on("click", ".js-impact-price", function () { openPriceUpdate($(this).data("id")); });
        }
    });
}

// ---------------------------------------------------------------- OLAYLAR

function bindEvents() {
    $(document).on("click", ".js-cost-filter", function () {
        costState.view.filter = $(this).data("filter");
        $(".js-cost-filter").removeClass("active");
        $(this).addClass("active");
        renderRecipeTable();
    });
    $(document).on("input", "#txtRecipeSearch", function () { costState.view.q = $(this).val(); renderRecipeTable(); });
    $(document).on("change", "#ddlRecipeSort", function () { costState.view.sort = $(this).val(); renderRecipeTable(); });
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
    $(document).on("click", ".js-update-price", function () { openPriceUpdate($(this).data("id")); });

    // Düzenleyici
    $("#txtRecipeName, #ddlRecipeProduct, #txtRecipeYield, #txtRecipeProfit").on("input change", renderRecipeResult);
    $("#ddlRecipeProduct").on("change", function () {
        var p = costState.productMap[$(this).val()];
        if (p && !$("#txtRecipeName").val().trim()) $("#txtRecipeName").val(p.name);
        if ($("#recipeImport").is(":visible")) closeRecipeImport();
        updateRecipeImportBanner();
        renderRecipeResult();
    });

    // Reçeteden aktarma
    $(document).on("click", ".js-recipe-from-kitchen", function () { openRecipeModal(null, $(this).data("id")); });
    $("#btnOpenRecipeImport").on("click", openRecipeImport);
    $("#btnCancelRecipeImport").on("click", closeRecipeImport);
    $("#btnApplyRecipeImport").on("click", applyRecipeImport);
    $("#txtRecipeYield").on("input", function () { $("#txtImportYield").val($(this).val()); });
    $("#txtImportYield").on("input", function () { $("#txtRecipeYield").val($(this).val()); renderRecipeResult(); });
    $("#recipeImportRows").on("change", ".js-imp-use", function () {
        importState.rows[$(this).closest(".import-row").data("idx")].use = this.checked;
        renderImportRows();
    });
    $("#recipeImportRows").on("change", ".js-imp-ing", function () {
        var row = importState.rows[$(this).closest(".import-row").data("idx")];
        row.ingredientId = $(this).val();
        refreshImportQty(row);
        if (Number(row.qty) > 0) row.use = true;
        renderImportRows();
    });
    $("#recipeImportRows").on("change", ".js-imp-unit", function () {
        var row = importState.rows[$(this).closest(".import-row").data("idx")];
        row.newUnit = $(this).val();
        refreshImportQty(row);
        renderImportRows();
    });
    $("#recipeImportRows").on("input", ".js-imp-qty", function () {
        var row = importState.rows[$(this).closest(".import-row").data("idx")];
        row.qty = $(this).val() === "" ? null : Number($(this).val());
        row.qtyEdited = true;
    });
    $("#recipeImportRows").on("change", ".js-imp-qty", function () { renderImportRows(); });
    $("#recipeImportRows").on("input", ".js-imp-name", function () { importState.rows[$(this).closest(".import-row").data("idx")].newName = $(this).val(); });
    $("#recipeImportRows").on("input", ".js-imp-price", function () { importState.rows[$(this).closest(".import-row").data("idx")].price = $(this).val(); });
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
        $("#recipeLines .recipe-line:last .lz-combo-input").trigger("focus");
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
    $("#recipeResult").on("input", "#txtNewMenuPrice", function () {
        editingRecipe.newPrice = $(this).val();
        var items = editingRecipe.items.filter(function (i) { return i.ingredientId && Number(i.quantity) > 0; });
        var res = CostCalc.calc({ yield: editingRecipe.yield, profitPercent: editingRecipe.profitPercent, items: items }, costState.data, costState.ingredientMap);
        $("#newPriceInfo").html(priceInfoText(res, $(this).val()));
    });
    $("#recipeResult").on("keydown", "#txtNewMenuPrice", function (e) { if (e.key === "Enter") { e.preventDefault(); $("#recipeResult .js-apply-price").trigger("click"); } });
    $("#recipeResult").on("click", ".js-apply-price", function () {
        var price = Number($("#txtNewMenuPrice").val());
        if (!(price > 0 && price <= 1000000)) { failAlert({ message: "Geçerli bir satış fiyatı yazın." }); return; }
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
        var changed = old && (Number(old.unitPrice) !== Number(payload.unitPrice) || Number(old.wastePercent) !== Number(payload.wastePercent));
        var before = changed && old.usedIn ? recipesUsing(id) : null;
        var oldCopy = old ? $.extend({}, old) : null;
        saveIngredient(payload, function (res) {
            ingredientModal.hide();
            loadCostData(function () {
                if (before && before.length) showIngredientImpact(oldCopy, costState.ingredientMap[id], before);
                else toast("success", res.message);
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
            monthlyPortions: manual ? parseInt(portions, 10) : "",
            packagingCost: $("#txtPackaging").val() || 0
        }, function (res) {
            if (!res.success) { failAlert(res); return; }
            loadCostData(function () { toast("success", res.message); });
        }).fail(function () { failAlert(); });
    });
}
