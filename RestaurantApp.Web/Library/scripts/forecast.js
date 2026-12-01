// SATIŞ TAHMİNİ (Views/Forecast/Index.cshtml, ForecastController.GetLatest)
// Tahminleri tools/sales-forecast aracı üretir; bu sayfa yalnız son çalışmayı gösterir. Hiçbir kaydı değiştirmez.

var FC_METHODS = ["gecen_hafta", "hareketli_ort", "gbdt"];   // ForecastController.Methods ile aynı
var FC_LABELS = { gecen_hafta: "Geçen haftanın aynı günü", hareketli_ort: "Hareketli ortalama", gbdt: "Gradyan artırmalı ağaç" };
var FC_SHORT = { gecen_hafta: "Geçen hafta", hareketli_ort: "Hareketli ort.", gbdt: "GBDT" };
var FC_LEVELS = {
    yok: { label: "Yetersiz", cls: "is-none", text: "Yöntemleri karşılaştırmaya yetecek satış geçmişi yok; başarım raporlanmadı." },
    basit: { label: "Sınırlı", cls: "is-basic", text: "Geçmiş kısa; yalnız temel yöntemler karşılaştırıldı." },
    tam: { label: "Yeterli", cls: "is-full", text: "Üç yöntem de karşılaştırıldı." }
};
var fcData = null;

