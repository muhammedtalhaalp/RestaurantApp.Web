$.ajaxSetup({
    beforeSend: function (xhr) {
        var token = localStorage.getItem("JWToken");
        if (token) {
            xhr.setRequestHeader("Authorization", "Bearer " + token);
        }
    }
});

var orderHubProxy = null;
var audioCtx = null;
var selectedKitchenSound = localStorage.getItem("KitchenSelectedSound") || "chime";
var currentActiveOrdersData = [];
var kitchenCheckedItems = new Set(); // Hazır diye işaretlenmiş, henüz gönderilmemiş ürünler (orderDetailId)
var kitchenLastHtml = null;
var KITCHEN_SOON_MINUTES = 10, KITCHEN_LATE_MINUTES = 15;
var kitchenStockProductsData = [];

$(document).ready(function () {
    console.log("Kitchen JS Yüklendi.");

    $(document).one("click keydown scroll mousemove", function () {
        getAudioContext();
    });

    initKitchenSignalR();
    loadKitchenOrders();
    loadHygieneViolations();

    setInterval(loadKitchenOrders, 15000);

    // Yemeğe dokununca hazır diye işaretlenir; alttaki düğme işaretlileri garsona gönderir
    $("#kitchen-orders-grid").on("click", ".kt-item", function () {
        var id = Number($(this).data("id"));
        if (kitchenCheckedItems.has(id)) kitchenCheckedItems.delete(id);
        else kitchenCheckedItems.add(id);
        renderKitchenOrders();
    }).on("click", ".kt-print", function () {
        LzReceipt.printKitchen($(this).data("order"));
    }).on("click", ".kt-send", function () {
        var order = currentActiveOrdersData.find(x => x.orderId === Number($(this).data("order")));
        if (!order) return;
        var checked = order.items.filter(i => kitchenCheckedItems.has(i.orderDetailId)).map(i => i.orderDetailId);
        $(this).prop("disabled", true);
        if (checked.length && checked.length < order.items.length) sendItemsToWaiter(order.orderId, checked);
        else markSingleOrderAllReady(order.orderId);
    });
});

// Paket siparişin kart başlığı: kanal + platform sipariş no (ör. "Yemeksepeti #48213")
function kitchenDeliveryTitle(order) {
    var title = order.channelLabel || "Paket Servis";
    return escapeHtml(order.externalOrderNo ? `${title} #${order.externalOrderNo}` : title);
}

// ===================================================
// HİJYEN KAMERASI İHLAL GEÇMİŞİ
// ===================================================
var hygieneRange = "today";

function openHygieneViolationsModal() {
    loadHygieneViolations();
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalHygieneViolations')).show();
}

function selectHygieneRange(range, btnEl) {
    hygieneRange = range;
    $("#hygieneRangeButtons .btn").removeClass("active");
    $(btnEl).addClass("active");
    loadHygieneViolations();
}

// Listeyi ve bugünkü çözülmemiş ihlal rozetini yeniler
function loadHygieneViolations() {
    $.ajax({
        url: "/AiVision/GetViolations",
        type: "GET",
        data: { range: hygieneRange },
        cache: false,
        success: function (res) {
            if (!res || !res.success) return;

            var $badge = $("#hygieneUnresolvedBadge");
            if (res.unresolvedTodayCount > 0) {
                $badge.text(res.unresolvedTodayCount).show();
            } else {
                $badge.hide();
            }

            renderHygieneViolations(res.data || []);
        }
    });
}

// Liste yeni ihlal geldiğinde yeniden çizilir; seçimler kaybolmasın diye kimlikler burada tutulur
var selectedViolationIds = new Set();

