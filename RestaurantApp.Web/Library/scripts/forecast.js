// SATIŞ TAHMİNİ (Views/Forecast/Index.cshtml, ForecastController.GetLatest)
// Tahminleri tools/sales-forecast aracı üretir; bu sayfa yalnız son çalışmayı gösterir. Hiçbir kaydı değiştirmez.
// Sayfa restoran sahibi için sade dille yazılır: yarın ne kadar satılır, tahmin ne kadar güvenilir.
// Yöntem adları ve hata ölçüleri yalnız kapalı "Teknik ayrıntılar" bölümündedir.

var FC_METHODS = ["gecen_hafta", "hareketli_ort", "gbdt"];   // ForecastController.Methods ile aynı
var FC_LABELS = { gecen_hafta: "Geçen haftanın aynı günü", hareketli_ort: "Hareketli ortalama", gbdt: "Gradyan artırmalı ağaç (GBDT)" };
var FC_MIN_DAYS = 21;
var FC_TOP = 10;
var fcData = null, fcShowAll = false, fcCategory = "", fcSort = { key: "p", desc: true };

function fcEsc(s) { return $("<div>").text(s === null || s === undefined ? "" : String(s)).html(); }
function fcNum(v, d) { return (Number(v) || 0).toLocaleString("tr-TR", { maximumFractionDigits: d === undefined ? 1 : d }); }
function fcMoney(v) { return (Number(v) || 0).toLocaleString("tr-TR", { maximumFractionDigits: 0 }) + " ₺"; }
function fcDate(iso, withDay) {
    var d = new Date(iso + (iso.length === 10 ? "T00:00:00" : ""));
    return d.toLocaleDateString("tr-TR", withDay ? { day: "numeric", month: "long", weekday: "long" } : { day: "numeric", month: "long", year: "numeric" });
}
function fcDayWord(iso) {
    var t = new Date(); t.setHours(0, 0, 0, 0);
    var d = new Date(iso + "T00:00:00");
    var diff = Math.round((d - t) / 86400000);
    return diff === 0 ? "Bugün" : diff === 1 ? "Yarın" : fcDate(iso, true);
}
$(function () {
    $("#btnRefresh").on("click", fcLoad);
    $(document).on("input", "#fcSearch", fcRenderTable);
    $(document).on("click", "#fcShowAll", function () { fcShowAll = !fcShowAll; fcRenderTable(); });
    $(document).on("click", ".fc-chip", function () {
        fcCategory = String($(this).data("cat"));
        $(".fc-chip").removeClass("is-active");
        $(this).addClass("is-active");
        fcRenderTable();
    });
    $(document).on("click", ".fc-sort", function () {
        var key = $(this).data("key");
        // Aynı sütuna tekrar basınca yön değişir; ada göre A-Z, sayılar büyükten küçüğe başlar
        fcSort = { key: key, desc: fcSort.key === key ? !fcSort.desc : key !== "name" };
        fcRenderTable();
    });
    fcLoad();
});

function fcLoad() {
    $("#fcBody").html(lzLoader("Tahminler yükleniyor…"));
    $.getJSON("/Forecast/GetLatest", function (res) {
        if (!res.success) {
            $("#fcBody").html('<div class="alert alert-warning">' + fcEsc(res.message) + '</div>');
            return;
        }
        fcData = res.data;
        if (fcData) fcData.reportObj = fcData.report ? JSON.parse(fcData.report) : {};
        fcRender();
    }).fail(function () { $("#fcBody").html('<div class="alert alert-warning">Sunucuya ulaşılamadı.</div>'); });
}

// Ürün için gösterilecek tahmin (önerilen yöntem; yoksa olan ilk yöntem), tam sayı porsiyon
function fcPortions(f) {
    var v = f.recommended;
    if (v === null || v === undefined) {
        for (var i = 0; i < FC_METHODS.length && (v === null || v === undefined); i++) v = f.methods[FC_METHODS[i]];
    }
    return v === null || v === undefined ? null : Math.round(v);
}

