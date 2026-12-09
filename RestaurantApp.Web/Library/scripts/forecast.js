// SATIŞ TAHMİNİ (Views/Forecast/Index.cshtml, ForecastController.GetLatest)
// Tahminleri tools/sales-forecast aracı üretir; bu sayfa yalnız son çalışmayı gösterir. Hiçbir kaydı değiştirmez.
// Sayfa restoran sahibi için sade dille yazılır: yarın ne kadar satılır, ne hazırlanmalı, tahmin ne kadar güvenilir.
// Yöntem adları ve hata ölçüleri yalnız kapalı "Teknik ayrıntılar" bölümündedir.

var FC_METHODS = ["gecen_hafta", "hareketli_ort", "gbdt"];   // ForecastController.Methods ile aynı
var FC_LABELS = { gecen_hafta: "Geçen haftanın aynı günü", hareketli_ort: "Hareketli ortalama", gbdt: "Gradyan artırmalı ağaç (GBDT)" };
var FC_MIN_DAYS = 21;
var FC_TOP = 12;
var fcData = null, fcShowAll = false;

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
// İçecek gibi adetle satılan ürünler (kategorisi "Adetle satılır") porsiyon değil adet olarak gösterilir
function fcUnit(f) { return f.byPiece ? "adet" : "porsiyon"; }
function fcUnitQty(q, unit) {
    if (unit === "kg" && q < 1) return fcNum(q * 1000, 0) + " g";
    if (unit === "lt" && q < 1) return fcNum(q * 1000, 0) + " ml";
    return fcNum(q, unit === "adet" ? 0 : 1) + " " + unit;
}

$(function () {
    $("#btnRefresh").on("click", fcLoad);
    $(document).on("input", "#fcSearch", fcRenderTable);
    $(document).on("click", "#fcShowAll", function () { fcShowAll = true; fcRenderTable(); });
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
    var needCost = d.ingredientNeeds.reduce(function (s, n) { return s + n.cost; }, 0);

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
            (needCost > 0 ? '<div><span>Malzeme tutarı</span><b>' + fcMoney(needCost) + '</b></div>' : '') +
            '</div></div>';

        // Telefonda güvenilirlik ve malzeme kartları listenin üstünde (order-*), geniş ekranda sağda
        html += '<div class="row g-3">' +
            '<div class="col-xl-8 order-2 order-xl-1"><div class="card p-3 p-md-4 h-100">' +
            '<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">' +
            '<div class="fc-title mb-0"><i class="fa-solid fa-utensils me-2"></i>' + dayWord + ' hangi üründen ne kadar satılır?</div>' +
            '<input type="search" class="form-control form-control-sm" id="fcSearch" placeholder="Ürün ara…" style="max-width:220px" /></div>' +
            '<p class="small text-muted mb-3">Yanındaki sayı, geçen hafta aynı gün o üründen kaç porsiyon (içeceklerde kaç adet) sattığınızı gösterir.</p>' +
            '<div id="fcTable"></div></div></div>' +
            '<div class="col-xl-4 order-1 order-xl-2 d-flex flex-column gap-3">' + fcTrustCard(d, r) + fcNeedsCard(d, dayWord) + '</div>' +
            '</div>';
    }

    html += fcTechCard(d, r);
    $("#fcBody").html(html);
    fcRenderTable();
}