function renderHygieneViolations(list) {
    var canDelete = window.canDeleteHygieneViolations === true;
    $(".hygiene-delete-only").toggle(canDelete);

    var $tbody = $("#hygieneViolationsTableBody").empty();
    var unresolved = list.filter(v => !v.isResolved).length;
    $("#hygieneSummaryText").text(`${list.length} ihlal, ${unresolved} çözülmemiş`);

    // Listede artık olmayan (silinmiş / aralık dışı) kayıtlar seçimden çıkarılır
    var visibleIds = new Set(list.map(v => v.id));
    selectedViolationIds.forEach(id => { if (!visibleIds.has(id)) selectedViolationIds.delete(id); });

    if (list.length === 0) {
        $tbody.html(`<tr><td colspan="${canDelete ? 5 : 4}" class="text-center py-4 text-muted"><i class="fa-solid fa-circle-check text-success me-1"></i>Bu aralıkta hijyen ihlali yok.</td></tr>`);
        updateHygieneSelectionUI();
        return;
    }

    $.each(list, function (i, v) {
        var checkboxHtml = canDelete
            ? `<td><input type="checkbox" class="form-check-input hygiene-check chk-hygiene-violation" value="${v.id}" ${selectedViolationIds.has(v.id) ? 'checked' : ''} onchange="toggleHygieneViolation(${v.id}, this.checked)"></td>`
            : '';

        var photoHtml = v.imageUrl
            ? `<img src="${encodeURI(v.imageUrl)}" alt="İhlal fotoğrafı" class="rounded-2 border" style="width: 96px; height: 64px; object-fit: cover; cursor: zoom-in;" onclick="showHygienePhoto(${v.id})">`
            : '<span class="text-muted small">Fotoğraf yok</span>';

        var statusHtml = v.isResolved
            ? '<span class="badge bg-success"><i class="fa-solid fa-check me-1"></i>Çözüldü</span>'
            : `<button class="btn btn-sm btn-outline-success fw-semibold rounded-3" onclick="markHygieneViolationResolved(${v.id})"><i class="fa-solid fa-check me-1"></i>Çözüldü</button>`;

        $tbody.append(`
            <tr class="${v.isResolved ? 'opacity-50' : ''}" data-violation-id="${v.id}" data-image-url="${v.imageUrl ? encodeURI(v.imageUrl) : ''}" data-violation-type="${escapeHtml(v.violationType)}" data-time="${escapeHtml(v.detectedDate + ' ' + v.detectedTime)}">
                ${checkboxHtml}
                <td>${photoHtml}</td>
                <td class="small"><div class="fw-semibold">${escapeHtml(v.detectedTime)}</div><div class="text-muted">${escapeHtml(v.detectedDate)}</div></td>
                <td class="fw-semibold ${v.isResolved ? '' : 'text-danger'}">${escapeHtml(v.violationType)}</td>
                <td class="text-center">${statusHtml}</td>
            </tr>`);
    });

    updateHygieneSelectionUI();
}

function toggleHygieneViolation(violationId, isChecked) {
    if (isChecked) selectedViolationIds.add(violationId);
    else selectedViolationIds.delete(violationId);
    updateHygieneSelectionUI();
}

function toggleAllHygieneViolations(isChecked) {
    $("#hygieneViolationsTableBody .chk-hygiene-violation").each(function () {
        this.checked = isChecked;
        toggleHygieneViolation(parseInt(this.value), isChecked);
    });
}

function updateHygieneSelectionUI() {
    var total = $("#hygieneViolationsTableBody .chk-hygiene-violation").length;
    var selected = selectedViolationIds.size;

    $("#hygieneSelectedCount").text(selected);
    $("#btnDeleteSelectedViolations").prop("disabled", selected === 0);

    var selectAll = document.getElementById("chkSelectAllViolations");
    if (selectAll) {
        selectAll.checked = total > 0 && selected === total;
        selectAll.indeterminate = selected > 0 && selected < total;
    }
}

