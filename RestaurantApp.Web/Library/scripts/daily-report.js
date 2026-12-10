// GÜN SONU (Views/DailyReport/Index.cshtml). Sunucu: DailyReportController (GetReport, GetMonth, CloseDay).
// Rapor her gün için siparişlerden hesaplanır; seçilen gün adres çubuğunda ?tarih=YYYY-MM-DD olarak tutulur.
(function () {
    "use strict";

    var state = { date: null, today: null, report: null, month: null, filters: { type: "", pay: "", staff: "", status: "", q: "" } };

    var moneyFmt = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    function money(v) { return moneyFmt.format(Number(v) || 0) + " ₺"; }
    function esc(v) { return escapeHtml(v); }

    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function isoOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
    function dateOf(iso) { var p = iso.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
    // İş günü sunucudan gelir (gün sonu ayarına göre gece 01:00 hâlâ dünün günü olabilir)
    function todayIso() { return state.today || isoOf(new Date()); }
    function moment(s) {   // "yyyy-MM-ddTHH:mm" -> "3 Ara 22:00"
        var d = new Date(s);
        return d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) + " " + s.substring(11, 16);
    }
    function longDate(iso) {
        return dateOf(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long" });
    }
    function shortDate(iso) {
        return dateOf(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short", weekday: "short" });
    }
    function addDays(iso, n) { var d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d); }

    // ---------------------------------------------------------------- yükleme

    // iso boşsa sunucu bugünün iş gününü seçer
    function loadDay(iso) {
        if (iso && state.today && iso > state.today) iso = state.today;
        $("#drMain").html(lzLoader("Gün sonu hazırlanıyor…"));
        $("#drCash").empty();

        $.getJSON("/DailyReport/GetReport", iso ? { date: iso } : {})
            .done(function (res) {
                if (!res || !res.success) {
                    $("#drMain").html(emptyCard("fa-triangle-exclamation", (res && res.message) || "Rapor alınamadı."));
                    return;
                }
                state.report = res.data;
                state.today = res.data.today;
                iso = state.date = res.data.date;
                $("#txtDate").val(iso).attr("max", state.today);
                $("#txtMonth").attr("max", state.today.substring(0, 7));
                $("#btnNextDay").prop("disabled", iso >= state.today);
                $("#btnSettings").toggleClass("d-none", !res.data.isAdmin);
                try { history.replaceState(null, "", "?tarih=" + iso); } catch (e) { /* önizleme */ }
                renderAll();
                var month = iso.substring(0, 7);
                if (month !== state.month) loadMonth(month); else markMonthRow();
            })
            .fail(function () { $("#drMain").html(emptyCard("fa-plug-circle-xmark", "Sunucuya ulaşılamadı. Sayfayı yenileyin.")); });
    }

    function loadMonth(month) {
        state.month = month;
        $("#txtMonth").val(month);
        $("#drMonth").html(lzLoader("Günler yükleniyor…", true));
        $.getJSON("/DailyReport/GetMonth", { month: month })
            .done(function (res) {
                if (!res || !res.success) { $("#drMonth").html('<p class="text-muted small mb-0">' + esc((res && res.message) || "Liste alınamadı.") + "</p>"); return; }
                renderMonth(res.data);
            })
            .fail(function () { $("#drMonth").html('<p class="text-muted small mb-0">Sunucuya ulaşılamadı.</p>'); });
    }

    function emptyCard(icon, text) {
        return '<div class="card card-clean dr-card"><div class="card-body text-center py-5 text-muted">' +
            '<i class="fa-solid ' + icon + ' fa-2x mb-2 d-block dr-empty-icon"></i>' + esc(text) + "</div></div>";
    }

    // ---------------------------------------------------------------- çizim

    function renderAll() {
        var r = state.report;
        // Telefonda kasa kartı özetin hemen altında, geniş ekranda sağ sütunda
        var html = statusBanner(r) + tiles(r) + '<div class="d-xl-none mb-3">' + cashCard(r) + "</div>";
        if (r.summary.orderCount === 0 && r.cancellations.count === 0) {
            html += emptyCard("fa-mug-saucer", "Bu gün hiç sipariş yok.");
        } else {
            html += '<div class="row g-3">' +
                '<div class="col-md-6">' + paymentsCard(r) + "</div>" +
                '<div class="col-md-6">' + breakdownCard("fa-shop", "Kanallar", r.channels, "Satış yok") + breakdownCard("fa-user-tie", "Personel (siparişi açan)", r.staff, "Satış yok", true) + "</div>" +
                "</div>" +
                returnsCard(r) +
                ordersCard(r);
        }
        html += actionsCard(r);
        $("#drMain").html(html);
        $("#drCash").html(cashCard(r));
        bindOrderFilters();
        renderOrders();
    }

    function statusBanner(r) {
        var title = longDate(r.date) + (r.isToday ? " · Bugün" : "");
        var p = r.period, range;
        if (p.kind === "acik") range = '<i class="fa-solid fa-clock me-1"></i>Açık gün: ' + esc(moment(p.start)) + " – şimdi";
        else if (p.kind === "takvim") range = '<i class="fa-solid fa-circle-info me-1"></i>Bu gün kasa kapatılmamış; takvim günü (00:00 – 24:00) gösteriliyor';
        else range = '<i class="fa-solid fa-clock me-1"></i>' + esc(moment(p.start)) + " – " + esc(moment(p.end)) + (p.isOpen ? " (devam ediyor)" : "");
        var c = r.closing, right;
        if (c) {
            var diff = Number(c.difference);
            var cls = Math.abs(diff) < 0.01 ? "is-ok" : (diff < 0 ? "is-short" : "is-over");
            var diffText = Math.abs(diff) < 0.01 ? "Kasa tuttu" : (diff < 0 ? money(-diff) + " eksik" : money(diff) + " fazla");
            right = '<span class="dr-badge ' + cls + '"><i class="fa-solid fa-lock me-1"></i>Kapatıldı · ' + diffText + "</span>" +
                '<span class="small text-muted d-block mt-1">' + esc(c.closedBy) + ", " + esc(c.closedAt) + (c.updatedAt ? " · düzeltme " + esc(c.updatedAt) : "") + "</span>";
        } else {
            right = '<span class="dr-badge is-open"><i class="fa-solid fa-lock-open me-1"></i>Henüz kapatılmadı</span>';
        }
        var action = r.canClose
            ? '<button type="button" class="btn btn-purple-main btn-sm px-3 fw-bold dr-no-print" id="btnOpenClose"><i class="fa-solid ' + (c ? "fa-pen" : "fa-lock") + ' me-1"></i>' + (c ? "Kapanışı düzelt" : (r.period.kind === "acik" ? "Kasayı say, günü kapat" : "Günü kapat")) + "</button>"
            : "";
        var warn = c && c.changedSinceClose
            ? '<div class="dr-warn mt-2"><i class="fa-solid fa-circle-info me-1"></i>Kapanıştan sonra bu günün siparişlerinde değişiklik oldu: kasada olması gereken şu an ' + money(c.liveExpectedCash) + " (kapanışta " + money(c.expectedCash) + ")." + (r.isAdmin ? " Gerekirse kapanışı düzeltin." : "") + "</div>"
            : "";
        return '<div class="card card-clean dr-card dr-status mb-3"><div class="card-body d-flex flex-wrap justify-content-between align-items-center gap-2">' +
            '<div><div class="dr-status-date">' + esc(title) + '</div><div class="dr-range">' + range + "</div>" + right + "</div>" + action + "</div>" +
            (warn ? '<div class="px-3 pb-3">' + warn + "</div>" : "") + "</div>";
    }

    function tiles(r) {
        var s = r.summary;
        var t = [
            { label: "Toplam satış", value: money(s.grossSales), sub: s.commission > 0 ? "Platform komisyonu " + money(s.commission) : "İptaller hariç" },
            { label: "Sipariş", value: s.orderCount, sub: s.tableOrders + " masa · " + s.deliveryOrders + " paket" },
            { label: "Ortalama adisyon", value: money(s.averageTicket), sub: "Sipariş başına" },
            s.openBalance > 0
                ? { label: "Açık hesap", value: money(s.openBalance), sub: s.openOrders + " sipariş henüz kapanmadı", warn: true }
                : { label: "İade / iptal", value: money(r.returns.amount + r.cancellations.amount), sub: r.returns.count + " ürün iade · " + r.cancellations.count + " iptal" }
        ];
        return '<div class="row g-3 mb-3">' + t.map(function (x) {
            return '<div class="col-6 col-lg-3"><div class="dr-tile' + (x.warn ? " is-warn" : "") + '"><span>' + esc(x.label) + "</span><b>" + esc(String(x.value)) + "</b><small>" + esc(x.sub) + "</small></div></div>";
        }).join("") + "</div>";
    }

    function paymentsCard(r) {
        var p = r.payments;
        var rows = [
            { key: "cash", label: "Nakit", icon: "fa-money-bill-wave", v: p.cash },
            { key: "card", label: "Kredi kartı", icon: "fa-credit-card", v: p.card },
            { key: "meal", label: "Yemek kartı", icon: "fa-ticket", v: p.mealCard },
            { key: "online", label: "Online (platform)", icon: "fa-globe", v: p.online }
        ];
        if (p.unpaid > 0) rows.push({ key: "unpaid", label: "Henüz ödenmedi", icon: "fa-hourglass-half", v: p.unpaid });
        var total = rows.reduce(function (a, x) { return a + Number(x.v); }, 0) || 1;
        var html = rows.map(function (x) {
            var pct = Math.round(100 * Number(x.v) / total);
            return '<div class="dr-pay"><div class="dr-pay-head"><span><i class="fa-solid ' + x.icon + ' me-2"></i>' + x.label + "</span><b>" + money(x.v) + "</b></div>" +
                '<div class="dr-pay-bar"><span class="is-' + x.key + '" style="width:' + pct + '%"></span></div></div>';
        }).join("");
        return '<div class="card card-clean dr-card h-100"><div class="card-body"><div class="dr-title"><i class="fa-solid fa-wallet me-2"></i>Tahsilat</div>' + html +
            '<p class="small text-muted mb-0 mt-2">Online tutarları platform tahsil eder; kasaya girmez.</p></div></div>';
    }

    function breakdownCard(icon, title, rows, emptyText, last) {
        var body = rows.length
            ? '<table class="table table-sm dr-mini mb-0"><tbody>' + rows.map(function (x) {
                return "<tr><td>" + esc(x.label || x.name) + '</td><td class="text-end text-muted">' + x.count + ' sipariş</td><td class="text-end fw-semibold">' + money(x.amount) + "</td></tr>";
            }).join("") + "</tbody></table>"
            : '<p class="small text-muted mb-0">' + emptyText + "</p>";
        return '<div class="card card-clean dr-card' + (last ? " mt-3" : "") + '"><div class="card-body"><div class="dr-title"><i class="fa-solid ' + icon + ' me-2"></i>' + title + "</div>" + body + "</div></div>";
    }

    function returnsCard(r) {
        if (!r.returns.items.length && !r.cancellations.items.length) return "";
        var ret = r.returns.items.map(function (x) {
            return "<tr><td>#" + x.orderId + "</td><td>" + esc(x.quantity + "× " + (x.product || "Ürün")) + '</td><td class="text-muted">' + esc(x.reason || "-") + '</td><td class="text-end">' + money(x.amount) + "</td></tr>";
        }).join("");
        var can = r.cancellations.items.map(function (x) {
            return "<tr><td>#" + x.orderId + "</td><td>" + esc(x.time + " · " + x.type) + '</td><td class="text-muted">' + esc(x.reason || "-") + '</td><td class="text-end">' + money(x.amount) + "</td></tr>";
        }).join("");
        return '<div class="card card-clean dr-card mt-3"><div class="card-body"><div class="dr-title"><i class="fa-solid fa-rotate-left me-2"></i>İadeler ve iptaller</div>' +
            (ret ? '<div class="dr-subtitle">İade edilen ürünler · ' + money(r.returns.amount) + '</div><div class="table-responsive"><table class="table table-sm dr-mini"><tbody>' + ret + "</tbody></table></div>" : "") +
            (can ? '<div class="dr-subtitle">İptal edilen siparişler · ' + money(r.cancellations.amount) + '</div><div class="table-responsive"><table class="table table-sm dr-mini mb-0"><tbody>' + can + "</tbody></table></div>" : "") +
            "</div></div>";
    }

    // Adisyonu düşüren işlemler: kim, ne zaman, neden
    function actionsCard(r) {
        var a = r.actions;
        if (!a.items.length) return "";
        var sums = [];
        if (a.discountTotal > 0) sums.push("İndirim " + money(a.discountTotal));
        if (a.complimentaryTotal > 0) sums.push("İkram " + money(a.complimentaryTotal));
        var rows = a.items.map(function (x) {
            var what = x.product ? (x.quantity > 1 ? x.quantity + "× " : "") + x.product : "";
            return "<tr><td>" + esc(x.time) + "</td><td><b>" + esc(x.kind) + "</b>" + (x.isUndone ? ' <small class="text-muted">(geri alındı)</small>' : "") +
                '<small class="d-block text-muted">' + esc(x.place) + (what ? " · " + esc(what) : "") + "</small></td>" +
                "<td>" + esc(x.user) + (x.reason ? '<small class="d-block text-muted">' + esc(x.reason) + "</small>" : "") + '</td><td class="text-end text-nowrap">' + money(x.amount) + "</td></tr>";
        }).join("");
        return '<div class="card card-clean dr-card mt-3"><div class="card-body"><div class="dr-title"><i class="fa-solid fa-clipboard-list me-2"></i>İşlem kaydı</div>' +
            (sums.length ? '<div class="dr-subtitle">' + sums.join(" · ") + "</div>" : "") +
            '<div class="table-responsive"><table class="table table-sm dr-mini mb-0"><thead><tr><th>Saat</th><th>İşlem</th><th>Yapan ve sebebi</th><th class="text-end">Tutar</th></tr></thead><tbody>' + rows + "</tbody></table></div></div></div>";
    }

    function ordersCard(r) {
        var staff = {};
        r.orders.forEach(function (o) { staff[o.staff] = true; });
        var staffOpts = Object.keys(staff).sort().map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + "</option>"; }).join("");
        return '<div class="card card-clean dr-card mt-3 dr-orders"><div class="card-body">' +
            '<div class="dr-title"><i class="fa-solid fa-receipt me-2"></i>Siparişler</div>' +
            '<div class="dr-filters dr-no-print">' +
            '<select class="form-select form-select-sm" id="fltType" aria-label="Sipariş türü"><option value="">Tüm türler</option><option value="Masa">Masa</option><option value="Paket">Paket</option></select>' +
            '<select class="form-select form-select-sm" id="fltPay" aria-label="Ödeme"><option value="">Tüm ödemeler</option><option value="cash">Nakit</option><option value="card">Kredi kartı</option><option value="mealCard">Yemek kartı</option><option value="online">Online</option><option value="remaining">Ödenmemiş</option></select>' +
            '<select class="form-select form-select-sm" id="fltStaff" aria-label="Personel"><option value="">Tüm personel</option>' + staffOpts + "</select>" +
            '<select class="form-select form-select-sm" id="fltStatus" aria-label="Durum"><option value="">Tüm durumlar</option><option value="done">Tamamlandı</option><option value="open">Açık</option><option value="cancel">İptal</option></select>' +
            '<input type="search" class="form-control form-control-sm" id="fltQ" placeholder="Sipariş no, masa, kanal…" aria-label="Ara" />' +
            "</div>" +
            '<div class="table-responsive"><table class="table table-sm align-middle dr-table mb-0"><thead><tr>' +
            '<th>No</th><th>Tür</th><th class="dr-col-staff">Personel</th><th>Durum</th><th class="text-end">Tutar</th><th class="text-end dr-col-pay">Ödeme</th>' +
            '</tr></thead><tbody id="drOrderRows"></tbody><tfoot id="drOrderFoot"></tfoot></table></div></div></div>';
    }

    function payText(o) {
        var parts = [];
        if (o.cash > 0) parts.push("Nakit " + money(o.cash));
        if (o.card > 0) parts.push("Kart " + money(o.card));
        if (o.mealCard > 0) parts.push("Yemek k. " + money(o.mealCard));
        if (o.online > 0) parts.push("Online " + money(o.online));
        if (o.remaining > 0) parts.push('<span class="text-danger">Kalan ' + money(o.remaining) + "</span>");
        return parts.join("<br>") || "-";
    }

    function statusBadge(s) {
        var cls = s === "Tamamlandı" ? "is-done" : (s === "İptal" ? "is-cancel" : "is-open");
        return '<span class="dr-st ' + cls + '">' + esc(s) + "</span>";
    }

    function filteredOrders() {
        var f = state.filters, q = f.q.trim().toLocaleLowerCase("tr-TR");
        return state.report.orders.filter(function (o) {
            if (f.type && o.type !== f.type) return false;
            if (f.pay && !(Number(o[f.pay]) > 0)) return false;
            if (f.staff && o.staff !== f.staff) return false;
            if (f.status === "done" && o.status !== "Tamamlandı") return false;
            if (f.status === "cancel" && o.status !== "İptal") return false;
            if (f.status === "open" && (o.status === "Tamamlandı" || o.status === "İptal")) return false;
            if (q && (String(o.orderId) + " " + o.source + " " + o.staff + " " + (o.courier || "")).toLocaleLowerCase("tr-TR").indexOf(q) < 0) return false;
            return true;
        });
    }

    function renderOrders() {
        if (!state.report || !$("#drOrderRows").length) return;
        var rows = filteredOrders();
        $("#drOrderRows").html(rows.length ? rows.map(function (o) {
            return "<tr" + (o.status === "İptal" ? ' class="is-cancel"' : "") + "><td>#" + o.orderId + '<small class="d-block text-muted">' + esc(o.time) + "</small></td>" +
                "<td>" + esc(o.type === "Masa" && !/^masa/i.test(o.source) ? "Masa " + o.source : o.source) + (o.type === "Paket" && o.courier ? '<small class="d-block text-muted">' + esc(o.courier) + "</small>" : "") + "</td>" +
                '<td class="dr-col-staff">' + esc(o.staff) + "</td><td>" + statusBadge(o.status) + '</td><td class="text-end fw-semibold dr-amount">' + money(o.amount) + '<small class="dr-pay-inline">' + payText(o) + '</small></td><td class="text-end small dr-col-pay">' + payText(o) + "</td></tr>";
        }).join("") : '<tr><td colspan="6" class="text-center text-muted py-4">Filtreye uyan sipariş yok.</td></tr>');
        var sum = rows.reduce(function (a, o) { return a + Number(o.amount); }, 0);
        // Personel sütunu telefonda gizlenir; colspan kaymasın diye alt satır sütun sütun yazılır
        $("#drOrderFoot").html('<tr><td colspan="2" class="text-muted">' + rows.length + ' sipariş</td><td class="dr-col-staff"></td><td></td>' +
            '<td class="text-end fw-bold">' + money(sum) + '</td><td class="dr-col-pay"></td></tr>');
    }

    function bindOrderFilters() {
        var f = state.filters;
        $("#fltType").val(f.type); $("#fltPay").val(f.pay); $("#fltStatus").val(f.status); $("#fltQ").val(f.q);
        if ($("#fltStaff option").filter(function () { return this.value === f.staff; }).length) $("#fltStaff").val(f.staff); else f.staff = "";
        $("#fltType, #fltPay, #fltStaff, #fltStatus").on("change", function () {
            f.type = $("#fltType").val(); f.pay = $("#fltPay").val(); f.staff = $("#fltStaff").val(); f.status = $("#fltStatus").val();
            renderOrders();
        });
        $("#fltQ").on("input", function () { f.q = this.value; renderOrders(); });
    }

    function cashCard(r) {
        var d = r.cashDrawer, c = r.closing;
        var opening = c ? Number(c.openingCash) : null;
        var expected = c ? Number(c.liveExpectedCash) : null;
        var line = function (label, value, cls) { return '<div class="dr-line ' + (cls || "") + '"><span>' + label + "</span><b>" + value + "</b></div>"; };
        var html = line("Açılış parası", opening === null ? '<span class="text-muted fw-normal">sayımda girilir</span>' : money(opening)) +
            line("+ Kasada alınan nakit", money(d.counterCash)) +
            line("+ Kuryelerden teslim alınan", money(d.courierSettledCash)) +
            line("= Kasada olması gereken", expected === null ? money(d.expectedWithoutOpening) + ' <small class="fw-normal text-muted">+ açılış</small>' : money(expected), "is-total");
        if (c) {
            // Fark kapanış anındaki hesaba göredir (durum şeridiyle aynı); sonradan değiştiyse ayrıca belirtilir
            var diff = Number(c.difference);
            var cls = Math.abs(diff) < 0.01 ? "is-ok" : (diff < 0 ? "is-short" : "is-over");
            if (c.changedSinceClose) html += line('<span class="text-muted">Kapanışta olması gereken</span>', '<span class="text-muted">' + money(c.expectedCash) + "</span>");
            html += line("Sayılan nakit", money(c.countedCash)) +
                line(c.changedSinceClose ? "Fark (kapanışta)" : "Fark", (diff > 0 ? "+" : "") + money(diff), "is-diff " + cls);
            if (c.note) html += '<div class="dr-note"><i class="fa-solid fa-note-sticky me-1"></i>' + esc(c.note) + "</div>";
        }
        if (d.courierPendingCash > 0) {
            html += '<div class="dr-warn mt-2"><i class="fa-solid fa-motorcycle me-1"></i>Kuryelerde henüz kasaya teslim edilmemiş ' + money(d.courierPendingCash) +
                " (" + d.courierPendingCount + " sipariş) var. Paket Servis ekranındaki kurye kasasından teslim alınca kasaya eklenir.</div>";
        }
        return '<div class="card card-clean dr-card dr-cash"><div class="card-body"><div class="dr-title"><i class="fa-solid fa-cash-register me-2"></i>Kasa</div>' + html + "</div></div>";
    }

    function renderMonth(m) {
        var withSales = m.days.filter(function (d) { return d.orderCount > 0 || d.closed; });
        var head = '<div class="dr-month-sum"><span>' + esc(m.closedDays + " gün kapatıldı") + "</span><b>" + money(m.totalSales) + "</b></div>" +
            (Math.abs(m.totalDifference) >= 0.01 ? '<div class="small mb-2 ' + (m.totalDifference < 0 ? "text-danger" : "text-success") + '">Ay içindeki kasa farkı toplamı: ' + (m.totalDifference > 0 ? "+" : "") + money(m.totalDifference) + "</div>" : "");
        var list = withSales.length ? withSales.map(function (d) {
            var st = d.closed
                ? (Math.abs(d.difference) < 0.01 ? '<span class="dr-dot is-ok" title="Kasa tuttu"></span>' : '<span class="dr-dot ' + (d.difference < 0 ? "is-short" : "is-over") + '" title="Kasa farkı"></span><small class="' + (d.difference < 0 ? "text-danger" : "text-success") + '">' + (d.difference > 0 ? "+" : "") + money(d.difference) + "</small>")
                : (d.isOpen ? '<span class="dr-dot is-live" title="Açık"></span><small class="text-muted">açık</small>'
                            : '<span class="dr-dot is-open" title="Kapatılmadı"></span><small class="text-muted">kapatılmadı</small>');
            return '<button type="button" class="dr-day" data-date="' + d.date + '"><span class="dr-day-date">' + esc(shortDate(d.date)) + '</span><span class="dr-day-st">' + st + '</span><span class="dr-day-sum">' + money(d.grossSales) + "<small>" + d.orderCount + " sipariş</small></span></button>";
        }).join("") : '<p class="small text-muted mb-0">Bu ayda satış yok.</p>';
        $("#drMonth").html(head + '<div class="dr-days">' + list + "</div>");
        markMonthRow();
    }

    function markMonthRow() {
        $(".dr-day").removeClass("is-active").filter('[data-date="' + state.date + '"]').addClass("is-active");
    }

    // ---------------------------------------------------------------- kapanış

    function openCloseModal() {
        var r = state.report, c = r.closing;
        $("#lblCloseDate").text(longDate(r.date) + (c ? " · mevcut kapanış düzeltilecek"
            : (r.period.kind === "acik" ? " · " + moment(r.period.start) + "'dan bu ana kadar; kaydettikten sonraki siparişler yeni güne geçer" : "")));
        $("#txtOpening").val(c ? c.openingCash : 0);
        $("#txtCounted").val(c ? c.countedCash : "");
        $("#txtNote").val(c && c.note ? c.note : "");
        updatePreview();
        bootstrap.Modal.getOrCreateInstance(document.getElementById("modalClose")).show();
        setTimeout(function () { $("#txtCounted").trigger("focus"); }, 350);
    }

    function updatePreview() {
        var d = state.report.cashDrawer;
        var opening = parseFloat($("#txtOpening").val()) || 0;
        var expected = opening + Number(d.expectedWithoutOpening);
        var countedRaw = $("#txtCounted").val();
        var html = '<div class="dr-line"><span>Kasada olması gereken</span><b>' + money(expected) + "</b></div>";
        if (countedRaw !== "") {
            var diff = (parseFloat(countedRaw) || 0) - expected;
            var cls = Math.abs(diff) < 0.01 ? "is-ok" : (diff < 0 ? "is-short" : "is-over");
            var text = Math.abs(diff) < 0.01 ? "Kasa tutuyor" : (diff < 0 ? money(-diff) + " eksik" : money(diff) + " fazla");
            html += '<div class="dr-line is-diff ' + cls + '"><span>Fark</span><b>' + text + "</b></div>";
        }
        if (d.courierPendingCash > 0) html += '<div class="small text-muted mt-1">Kuryelerdeki ' + money(d.courierPendingCash) + " bu hesaba dahil değil.</div>";
        $("#closePreview").html(html);
    }

    function saveClose() {
        var counted = $("#txtCounted").val();
        if (counted === "" || isNaN(parseFloat(counted)) || parseFloat(counted) < 0) {
            Swal.fire("Sayım eksik", "Kasada saydığınız nakit tutarını yazın.", "warning");
            return;
        }
        var $btn = $("#btnCloseSave").prop("disabled", true);
        $.post("/DailyReport/CloseDay", {
            date: state.date,
            openingCash: parseFloat($("#txtOpening").val()) || 0,
            countedCash: parseFloat(counted),
            note: $("#txtNote").val()
        }).done(function (res) {
            if (res && res.success) {
                bootstrap.Modal.getOrCreateInstance(document.getElementById("modalClose")).hide();
                Swal.fire({ icon: "success", title: res.message, timer: 2200, showConfirmButton: false });
                state.month = null;
                loadDay(state.date);
            } else {
                Swal.fire("Kaydedilemedi", (res && res.message) || "Lütfen tekrar deneyin.", "error");
            }
        }).fail(function () {
            Swal.fire("Bağlantı hatası", "Sunucuya ulaşılamadı.", "error");
        }).always(function () { $btn.prop("disabled", false); });
    }

    // ---------------------------------------------------------------- gün sonu ayarı (yönetici)

    function openSettings() {
        var st = state.report.settings;
        $(st.mode === "sabit" ? "#optFixed" : "#optManual").prop("checked", true);
        $("#txtDayEnd").val(st.mode === "sabit" ? st.time : "22:00");
        settingsHint();
        bootstrap.Modal.getOrCreateInstance(document.getElementById("modalSettings")).show();
    }

    function settingsHint() {
        var fixed = $("#optFixed").is(":checked");
        $("#txtDayEnd").prop("disabled", !fixed);
        var t = $("#txtDayEnd").val() || "00:00";
        var h = parseInt(t.substring(0, 2), 10) * 60 + parseInt(t.substring(3, 5), 10);
        var text = !fixed ? "" : (t === "00:00" ? "Takvim günü: 00:00 – 24:00"
            : (h <= 720 ? "Örn. 3 Aralık = 3 Ara " + t + " – 4 Ara " + t + " (gece siparişleri önceki güne sayılır)"
                        : "Örn. 3 Aralık = 2 Ara " + t + " – 3 Ara " + t));
        $("#lblDayEndHint").text(text);
    }

    function saveSettings() {
        var mode = $("input[name=dayMode]:checked").val();
        var $btn = $("#btnSettingsSave").prop("disabled", true);
        $.post("/DailyReport/SaveSettings", { mode: mode, time: $("#txtDayEnd").val() })
            .done(function (res) {
                if (res && res.success) {
                    bootstrap.Modal.getOrCreateInstance(document.getElementById("modalSettings")).hide();
                    Swal.fire({ icon: "success", title: res.message, timer: 2000, showConfirmButton: false });
                    state.month = null;
                    loadDay(null);
                } else {
                    Swal.fire("Kaydedilemedi", (res && res.message) || "Lütfen tekrar deneyin.", "error");
                }
            })
            .fail(function () { Swal.fire("Bağlantı hatası", "Sunucuya ulaşılamadı.", "error"); })
            .always(function () { $btn.prop("disabled", false); });
    }

    // ---------------------------------------------------------------- olaylar

    $(function () {
        var m = /[?&]tarih=(\d{4}-\d{2}-\d{2})/.exec(location.search);
        loadDay(m ? m[1] : null);

        $("#txtDate").on("change", function () { if (this.value) loadDay(this.value); });
        $("#btnPrevDay").on("click", function () { loadDay(addDays(state.date, -1)); });
        $("#btnNextDay").on("click", function () { loadDay(addDays(state.date, 1)); });
        $("#btnToday").on("click", function () { loadDay(null); });
        $("#btnSettings").on("click", openSettings);
        $("input[name=dayMode], #txtDayEnd").on("change input", settingsHint);
        $("#btnSettingsSave").on("click", saveSettings);
        $("#btnPrint").on("click", function () { window.print(); });
        $("#txtMonth").on("change", function () { if (this.value) loadMonth(this.value); });
        $("#drMonth").on("click", ".dr-day", function () { loadDay($(this).data("date")); });
        $("#drMain").on("click", "#btnOpenClose", openCloseModal);
        $("#txtOpening, #txtCounted").on("input", updatePreview);
        $("#btnCloseSave").on("click", saveClose);
    });
})();