function fcRenderTable() {
    if (!fcData || !$("#fcTable").length) return;
    var q = ($("#fcSearch").val() || "").toLocaleLowerCase("tr-TR").trim();
    var all = fcData.forecasts
        .map(function (f) { return { f: f, p: fcPortions(f) }; })
        .filter(function (x) { return x.p !== null && (!q || x.f.name.toLocaleLowerCase("tr-TR").indexOf(q) >= 0); });
    // Mutfakta hazırlanan ürünler üstte; içecek gibi adetle satılanlar ayrı bölümde, adet olarak
    var food = all.filter(function (x) { return !x.f.byPiece; });
    var pieces = all.filter(function (x) { return x.f.byPiece; });

    // Satış beklenmeyen (0) ürünler aramada gösterilir, yoksa altta tek satırda toplanır
    var list = q ? food : food.filter(function (x) { return x.p > 0; });
    var zero = q ? [] : all.filter(function (x) { return x.p === 0; });
    // Varsayılan olarak en çok satılacak ürünler; "Tümünü göster" ile hepsi
    var hidden = !q && !fcShowAll && list.length > FC_TOP ? list.length - FC_TOP : 0;
    if (hidden) list = list.slice(0, FC_TOP);
    var pieceList = q ? pieces : pieces.filter(function (x) { return x.p > 0; });

    var rows = fcRows(list);
    if (hidden) {
        rows += '<button type="button" class="btn btn-outline-purple btn-sm w-100 mt-3" id="fcShowAll"><i class="fa-solid fa-chevron-down me-1"></i>Tümünü göster (' + hidden + ' ürün daha)</button>';
    }
    if (pieceList.length) {
        rows += '<div class="fc-sub-title"><i class="fa-solid fa-bottle-water me-2"></i>İçecek ve paketli ürünler <small>adet</small></div>' + fcRows(pieceList);
    }
    if (zero.length && !hidden) {
        rows += '<details class="fc-zero"><summary>Satış beklenmeyen ' + zero.length + ' ürün</summary><p>' +
            zero.map(function (x) { return fcEsc(x.f.name); }).join(", ") + '</p></details>';
    }
    $("#fcTable").html(rows || '<div class="text-center text-muted small py-3">Aramaya uyan ürün yok.</div>');
}

function fcRows(list) {
    var max = Math.max.apply(null, list.map(function (x) { return x.p; }).concat([1]));
    return list.map(function (x) {
        var f = x.f, last = f.lastWeekActual || 0, diff = x.p - last;
        var trend = diff > 0 ? '<span class="fc-trend is-up" title="Geçen haftadan fazla"><i class="fa-solid fa-arrow-up"></i>' + diff + '</span>'
            : diff < 0 ? '<span class="fc-trend is-down" title="Geçen haftadan az"><i class="fa-solid fa-arrow-down"></i>' + Math.abs(diff) + '</span>'
            : '<span class="fc-trend">aynı</span>';
        return '<div class="fc-row">' +
            '<div class="fc-row-name"><b>' + fcEsc(f.name) + '</b>' +
            (!f.isAvailable ? '<span class="fc-flag">şu an satışta değil</span>' : '') +
            '<small>' + fcEsc(f.category || "") + '</small></div>' +
            '<div class="fc-row-bar"><span style="width:' + (x.p / max * 100) + '%"></span></div>' +
            '<div class="fc-row-num"><b>' + x.p + '</b><small>' + fcUnit(f) + '</small></div>' +
            '<div class="fc-row-last"><small>geçen hafta</small>' + last + ' ' + trend + '</div>' +
            '</div>';
    }).join("");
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

function fcNeedsCard(d, dayWord) {
    var html = '<div class="card p-3 p-md-4"><div class="fc-title"><i class="fa-solid fa-basket-shopping me-2"></i>' + dayWord + ' için gereken malzeme</div>';
    if (!d.ingredientNeeds.length) {
        return html + '<p class="small text-muted mb-0">Ürünlerinizin malzemelerini <a href="/Cost/Index" class="text-brand fw-semibold">Maliyet Hesaplama</a> ' +
            'sayfasında girerseniz, burada ' + dayWord.toLocaleLowerCase("tr-TR") + ' için ne kadar malzeme gerektiği de görünür.</p></div>';
    }
    var total = d.ingredientNeeds.reduce(function (s, n) { return s + n.cost; }, 0);
    html += '<p class="small text-muted mb-2">Malzemesi girilmiş ' + d.recipeProductCount + ' ürünün tahminine göre (fire dahil).</p><ul class="fc-needs">' +
        d.ingredientNeeds.map(function (n) {
            return '<li><div><b>' + fcEsc(n.name) + '</b><small>' + fcEsc(n.products.join(", ")) + '</small></div><div class="text-end"><b>' +
                fcUnitQty(n.quantity, n.unit) + '</b><small>' + fcMoney(n.cost) + '</small></div></li>';
        }).join("") + '</ul><div class="fc-needs-total"><span>Toplam</span><b>' + fcMoney(total) + '</b></div>';
    return html + '</div>';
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