function deleteSelectedHygieneViolations() {
    var ids = Array.from(selectedViolationIds);
    if (ids.length === 0) return;

    Swal.fire({
        title: `${ids.length} ihlal kaydı silinsin mi?`,
        text: "Kayıtlar ve fotoğrafları kalıcı olarak silinir, geri alınamaz.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        cancelButtonColor: "#6c757d",
        confirmButtonText: "Evet, Sil",
        cancelButtonText: "Vazgeç"
    }).then((result) => {
        if (!result.isConfirmed) return;

        $.ajax({
            url: "/AiVision/DeleteViolations",
            type: "POST",
            traditional: true,
            data: { ids: ids },
            success: function (res) {
                if (res && res.success) {
                    selectedViolationIds.clear();
                    loadHygieneViolations();
                    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: res.message, showConfirmButton: false, timer: 1500 });
                } else {
                    Swal.fire("Hata", (res && res.message) || "Silme yetkiniz yok veya işlem yapılamadı.", "error");
                }
            },
            error: function () {
                Swal.fire("Hata", "Silme sırasında sunucu hatası oluştu.", "error");
            }
        });
    });
}

function showHygienePhoto(violationId) {
    var $row = $(`#hygieneViolationsTableBody tr[data-violation-id="${violationId}"]`);
    // attr() kaçışı geri çözer: başlık titleText ile düz metin olarak, zaman yeniden kaçışlanarak basılır
    Swal.fire({
        titleText: $row.attr("data-violation-type"),
        html: `<img src="${$row.attr("data-image-url")}" alt="İhlal fotoğrafı" class="img-fluid rounded-3 border"><div class="small text-muted mt-2">${escapeHtml($row.attr("data-time"))}</div>`,
        width: 760,
        confirmButtonText: 'Kapat',
        confirmButtonColor: '#4a154b'
    });
}

function markHygieneViolationResolved(violationId) {
    $.post("/AiVision/MarkViolationResolved", { id: violationId }, function (res) {
        if (res && res.success) {
            loadHygieneViolations();
        } else {
            Swal.fire("Hata", (res && res.message) || "İşlem yapılamadı.", "error");
        }
    });
}

function getAudioContext() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
        audioCtx.resume();
    }
    return audioCtx;
}

function selectKitchenSound(soundKey, playTest) {
    selectedKitchenSound = soundKey;
    localStorage.setItem("KitchenSelectedSound", soundKey);

    if (playTest) {
        playSelectedKitchenSound(soundKey);
        Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: 'Bildirim sesi kaydedildi!',
            showConfirmButton: false,
            timer: 1200
        });
    }
}

function playSelectedKitchenSound(soundKey) {
    try {
        var ctx = getAudioContext();
        var key = soundKey || selectedKitchenSound;

        if (key === "chime") {
            playTone(ctx, 880, 0, 0.3, 0.3);
            playTone(ctx, 1046, 0.2, 0.4, 0.4);
        } else if (key === "double-beep") {
            playTone(ctx, 750, 0, 0.15, 0.3);
            playTone(ctx, 750, 0.2, 0.15, 0.3);
        } else if (key === "melody") {
            playTone(ctx, 523, 0, 0.15, 0.2);
            playTone(ctx, 659, 0.15, 0.15, 0.2);
            playTone(ctx, 783, 0.3, 0.25, 0.3);
        } else if (key === "alarm") {
            playTone(ctx, 1200, 0, 0.2, 0.5, "sawtooth");
            playTone(ctx, 1200, 0.25, 0.2, 0.5, "sawtooth");
        } else if (key === "whistle") {
            playTone(ctx, 1500, 0, 0.4, 0.2, "triangle");
        } else if (key === "digital") {
            playTone(ctx, 950, 0, 0.1, 0.2, "square");
            playTone(ctx, 1400, 0.12, 0.15, 0.2, "square");
        } else {
            playTone(ctx, 880, 0, 0.3, 0.3);
        }
    } catch (e) {
        console.error("Ses üretme hatası: ", e);
    }
}

function playTone(ctx, freq, startTime, duration, vol, type) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startTime);
    gain.gain.setValueAtTime(vol || 0.2, ctx.currentTime + startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startTime);
    osc.stop(ctx.currentTime + startTime + duration);
}