function fcRender() {
    if (!fcData) { $("#fcBody").html(fcEmpty()); return; }
    var d = fcData, r = d.reportObj;
    var dayWord = fcDayWord(d.forecastDate);
    var items = d.forecasts.map(function (f) { return { f: f, p: fcPortions(f) }; }).filter(function (x) { return x.p !== null; });
    // Porsiyon toplamı yalnız mutfakta hazırlanan ürünlerden; içecekler ayrıca adet olarak söylenir
    var totalPortions = items.reduce(function (s, x) { return s + (x.f.byPiece ? 0 : x.p); }, 0);
    var totalPieces = items.reduce(function (s, x) { return s + (x.f.byPiece ? x.p : 0); }, 0);
    var totalRevenue = items.reduce(function (s, x) { return s + x.p * (x.f.price || 0); }, 0);
    var trust = fcTrust(d, r);

    var html = "";
    if (d.isStale) {
        html += '<div class="fc-alert"><i class="fa-solid fa-clock-rotate-left"></i><div><b>Bu tahmin eski.</b> En son ' +
            fcDate(d.forecastDate, true) + ' için hesaplandı. Güncel tahmin için tahmin programının bugün çalışması gerekiyor.</div></div>';
    }

    if (!items.length) {
        html += fcNotEnough(d, r);
    } else {
        html += '<div class="fc-hero"><div><span class="fc-hero-label">' + (dayWord === "Bugün" || dayWord === "Yarın" ? dayWord + ' · ' : '') + fcDate(d.forecastDate, true) + '</span>' +
            '<div class="fc-hero-title">Yaklaşık <b>' + fcNum(totalPortions, 0) + ' porsiyon</b> satış bekleniyor</div>' +
            (totalPieces > 0 ? '<div class="fc-hero-extra">Ayrıca yaklaşık <b>' + fcNum(totalPieces, 0) + ' adet</b> içecek ve paketli ürün</div>' : '') +
            '<p class="fc-hero-sub">Geçmiş satışlarınıza bakılarak hesaplandı. Kesin değildir; hazırlık yaparken yol gösterici olarak kullanın.</p></div>' +
            '<div class="fc-hero-nums">' +
            '<div><span>Tahmini ciro</span><b>' + fcMoney(totalRevenue) + '</b></div>' +
            '<div><span>Güvenilirlik</span><b>' + (trust ? trust.level.label : "Ölçülemedi") + '</b></div>' +
            '</div></div>';

        html += '<div class="card p-3 p-md-4 mb-3">' +
            '<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">' +
            '<div class="fc-title mb-0"><i class="fa-solid fa-utensils me-2"></i>' + dayWord + ' hangi üründen ne kadar satılır?</div>' +
            '<input type="search" class="form-control form-control-sm" id="fcSearch" placeholder="Ürün ara…" style="max-width:220px" /></div>' +
            fcChips(items) + '<div id="fcTable"></div></div>' + fcTrustCard(d, r);
    }

    fcShowAll = false;
    html += fcTechCard(d, r);
    $("#fcBody").html(html);
    fcRenderTable();
}