function fcEsc(s) { return $("<div>").text(s === null || s === undefined ? "" : String(s)).html(); }
function fcNum(v, d) { return (Number(v) || 0).toLocaleString("tr-TR", { maximumFractionDigits: d === undefined ? 1 : d }); }
function fcMoney(v) { return (Number(v) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺"; }
function fcDate(iso, withDay) {
    var d = new Date(iso + (iso.length === 10 ? "T00:00:00" : ""));
    return d.toLocaleDateString("tr-TR", withDay ? { day: "numeric", month: "long", weekday: "long" } : { day: "numeric", month: "long", year: "numeric" });
}
function fcUnitQty(q, unit) {
    if (unit === "kg" && q < 1) return fcNum(q * 1000, 0) + " g";
    if (unit === "lt" && q < 1) return fcNum(q * 1000, 0) + " ml";
    return fcNum(q, unit === "adet" ? 0 : 2) + " " + unit;
}

$(function () {
    $("#btnRefresh").on("click", fcLoad);
    $(document).on("input", "#fcSearch", fcRenderTable);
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

function fcRender() {
    if (!fcData) { $("#fcBody").html(fcEmpty()); return; }
    var d = fcData, r = d.reportObj, lvl = FC_LEVELS[d.dataLevel] || FC_LEVELS.yok;
    var total = d.forecasts.reduce(function (s, f) { return s + (f.recommended ? Math.round(f.recommended) : 0); }, 0);

    var html = "";
    if (d.isStale) {
        html += '<div class="fc-alert"><i class="fa-solid fa-clock-rotate-left"></i><div><b>Bu tahmin güncel değil.</b> Son tahmin ' + fcDate(d.forecastDate, true) +
            ' günü içindi. Tahmin aracı her gün kapanıştan sonra çalıştırılmalı.</div></div>';
    }

    html += '<div class="row g-3 mb-3">' +
        fcStat("Tahmin edilen gün", fcDate(d.forecastDate, true), "Hesaplandı: " + new Date(d.createdDate).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) +
        fcStat("Beklenen toplam", total ? fcNum(total, 0) + " porsiyon" : "–", d.forecasts.length + " ürün") +
        fcStat("Veri durumu", '<span class="fc-level ' + lvl.cls + '">' + lvl.label + '</span>', fcNum(r.activeDays || 0, 0) + " açık gün, " + fcNum(r.totalPortions || 0, 0) + " porsiyon") +
        fcStat("Önerilen yöntem", d.recommendedMethod ? FC_SHORT[d.recommendedMethod] : "–",
            d.dataLevel === "yok" ? "Karşılaştırma yapılamadı" : "Doğrulama döneminde en düşük hata") +
        '</div>';

    html += '<div class="row g-3">' +
        '<div class="col-xl-8"><div class="card p-3 p-md-4 h-100">' +
        '<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">' +
        '<div class="fc-title mb-0"><i class="fa-solid fa-utensils me-2"></i>Ürün bazında tahmin</div>' +
        '<input type="search" class="form-control form-control-sm" id="fcSearch" placeholder="Ürün ara…" style="max-width:220px" /></div>' +
        '<div id="fcTable"></div>' +
        '<p class="small text-muted mt-3 mb-0"><i class="fa-solid fa-circle-info me-1"></i>Tahmin, ürünün o gün kaç porsiyon satılabileceğine dair bir öneridir; sistemdeki stok, üretim ya da fiyat kayıtlarını değiştirmez.</p>' +
        '</div></div>' +
        '<div class="col-xl-4 d-flex flex-column gap-3">' + fcMethodsCard(d, r, lvl) + fcNeedsCard(d) + '</div>' +
        '</div>';

    $("#fcBody").html(html);
    fcRenderTable();
}

function fcStat(label, value, note) {
    return '<div class="col-6 col-xl-3"><div class="card fc-stat p-3 h-100"><span class="fc-stat-label">' + label + '</span>' +
        '<div class="fc-stat-value">' + value + '</div><div class="fc-stat-note">' + fcEsc(note) + '</div></div></div>';
}

function fcRenderTable() {
    if (!fcData) return;
    var q = ($("#fcSearch").val() || "").toLocaleLowerCase("tr-TR").trim();
    var rec = fcData.recommendedMethod;
    var list = fcData.forecasts.filter(function (f) { return !q || f.name.toLocaleLowerCase("tr-TR").indexOf(q) >= 0; });
    var methods = FC_METHODS.filter(function (m) { return fcData.forecasts.some(function (f) { return f.methods[m] !== undefined; }); });

    if (!fcData.forecasts.length) {
        $("#fcTable").html('<div class="text-center text-muted small py-4">Bu çalışmada tahmin üretilebilen ürün yok. En az bir haftalık satış geçmişi gerekir.</div>');
        return;
    }

    var rows = list.map(function (f) {
        var main = f.recommended !== null && f.recommended !== undefined ? Math.round(f.recommended) : null;
        var flags = (!f.isAvailable ? '<span class="fc-flag">şu an satışta değil</span>' : "");
        return '<tr>' +
            '<td><div class="fw-semibold">' + fcEsc(f.name) + flags + '</div><div class="small text-muted">' + fcEsc(f.category || "") + '</div></td>' +
            '<td class="text-end"><span class="fc-main">' + (main === null ? "–" : main) + '</span><span class="fc-unit">porsiyon</span></td>' +
            '<td class="text-end text-muted">' + fcNum(f.lastWeekActual, 0) + '</td>' +
            methods.map(function (m) {
                var v = f.methods[m];
                return '<td class="text-end fc-method' + (m === rec ? " is-rec" : "") + '">' + (v === undefined || v === null ? "–" : fcNum(v)) + '</td>';
            }).join("") +
            '</tr>';
    }).join("");

    $("#fcTable").html('<div class="table-responsive"><table class="table align-middle fc-table mb-0"><thead><tr>' +
        '<th>Ürün</th><th class="text-end">Öneri</th><th class="text-end" title="Geçen haftanın aynı günü gerçekleşen satış">Geçen hafta<br><small>gerçekleşen</small></th>' +
        methods.map(function (m) { return '<th class="text-end' + (m === rec ? " is-rec" : "") + '">' + FC_SHORT[m] + (m === rec ? '<br><small>önerilen</small>' : '<br><small>tahmin</small>') + '</th>'; }).join("") +
        '</tr></thead><tbody>' + (rows || '<tr><td colspan="6" class="text-center text-muted small py-3">Aramaya uyan ürün yok.</td></tr>') + '</tbody></table></div>');
}

function fcMethodsCard(d, r, lvl) {
    var html = '<div class="card p-3 p-md-4"><div class="fc-title"><i class="fa-solid fa-scale-balanced me-2"></i>Yöntem karşılaştırması</div>';
    if (!r.test) {
        html += '<p class="small text-muted mb-2">' + lvl.text + '</p>';
        (r.notes || []).forEach(function (n) { html += '<div class="fc-note"><i class="fa-solid fa-circle-info"></i>' + fcEsc(n) + '</div>'; });
        return html + '</div>';
    }

    var t = r.test, maes = t.mae, best = null;
    Object.keys(maes).forEach(function (m) { if (maes[m] !== null && (best === null || maes[m] < maes[best])) best = m; });
    var max = Math.max.apply(null, Object.keys(maes).map(function (m) { return maes[m] || 0; })) || 1;

    html += '<p class="small text-muted mb-3">Test dönemi ' + fcDate(r.split.testStart) + ' – ' + fcDate(r.split.testEnd) + ', ' + fcNum(t.points, 0) +
        ' ürün-gün. Ortalama mutlak hata (MAE): bir ürünün günlük tahmini ortalama kaç porsiyon şaştı; düşük olan iyidir.</p>';
    FC_METHODS.forEach(function (m) {
        if (maes[m] === undefined || maes[m] === null) return;
        html += '<div class="fc-bar' + (m === best ? " is-best" : "") + '"><div class="fc-bar-head"><span>' + FC_LABELS[m] + (m === d.recommendedMethod ? ' <i class="fa-solid fa-star" title="Önerilen"></i>' : "") +
            '</span><b>' + fcNum(maes[m], 2) + '</b></div><div class="fc-bar-track"><span style="width:' + (maes[m] / max * 100) + '%"></span></div></div>';
    });

    var imp = r.improvement && r.improvement.gbdt;
    if (imp) {
        var txt = imp.pct !== undefined ? "%" + fcNum(imp.pct, 1) : fcNum(imp.absDiff, 2) + " porsiyon (mutlak)";
        html += '<div class="fc-target ' + (r.targetMet ? "is-met" : "is-not") + '"><span>GBDT, geçen haftaya göre</span><b>' + txt + '</b>' +
            '<small>Hedef: en az %' + r.targetPct + ' daha az hata · ' + (r.targetMet === null ? "hesaplanamadı" : r.targetMet ? "sağlandı" : "sağlanmadı") + '</small></div>';
    }
    (r.notes || []).forEach(function (n) { html += '<div class="fc-note"><i class="fa-solid fa-circle-info"></i>' + fcEsc(n) + '</div>'; });
    html += '<p class="small text-muted mt-2 mb-0">Yöntem ve ayar seçimi yalnız test döneminden önceki doğrulama döneminde yapıldı; test dönemi bir kez ölçüldü. Sonuçlar bu işletmenin verisiyle sınırlıdır.</p>';
    return html + '</div>';
}

function fcNeedsCard(d) {
    var html = '<div class="card p-3 p-md-4"><div class="fc-title"><i class="fa-solid fa-basket-shopping me-2"></i>Tahmini malzeme ihtiyacı</div>';
    if (!d.ingredientNeeds.length) {
        return html + '<p class="small text-muted mb-0">Maliyet kartı olan ürünler için önerilen tahmine göre gereken malzeme burada listelenir. ' +
            '<a href="/Cost/Index" class="text-brand fw-semibold">Maliyet Hesaplama</a>\'dan ürünlerinize kart ekleyebilirsiniz.</p></div>';
    }
    var total = d.ingredientNeeds.reduce(function (s, n) { return s + n.cost; }, 0);
    html += '<p class="small text-muted mb-2">Maliyet kartı olan ' + d.recipeProductCount + ' ürünün önerilen tahminine göre, fire dahil.</p><ul class="fc-needs">' +
        d.ingredientNeeds.map(function (n) {
            return '<li><div><b>' + fcEsc(n.name) + '</b><small>' + fcEsc(n.products.join(", ")) + '</small></div><div class="text-end"><b>' +
                fcUnitQty(n.quantity, n.unit) + '</b><small>' + fcMoney(n.cost) + '</small></div></li>';
        }).join("") + '</ul><div class="fc-needs-total"><span>Tahmini malzeme tutarı</span><b>' + fcMoney(total) + '</b></div>';
    return html + '</div>';
}

function fcEmpty() {
    return '<div class="card p-4"><div class="fc-empty">' +
        '<div class="fc-empty-icon"><i class="fa-solid fa-arrow-trend-up"></i></div>' +
        '<h6 class="fw-bold">Henüz tahmin yok</h6>' +
        '<p class="text-muted small">Tahminleri restoran bilgisayarında çalışan satış tahmini aracı üretir. Araç geçmiş satışları alır, ' +
        'yöntemleri karşılaştırır ve bir sonraki günün tahminini buraya gönderir.</p>' +
        '<ol class="fc-steps"><li>Bilgisayarda <code>tools/sales-forecast</code> klasöründeki kurulumu yapın (README).</li>' +
        '<li><code>config.json</code> dosyasına bir Admin hesabı yazın.</li>' +
        '<li>Her gün kapanıştan sonra <code>python sales_forecast.py</code> çalıştırın (Görev Zamanlayıcı ile otomatik yapılabilir).</li></ol>' +
        '</div></div>';
}