function initKitchenSignalR() {
    if ($.connection && $.connection.orderHub) {
        orderHubProxy = $.connection.orderHub;

        orderHubProxy.client.onNewOrderCreated = function () {
            console.log("Yeni veya Acil sipariş düştü! Seçili zil çalınıyor...");
            playSelectedKitchenSound();
            loadKitchenOrders();
        };

        orderHubProxy.client.onOrderDelivered = function () {
            loadKitchenOrders();
        };

        // ==========================================
        // YENİ EKLENEN: HİJYEN İHLALİ SİNYALİ DİNLEYİCİSİ
        // ==========================================
        // imageUrl: ihlal anındaki kamera karesi (/AiVision/GetViolationImage/..), fotoğraf yoksa null
        orderHubProxy.client.receiveHygieneAlert = function (violationType, timeStr, imageUrl) {
            console.warn("⚠️ HİJYEN İHLALİ TESPİT EDİLDİ: " + violationType);

            // Dikkat çekmek için "alarm" sesini çal
            playSelectedKitchenSound("alarm");

            // Geçmiş listesinin rozetini (ve açıksa listeyi) güncelle
            loadHygieneViolations();

            // İhlal türü kamera programından gelir; HTML olarak yorumlanmaması için kaçışlanır
            var safeViolationType = escapeHtml(violationType);
            var safeTimeStr = escapeHtml(timeStr);

            var imageHtml = imageUrl
                ? `<img src="${encodeURI(imageUrl)}" alt="İhlal fotoğrafı" class="img-fluid rounded-3 border mb-3" style="max-height: 320px;">`
                : '';

            // Ekranda büyük ve kırmızı bir uyarı patlat
            Swal.fire({
                icon: imageUrl ? undefined : 'error',
                title: '🚨 Mutfak Hijyen İhlali!',
                width: imageUrl ? 640 : undefined,
                html: `${imageHtml}<div>Kamerada kurallara uymayan personel tespit edildi!</div><br><b>İhlal Türü:</b> <span class="text-danger fw-bold fs-5">${safeViolationType}</span><br><small class="text-muted">Tespit Saati: ${safeTimeStr}</small>`,
                confirmButtonColor: '#d33',
                confirmButtonText: 'Anladım / Uyarıyı Kapat',
                timer: 10000, // 10 saniye sonra otomatik kapanır
                timerProgressBar: true
            });
        };
        // ==========================================

        // Token, bağlantının restoranın bildirim grubuna eklenmesi için gönderilir
        $.connection.hub.qs = { access_token: getAuthToken() };
        $.connection.hub.start().done(function () {
            console.log("Mutfak SignalR Bağlantısı Başarılı.");
        }).fail(function (err) {
            console.error("SignalR Bağlantı Hatası: ", err);
        });
    }
}

function loadKitchenOrders() {
    $.ajax({
        url: "/Kitchen/GetActiveOrders",
        type: "GET",
        cache: false,
        success: function (res) {
            if (!res.success) {
                kitchenLoadFailed();
                return;
            }
            currentActiveOrdersData = res.data || [];
            var waiting = new Set();
            currentActiveOrdersData.forEach(o => o.items.forEach(i => waiting.add(i.orderDetailId)));
            kitchenCheckedItems.forEach(id => { if (!waiting.has(id)) kitchenCheckedItems.delete(id); });
            renderKitchenOrders();
        },
        error: kitchenLoadFailed
    });
}

// Ekranda sipariş varsa silinmez; bağlantı gelince kendiliğinden yenilenir
function kitchenLoadFailed() {
    if (!currentActiveOrdersData.length) kitchenMessage("Siparişler yüklenemedi. Birazdan yeniden denenecek.");
}

function kitchenMessage(text) {
    kitchenLastHtml = null;
    $("#kitchenSummary").addClass("d-none");
    $("#kitchen-orders-grid").html(`<div class="kt-empty"><i class="fa-solid fa-utensils"></i>${escapeHtml(text)}</div>`);
}

function kitchenElapsedText(minutes) {
    if (minutes < 60) return minutes + " dk";
    if (minutes < 1440) return Math.floor(minutes / 60) + " sa " + (minutes % 60) + " dk";
    return Math.floor(minutes / 1440) + " gün";
}