// Kategori süzgeci; seçili kategori yeni veride yoksa "Tümü"ne dönülür
function fcChips(items) {
    var cats = [];
    items.forEach(function (x) { if (x.f.category && cats.indexOf(x.f.category) < 0) cats.push(x.f.category); });
    cats.sort(function (a, b) { return a.localeCompare(b, "tr"); });
    if (cats.indexOf(fcCategory) < 0) fcCategory = "";
    if (cats.length < 2) return "";
    return '<div class="fc-chips">' + [""].concat(cats).map(function (cat) {
        return '<button type="button" class="fc-chip' + (cat === fcCategory ? " is-active" : "") + '" data-cat="' + fcEsc(cat).replace(/"/g, "&quot;") + '">' +
            (cat ? fcEsc(cat) : "Tümü") + '</button>';
    }).join("") + '</div>';
}

function fcSorted(list) {
    var dir = fcSort.desc ? -1 : 1;
    return list.slice().sort(function (a, b) {
        var d = fcSort.key === "name" ? a.f.name.localeCompare(b.f.name, "tr") : a[fcSort.key] - b[fcSort.key];
        return d * dir || a.f.name.localeCompare(b.f.name, "tr");
    });
}

function fcRenderTable() {
    if (!fcData || !$("#fcTable").length) return;
    var q = ($("#fcSearch").val() || "").toLocaleLowerCase("tr-TR").trim();
    var all = fcData.forecasts
        .map(function (f) {
            var p = fcPortions(f), last = f.lastWeekActual || 0;
            return { f: f, p: p, last: last, diff: p - last, revenue: p * (f.price || 0) };
        })
        .filter(function (x) {
            return x.p !== null && (!fcCategory || x.f.category === fcCategory) &&
                (!q || x.f.name.toLocaleLowerCase("tr-TR").indexOf(q) >= 0);
        });

    // Satış beklenmeyen (0) ürünler aramada gösterilir, yoksa altta tek satırda toplanır
    var zero = q ? [] : all.filter(function (x) { return x.p === 0; });
    var shown = q ? all : all.filter(function (x) { return x.p > 0; });
    // Mutfakta hazırlanan ürünler üstte; içecek gibi adetle satılanlar ayrı bölümde, adet olarak
    var food = fcSorted(shown.filter(function (x) { return !x.f.byPiece; }));
    var pieces = fcSorted(shown.filter(function (x) { return x.f.byPiece; }));
    // Varsayılan olarak ilk satırlar; "Tümünü göster" ile hepsi
    var canCollapse = !q && food.length > FC_TOP;
    var list = canCollapse && !fcShowAll ? food.slice(0, FC_TOP) : food;

    var html = "";
    if (food.length) html += fcTable("Ürün", "porsiyon", list, food);
    if (canCollapse) {
        html += '<button type="button" class="btn btn-outline-purple btn-sm w-100 mt-2" id="fcShowAll">' + (fcShowAll
            ? '<i class="fa-solid fa-chevron-up me-1"></i>Daha az göster'
            : '<i class="fa-solid fa-chevron-down me-1"></i>Tümünü göster (' + (food.length - FC_TOP) + ' ürün daha)') + '</button>';
    }
    if (pieces.length) html += (food.length ? '<div class="mt-4"></div>' : '') + fcTable("İçecek ve paketli ürün", "adet", pieces, pieces);
    if (zero.length) {
        html += '<details class="fc-zero"><summary>Satış beklenmeyen ' + zero.length + ' ürün</summary><p>' +
            zero.map(function (x) { return fcEsc(x.f.name); }).join(", ") + '</p></details>';
    }
    $("#fcTable").html(html || '<div class="text-center text-muted small py-3">Uygun ürün bulunamadı.</div>');
}

function fcTrend(diff) {
    return diff > 0 ? '<span class="fc-trend is-up"><i class="fa-solid fa-arrow-up"></i>' + diff + '</span>'
        : diff < 0 ? '<span class="fc-trend is-down"><i class="fa-solid fa-arrow-down"></i>' + Math.abs(diff) + '</span>'
        : '<span class="fc-trend">aynı</span>';
}

// rows: ekrandaki satırlar; all: toplam satırına giren bütün ürünler (gizlenenler dahil)
function fcTable(title, unit, rows, all) {
    function th(key, label, cls) {
        var on = fcSort.key === key;
        return '<th class="' + cls + '"' + (on ? ' aria-sort="' + (fcSort.desc ? "descending" : "ascending") + '"' : '') + '>' +
            '<button type="button" class="fc-sort' + (on ? " is-on" : "") + '" data-key="' + key + '">' + label +
            '<i class="fa-solid ' + (on ? (fcSort.desc ? "fa-sort-down" : "fa-sort-up") : "fa-sort") + '"></i></button></th>';
    }
    function sum(key) { return all.reduce(function (s, x) { return s + x[key]; }, 0); }
    var max = Math.max.apply(null, all.map(function (x) { return x.p; }).concat([1]));

    return '<div class="fc-table-wrap"><table class="fc-table"><thead><tr>' +
        th("name", title, "") + '<th class="fc-c-cat">Kategori</th>' + th("p", "Tahmin (" + unit + ")", "fc-c-p") +
        th("last", "Geçen hafta", "fc-n") + th("diff", "Fark", "fc-n") + th("revenue", "Tahmini ciro", "fc-n fc-c-rev") +
        '</tr></thead><tbody>' +
        rows.map(function (x) {
            return '<tr><td class="fc-c-name">' + fcEsc(x.f.name) + (!x.f.isAvailable ? '<span class="fc-flag">satışta değil</span>' : '') + '</td>' +
                '<td class="fc-c-cat">' + fcEsc(x.f.category || "-") + '</td>' +
                '<td class="fc-c-p"><div class="fc-p"><b>' + x.p + '</b><span class="fc-p-bar"><span style="width:' + (x.p / max * 100) + '%"></span></span></div></td>' +
                '<td class="fc-n">' + x.last + '</td><td class="fc-n">' + fcTrend(x.diff) + '</td>' +
                '<td class="fc-n fc-c-rev">' + fcMoney(x.revenue) + '</td></tr>';
        }).join("") +
        '</tbody><tfoot><tr><td>Toplam <small>' + all.length + ' ürün</small></td><td class="fc-c-cat"></td><td class="fc-c-p">' + fcNum(sum("p"), 0) + '</td>' +
        '<td class="fc-n">' + fcNum(sum("last"), 0) + '</td><td class="fc-n">' + fcTrend(sum("diff")) + '</td><td class="fc-n fc-c-rev">' + fcMoney(sum("revenue")) + '</td></tr></tfoot></table></div>';
}

// Güvenilirlik: test döneminde önerilen yöntemin günlük toplam porsiyondaki ortalama sapması, günlük ortalama porsiyona oranla.
// Tahmin aracı porsiyonu (yemekler) ve adedi (içecekler, dailyTotalPieces) ayrı toplar; seviye porsiyona göre verilir.
// Ürün bazında sapma (çoğu ürün günde 1-2 porsiyon satıldığı için oransal olarak büyük görünür) ek bilgi olarak verilir.
function fcTrust(d, r) {
    var t = r.test, m = d.recommendedMethod;
    if (!t || !m || t.mae[m] === undefined || t.mae[m] === null) return null;
    var pts = 0, actual = 0;
    (t.perProduct || []).forEach(function (p) { pts += p.points; actual += p.actualTotal; });
    var res = { productErr: t.mae[m], productAvg: pts ? actual / pts : 0, days: null };
    if (t.dailyTotal && t.dailyTotal.mae[m] !== undefined && t.dailyTotal.meanActual > 0) {
        res.days = t.dailyTotal.days;
        res.dayErr = t.dailyTotal.mae[m];
        res.dayAvg = t.dailyTotal.meanActual;
        res.ratio = res.dayErr / res.dayAvg;
        var tp = t.dailyTotalPieces;
        if (tp && tp.mae[m] !== undefined && tp.meanActual > 0) { res.pieceErr = tp.mae[m]; res.pieceAvg = tp.meanActual; }
    } else {
        res.ratio = res.productAvg > 0 ? res.productErr / res.productAvg / 3 : 1;   // eski raporlar: kabaca
    }
    res.level = res.ratio <= 0.1 ? { key: "high", label: "Yüksek" } : res.ratio <= 0.2 ? { key: "mid", label: "Orta" } : { key: "low", label: "Düşük" };
    return res;
}

function fcTrustCard(d, r) {
    var tr = fcTrust(d, r);
    var html = '<div class="card p-3 p-md-4"><div class="fc-title"><i class="fa-solid fa-circle-check me-2"></i>Tahmin ne kadar güvenilir?</div>';
    if (!tr) {
        return html + '<p class="small text-muted mb-0">Henüz ölçülemedi. Tahminin ne kadar tuttuğunu görmek için en az ' + FC_MIN_DAYS +
            ' günlük satış gerekiyor; şu an ' + fcNum(r.activeDays || 0, 0) + ' gün var. O zamana kadar sayıları kabaca bir fikir olarak kullanın.</p></div>';
    }
    var testDays = Math.round((new Date(r.split.testEnd) - new Date(r.split.testStart)) / 86400000) + 1;
    html += '<span class="fc-trust is-' + tr.level.key + '">' + tr.level.label + '</span>';
    if (tr.days) {
        html += '<p class="small mb-2 mt-2">Son ' + testDays + ' günde denendiğinde, günün toplam satışı için yapılan tahmin ortalama <b>±' + fcNum(tr.dayErr, 0) +
            ' porsiyon</b> şaştı. Bu dönemde günde ortalama ' + fcNum(tr.dayAvg, 0) + ' porsiyon satıldı, yani yaklaşık <b>%' + fcNum(tr.ratio * 100, 0) + '</b> sapma.</p>';
        if (tr.pieceErr !== undefined) {
            html += '<p class="small mb-2">İçeceklerde günlük toplam ortalama <b>±' + fcNum(tr.pieceErr, 0) + ' adet</b> şaştı (günde ortalama ' +
                fcNum(tr.pieceAvg, 0) + ' adet).</p>';
        }
    }
    var pErr = tr.productErr < 1 ? "1 porsiyondan (içeceklerde 1 adetten) az" : "±" + fcNum(tr.productErr, 0) + " porsiyon ya da adet";
    return html + '<p class="small text-muted mb-0">Tek tek ürünlerde tahmin ortalama ' + pErr + ' şaşıyor. Az satan ürünlerde bu doğal; ' +
        'satış geçmişi uzadıkça tahminler iyileşir.</p></div>';
}

function fcNotEnough(d, r) {
    var days = r.activeDays || 0;
    return '<div class="card p-4 mb-3"><div class="fc-empty">' +
        '<div class="fc-empty-icon"><i class="fa-solid fa-hourglass-half"></i></div>' +
        '<h6 class="fw-bold">Tahmin için biraz daha satış gerekiyor</h6>' +
        '<p class="text-muted small mb-2">Tahmin, geçmiş satışlarınıza bakarak hesaplanır. Şu an sistemde <b>' + fcNum(days, 0) + ' günlük</b> satış var' +
        (days < 7 ? '; en az bir haftalık satış girildiğinde ilk tahminler görünmeye başlar.' : ', ama son günlerde satış olmadığı için ' + fcDayWord(d.forecastDate).toLocaleLowerCase("tr-TR") + ' için tahmin çıkarılamadı.') + '</p>' +
        '<p class="text-muted small mb-0">Siparişleri sistemden almaya devam ettikçe bu sayfa kendiliğinden dolacak.</p>' +
        '</div></div>';
}

// Teknik ayrıntılar (yöntem karşılaştırması): kapalı başlar; sunum ve raporlama içindir
function fcTechCard(d, r) {
    var html = '<details class="card fc-tech mt-3"><summary><i class="fa-solid fa-flask me-2"></i>Teknik ayrıntılar <small>yöntem karşılaştırması</small></summary><div class="fc-tech-body">';
    html += '<p class="small text-muted">Tahmin programı üç yöntemi aynı ürün ve günlerde dener ve geçmişte en az şaşanı seçer. ' +
        'Seçim, en son dönemden önceki günlerde yapılır; en son dönem yalnızca sonucu ölçmek için ayrılır. ' +
        'Hata, bir ürünün günlük tahmininin ortalama kaç porsiyon (içeceklerde adet) şaştığıdır (MAE); küçük olan daha iyidir.</p>';

    var t = r.test;
    if (t) {
        var best = null;
        Object.keys(t.mae).forEach(function (m) { if (t.mae[m] !== null && (best === null || t.mae[m] < t.mae[best])) best = m; });
        var max = Math.max.apply(null, Object.keys(t.mae).map(function (m) { return t.mae[m] || 0; })) || 1;
        html += '<div class="small text-muted mb-2">Ölçüm dönemi: ' + fcDate(r.split.testStart) + ' – ' + fcDate(r.split.testEnd) + ' (' + fcNum(t.points, 0) + ' ürün-gün)</div>';
        FC_METHODS.forEach(function (m) {
            if (t.mae[m] === undefined || t.mae[m] === null) return;
            html += '<div class="fc-bar' + (m === best ? " is-best" : "") + '"><div class="fc-bar-head"><span>' + FC_LABELS[m] +
                (m === d.recommendedMethod ? ' <em>kullanılan</em>' : '') + '</span><b>' + fcNum(t.mae[m], 2) + '</b></div>' +
                '<div class="fc-bar-track"><span style="width:' + (t.mae[m] / max * 100) + '%"></span></div></div>';
        });
        var imp = r.improvement && r.improvement.gbdt;
        if (imp) {
            var txt = imp.pct !== undefined ? "%" + fcNum(imp.pct, 1) : fcNum(imp.absDiff, 2) + " porsiyon/adet";
            html += '<p class="small mb-0 mt-2">GBDT, "geçen haftanın aynı günü" yöntemine göre <b>' + txt + '</b> daha az hata yaptı ' +
                '(hedef en az %' + r.targetPct + ': ' + (r.targetMet ? "sağlandı" : "sağlanmadı") + ').</p>';
        }
    } else {
        html += '<p class="small mb-0">Karşılaştırma için yeterli satış geçmişi yok (' + fcNum(r.activeDays || 0, 0) + ' gün; en az ' + FC_MIN_DAYS + ' gün gerekir).</p>';
    }
    var notes = (r.notes || []);
    if (notes.length) html += '<ul class="fc-tech-notes">' + notes.map(function (n) { return '<li>' + fcEsc(n) + '</li>'; }).join("") + '</ul>';
    html += '<div class="small text-muted mt-2">Hesaplandı: ' + new Date(d.createdDate).toLocaleString("tr-TR") + ' · Sonuçlar yalnızca bu işletmenin verisiyle sınırlıdır.</div>';
    return html + '</div></details>';
}

function fcEmpty() {
    return '<div class="card p-4"><div class="fc-empty">' +
        '<div class="fc-empty-icon"><i class="fa-solid fa-arrow-trend-up"></i></div>' +
        '<h6 class="fw-bold">Henüz tahmin yok</h6>' +
        '<p class="text-muted small">Tahminler, restoran bilgisayarında çalışan satış tahmini programı tarafından hazırlanır. ' +
        'Program her gün geçmiş satışlarınıza bakıp ertesi günün tahminini buraya gönderir.</p>' +
        '<p class="text-muted small mb-0">Kurulum için <code>tools/sales-forecast</code> klasöründeki talimatlara bakın.</p>' +
        '</div></div>';
}