function renderKitchenOrders() {
    renderKitchenSummary();
    if (!currentActiveOrdersData.length) {
        kitchenMessage("Şu an bekleyen sipariş yok.");
        return;
    }
    var html = currentActiveOrdersData.map(kitchenCardHtml).join("");
    if (html === kitchenLastHtml) return; // değişiklik yoksa ekran titremesin
    kitchenLastHtml = html;
    $("#kitchen-orders-grid").html(html);
}

// Siparişin yemekleri doğrudan kartta; sipariş notu kısaltılmadan gösterilir
function kitchenCardHtml(order) {
    var isMasa = order.orderType === "Masa";
    var rawName = order.tableName || "";
    var title = isMasa ? escapeHtml(/^\d+$/.test(rawName) ? "Masa " + rawName : rawName) : kitchenDeliveryTitle(order);
    var minutes = calculateElapsedMinutes(order.orderFullDate);
    var isLate = minutes >= KITCHEN_LATE_MINUTES;
    var state = order.isPriority ? "is-urgent" : isLate ? "is-late" : minutes >= KITCHEN_SOON_MINUTES ? "is-soon" : "";
    var checkedCount = order.items.filter(i => kitchenCheckedItems.has(i.orderDetailId)).length;
    var isPart = checkedCount > 0 && checkedCount < order.items.length;
    var flags = [order.isPriority ? "Acil sipariş" : "", isLate ? "Gecikti" : ""].filter(Boolean).join(" · ");

    var items = order.items.map(function (i) {
        var on = kitchenCheckedItems.has(i.orderDetailId);
        return `<button type="button" class="kt-item ${on ? "is-done" : ""}" data-id="${i.orderDetailId}" aria-pressed="${on}">
                    <span class="kt-qty">${i.quantity}</span><span class="kt-name">${escapeHtml(i.productName)}</span>
                    <span class="kt-check"><i class="fa-solid fa-check"></i></span>
                </button>`;
    }).join("");

    return `
        <article class="kt-card ${state}" id="order-card-${order.orderId}">
            <header>
                <span class="kt-icon"><i class="fa-solid ${isMasa ? "fa-chair" : order.channel === "GelAl" ? "fa-bag-shopping" : "fa-motorcycle"}"></i></span>
                <div><b>${title}</b><small>${order.orderDate}${isMasa ? "" : order.channel === "GelAl" ? " · müşteri alacak" : " · paket"}</small></div>
                <span class="kt-time"><i class="fa-regular fa-clock"></i>${kitchenElapsedText(minutes)}</span>
            </header>
            ${flags ? `<div class="kt-flag"><i class="fa-solid ${order.isPriority ? "fa-fire" : "fa-triangle-exclamation"}"></i>${flags}</div>` : ""}
            ${order.orderNote ? `<div class="kt-note"><i class="fa-solid fa-note-sticky"></i><span>${escapeHtml(order.orderNote)}</span></div>` : ""}
            <div class="kt-items">${items}</div>
            <footer><button type="button" class="btn kt-send ${isPart ? "is-part" : ""}" data-order="${order.orderId}">
                <i class="fa-solid ${isPart ? "fa-check" : "fa-check-double"} me-2"></i>${isPart ? `Seçilen ${checkedCount} çeşit hazır` : "Hepsi hazır"}
            </button>${LzReceipt.enabled("kitchen") ? `<button type="button" class="btn kt-print" data-order="${order.orderId}" title="Mutfak fişini yazdır" aria-label="Mutfak fişini yazdır"><i class="fa-solid fa-print"></i></button>` : ""}</footer>
        </article>`;
}

// Aynı yemek birden çok siparişte varsa toplamı: aşçı birlikte hazırlayabilsin
function renderKitchenSummary() {
    var totals = {};
    currentActiveOrdersData.forEach(o => o.items.forEach(function (i) {
        var t = totals[i.productName] || (totals[i.productName] = { qty: 0, orders: new Set() });
        t.qty += i.quantity;
        t.orders.add(o.orderId);
    }));
    var shared = Object.keys(totals).filter(n => totals[n].orders.size > 1).sort((a, b) => totals[b].qty - totals[a].qty);
    $("#kitchenSummary").toggleClass("d-none", !shared.length).html("<b>Birlikte hazırlanabilir</b>" +
        shared.map(n => `<span><i>${totals[n].qty}</i>${escapeHtml(n)}</span>`).join(""));
}

function kitchenToast(title) {
    Swal.fire({ toast: true, position: "top-end", icon: "success", title: title, showConfirmButton: false, timer: 1500 });
}

// İşlem başarısızsa düğme yeniden kullanılabilsin
function kitchenActionFailed(message) {
    kitchenLastHtml = null;
    renderKitchenOrders();
    Swal.fire("Hata", message || "İşlem sırasında sunucu hatası oluştu.", "error");
}

// Hazır denenler bir süre "Geri al" ile mutfağa döndürülebilir; süre dolunca kutu kaybolur (KitchenController.UndoReady)
function addKitchenUndo(res) {
    if (!res.undoToken) { kitchenToast("Hazır."); return; }
    var total = res.undoSeconds * 1000, until = Date.now() + total;
    var place = res.orderType === "Masa" ? (/^\d+$/.test(res.tableName) ? "Masa " + res.tableName : res.tableName) : "Paket #" + res.orderId;
    var $box = $(`<div class="kt-undo">
            <i class="fa-solid fa-circle-check"></i>
            <div><b>${escapeHtml(place)} hazır</b><small>${escapeHtml(res.readyItemsSummary)}</small></div>
            <button type="button">Geri al <span></span></button>
            <em></em>
        </div>`);
    var timer;
    var close = function () { clearInterval(timer); $box.remove(); };
    var tick = function () {
        var left = until - Date.now();
        if (left <= 0) { close(); return; }
        $box.find("button span").text(Math.ceil(left / 1000));
        $box.find("em").css("width", (100 * left / total) + "%");
    };

    $box.find("button").on("click", function () {
        $(this).prop("disabled", true);
        $.post("/Kitchen/UndoReady", { token: res.undoToken }).done(function (r) {
            close();
            if (!r.success) { Swal.fire("Geri alınamadı", r.message, "warning"); return; }
            kitchenToast(r.message);
            loadKitchenOrders();
        }).fail(function () { $box.find("button").prop("disabled", false); Swal.fire("Hata", "Sunucuya ulaşılamadı.", "error"); });
    });

    $("#kitchenUndo").append($box);
    tick();
    timer = setInterval(tick, 500);
}

function sendItemsToWaiter(orderId, orderDetailIds) {
    $.ajax({
        url: "/Kitchen/MarkItemsAsReady",
        type: "POST",
        traditional: true,
        data: { orderId: orderId, orderDetailIds: orderDetailIds },
        success: function (res) {
            if (!res.success) { kitchenActionFailed(res.message); return; }
            addKitchenUndo(res);
            kitchenLastHtml = null;
            loadKitchenOrders();
        },
        error: function () { kitchenActionFailed(); }
    });
}

function markSingleOrderAllReady(orderId) {
    $.ajax({
        url: "/Kitchen/MarkOrderAsReady",
        type: "POST",
        data: { orderId: orderId },
        success: function (res) {
            if (!res.success) { kitchenActionFailed(res.message); return; }
            addKitchenUndo(res);
            kitchenLastHtml = null;
            $(`#order-card-${orderId}`).fadeOut(250, loadKitchenOrders);
        },
        error: function () { kitchenActionFailed(); }
    });
}

// fullDateStr: sunucudan gelen "yyyy-MM-ddTHH:mm:ss" (yerel saat)
function calculateElapsedMinutes(fullDateStr) {
    if (!fullDateStr) return 0;

    var orderTime = new Date(fullDateStr);
    if (isNaN(orderTime.getTime())) return 0;

    var diffMs = new Date() - orderTime;
    return diffMs > 0 ? Math.floor(diffMs / 60000) : 0;
}

// ===================================================
// 86 LIST & STOK YÖNETİMİ JS METOTLARI
// ===================================================
function openKitchenStockModal() {
    Swal.fire({ title: 'Stoklar Yükleniyor...', allowOutsideClick: false, didOpen: () => { Swal.showLoading(); } });

    $.ajax({
        url: "/Kitchen/GetKitchenProductsStock",
        type: "GET",
        cache: false,
        success: function (res) {
            Swal.close();
            if (res.success && res.data) {
                kitchenStockProductsData = res.data;
                renderKitchenStockTable(kitchenStockProductsData);
                bootstrap.Modal.getOrCreateInstance(document.getElementById('modalKitchenStock')).show();
            } else {
                Swal.fire("Hata", res.message || "Stok verileri çekilemedi.", "error");
            }
        },
        error: function () {
            Swal.close();
            Swal.fire("Hata", "Stok verileri alınırken sunucu hatası oluştu.", "error");
        }
    });
}

function renderKitchenStockTable(products) {
    var $tbody = $("#kitchenStockTableBody").empty();

    if (!products || products.length === 0) {
        $tbody.html('<tr><td colspan="5" class="text-center py-4 text-muted">Ürün bulunamadı.</td></tr>');
        return;
    }

    $.each(products, function (i, p) {
        var isAvail = p.isAvailable === true;
        var statusBadge = isAvail
            ? `<span class="badge bg-success stock-status-badge" id="stockBadge-${p.productId}"><i class="fa-solid fa-circle-check me-1"></i>Mevcut</span>`
            : `<span class="badge bg-danger stock-status-badge" id="stockBadge-${p.productId}"><i class="fa-solid fa-ban me-1"></i>Tükendi</span>`;

        var checkedAttr = isAvail ? 'checked' : '';

        var row = `
            <tr class="stock-row-item" data-name="${escapeHtml(p.productName.toLowerCase())}">
                <td>
                    <img src="${p.imageUrl || '/Content/images/default-food.png'}" class="stock-product-img" onerror="this.src='/Content/images/default-food.png'" />
                </td>
                <td class="fw-bold text-dark">${escapeHtml(p.productName)}</td>
                <td><span class="badge bg-light text-dark border">${escapeHtml(p.categoryName)}</span></td>
                <td class="text-center">${statusBadge}</td>
                <td class="text-center">
                    <div class="form-check form-switch d-inline-block m-0">
                        <input class="form-check-input stock-switch" type="checkbox" role="switch" id="switchStock-${p.productId}" ${checkedAttr} onchange="toggleProductStock(${p.productId})">
                    </div>
                </td>
            </tr>
        `;
        $tbody.append(row);
    });
}

function toggleProductStock(productId) {
    $.ajax({
        url: "/Kitchen/ToggleProductStockAvailability",
        type: "POST",
        data: { productId: productId },
        success: function (res) {
            if (res.success) {
                var $badge = $(`#stockBadge-${productId}`);
                if (res.isAvailable) {
                    $badge.removeClass("bg-danger").addClass("bg-success").html('<i class="fa-solid fa-circle-check me-1"></i>Mevcut');
                } else {
                    $badge.removeClass("bg-success").addClass("bg-danger").html('<i class="fa-solid fa-ban me-1"></i>Tükendi');
                }

                // Global listedeki durumu da güncelle
                var item = kitchenStockProductsData.find(x => x.productId === productId);
                if (item) item.isAvailable = res.isAvailable;

                Swal.fire({
                    toast: true,
                    position: 'top-end',
                    icon: res.isAvailable ? 'success' : 'warning',
                    title: res.message,
                    showConfirmButton: false,
                    timer: 1500
                });
            } else {
                Swal.fire("Hata", res.message, "error");
            }
        },
        error: function () {
            Swal.fire("Hata", "Durum güncellenirken sunucu hatası oluştu.", "error");
        }
    });
}

function filterKitchenStockList() {
    var query = $("#txtKitchenSearchStock").val().toLowerCase().trim();
    $("#kitchenStockTableBody .stock-row-item").each(function () {
        var name = $(this).data("name") || "";
        if (name.includes(query)) {
            $(this).show();
        } else {
            $(this).hide();
        }
    });
}