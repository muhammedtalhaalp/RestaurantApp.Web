// SİPARİŞ TAKİP (Views/Order/OrderTracking.cshtml) — Admin, Garson ve Kasiyer'in ortak sayfası.
// Masadaki açık siparişler: mutfakta olanlar ve servise hazır ürünü olanlar. Hazır ürünler teslim alınınca
// "Servis Edildi" olur (/Order/ApproveOrderDelivery). Paket servis siparişleri burada değil, Paket Servis panosundadır.

var OrderTracking = {
    orders: [],
    filter: "all",
    query: "",
    sound: localStorage.getItem("WaiterSelectedSound") || "chime",
    audio: null
};

var OT_SOUNDS = {
    "chime": "Zil (klasik)",
    "double-beep": "Çift bip",
    "melody": "Melodik (üçlü)",
    "alarm": "Yüksek alarm",
    "whistle": "Mutfak düdüğü",
    "digital": "Dijital bip",
    "off": "Sessiz"
};

$(function () {
    // Tarayıcı, kullanıcı sayfayla etkileşmeden ses çalmaya izin vermez
    $(document).one("click keydown touchstart", otAudioContext);

    renderSoundMenu();
    $("#otSoundMenu").on("click", "[data-sound]", function () {
        OrderTracking.sound = $(this).data("sound");
        localStorage.setItem("WaiterSelectedSound", OrderTracking.sound);
        renderSoundMenu();
        playReadySound();
    });

    $("#otChips").on("click", ".lz-chip", function () {
        OrderTracking.filter = $(this).data("filter");
        renderOrders();
    });
    $("#otSearch").on("input", function () {
        OrderTracking.query = $(this).val();
        renderOrders();
    });

    $("#otGrid").on("click", "[data-ot-deliver]", function (e) {
        e.stopPropagation();
        approveDelivery($(this).data("ot-deliver"));
    });
    $("#otGrid").on("click", ".ot-card", function () {
        openOrderDetails($(this).data("order"));
    });
    $("#otGrid").on("keydown", ".ot-card", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openOrderDetails($(this).data("order")); }
    });

    loadOrders();
    setInterval(loadOrders, 8000);
    initSignalR();
});

function initSignalR() {
    if (!($.connection && $.connection.orderHub)) return;
    var hub = $.connection.orderHub;

    hub.client.onOrderReady = function (orderId, tableName, orderType, address, readyItemsSummary) {
        playReadySound();
        showReadyToast(orderId, tableTitle(tableName), readyItemsSummary);
        loadOrders();
    };
    hub.client.onOrderDelivered = loadOrders;
    hub.client.onNewOrderCreated = loadOrders;

    // Token, bağlantının restoranın bildirim grubuna eklenmesi için gönderilir
    $.connection.hub.qs = { access_token: getAuthToken() };
    $.connection.hub.start();
}

function tableTitle(name) {
    name = String(name || "");
    return /^\d/.test(name) ? "Masa " + name : name;   // yalnız numara yazılmışsa ("5") başına Masa eklenir
}

function otMoney(v) {
    return (Number(v) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
}

function loadOrders() {
    $.ajax({
        url: "/Admin/GetPendingDeliveryOrders",
        type: "GET",
        cache: false,
        success: function (res) {
            if (!res.success) {
                showLoadError(res.message);
                return;
            }
            OrderTracking.orders = res.data || [];
            renderOrders();
        },
        error: function () { showLoadError(); }
    });
}

function showLoadError(message) {
    // Önceki liste ekranda kalır; yalnız ilk yüklemede hata gösterilir
    if (OrderTracking.orders.length) return;
    $("#otGrid").html(`<div class="ot-empty"><i class="fa-solid fa-triangle-exclamation"></i><p>${escapeHtml(message || "Siparişler yüklenemedi. Bağlantınızı kontrol edin.")}</p></div>`);
}

function renderOrders() {
    var all = OrderTracking.orders;
    var ready = all.filter(function (o) { return o.status === "Hazır"; });

    var chips = [
        ["all", "Tümü", all.length],
        ["ready", "Servise hazır", ready.length],
        ["cooking", "Mutfakta", all.length - ready.length]
    ];
    $("#otChips").html(chips.map(function (c) {
        return `<button type="button" class="lz-chip ${c[0] === OrderTracking.filter ? "is-active" : ""} ${c[0] === "ready" && c[2] ? "has-ready" : ""}" data-filter="${c[0]}" aria-pressed="${c[0] === OrderTracking.filter}">${c[1]}<span>${c[2]}</span></button>`;
    }).join(""));

    var q = OrderTracking.query.trim().toLocaleLowerCase("tr-TR");
    var list = all.filter(function (o) {
        if (OrderTracking.filter === "ready" && o.status !== "Hazır") return false;
        if (OrderTracking.filter === "cooking" && o.status === "Hazır") return false;
        return !q || tableTitle(o.tableName).toLocaleLowerCase("tr-TR").indexOf(q) >= 0;
    });
    // Servise hazır olanlar önce, sonra en eski sipariş
    list.sort(function (a, b) {
        return (b.status === "Hazır") - (a.status === "Hazır") || String(a.orderDate).localeCompare(String(b.orderDate));
    });

    if (!all.length) {
        $("#otGrid").html(`<div class="ot-empty"><i class="fa-solid fa-circle-check"></i><p>Şu an takip edilecek sipariş yok.</p><span>Mutfak bir ürünü hazırladığında burada görünür ve ses çalar.</span></div>`);
        return;
    }
    if (!list.length) {
        $("#otGrid").html(`<div class="ot-empty"><i class="fa-solid fa-filter"></i><p>Bu filtreye uyan sipariş yok.</p></div>`);
        return;
    }

    $("#otGrid").html(list.map(function (o) {
        var isReady = o.status === "Hazır";
        return `
            <div class="ot-card ${isReady ? "is-ready" : ""}" role="button" tabindex="0" data-order="${o.orderId}" aria-label="${escapeHtml(tableTitle(o.tableName))} siparişinin ayrıntıları">
                <div class="ot-card-head">
                    <span class="ot-table"><i class="fa-solid fa-chair"></i>${escapeHtml(tableTitle(o.tableName))}</span>
                    <span class="ot-time" title="Sipariş saati ${escapeHtml(o.orderDate)}"><i class="fa-regular fa-clock"></i>${waitText(o.waitMinutes)}</span>
                </div>
                <div class="ot-state">
                    ${isReady
                        ? `<i class="fa-solid fa-bell-concierge"></i>Hazır ürün var, servise çıkın`
                        : `<i class="fa-solid fa-fire-burner"></i>Mutfakta hazırlanıyor`}
                </div>
                ${itemsHtml(o.items || [])}
                <div class="ot-card-foot">
                    <span class="ot-amount"><small>Kalan hesap</small>${otMoney(o.totalAmount)}</span>
                    ${isReady
                        ? `<button type="button" class="btn btn-brand btn-sm" data-ot-deliver="${o.orderId}"><i class="fa-solid fa-check me-1"></i>Teslim aldım</button>`
                        : `<span class="ot-detail-link">Ayrıntılar<i class="fa-solid fa-chevron-right"></i></span>`}
                </div>
            </div>`;
    }).join(""));
}

function waitText(minutes) {
    if (minutes < 1) return "Yeni";
    return minutes < 60 ? minutes + " dk" : Math.floor(minutes / 60) + " sa " + (minutes % 60) + " dk";
}

// Karttaki ürünler: servis bekleyenler, hazır olanlar önce ve işaretli. Uzun siparişin kalanı ayrıntıda.
function itemsHtml(items) {
    var max = items.length > 5 ? 4 : 5;
    return `<ul class="ot-items">` + items.slice(0, max).map(function (i) {
        return `<li class="${i.isReady ? "is-ready" : ""}"><b>${i.quantity}×</b><span>${escapeHtml(i.name)}</span>${i.isReady ? '<i class="fa-solid fa-check" title="Hazır"></i>' : ""}</li>`;
    }).join("") + (items.length > max ? `<li class="ot-more">ve ${items.length - max} ürün daha</li>` : "") + `</ul>`;
}

function openOrderDetails(orderId) {
    $("#otItemsBody").html(`<tr><td colspan="5" class="py-4">${lzLoader("Ürünler yükleniyor…", true)}</td></tr>`);
    $("#otModalFooter").empty();
    bootstrap.Modal.getOrCreateInstance(document.getElementById("otDetailsModal")).show();

    $.ajax({
        url: "/Admin/GetOrderDetails",
        type: "GET",
        cache: false,
        data: { orderId: orderId },
        success: function (res) {
            if (!res.success || !res.data) {
                Swal.fire("Hata", res.message || "Sipariş ayrıntıları alınamadı.", "error");
                return;
            }
            var d = res.data;
            $("#otModalTitle").text(tableTitle(d.tableName));
            $("#otModalTime").text(d.orderTime || "");
            $("#otModalTotal").text(otMoney(d.totalAmount));

            var hasReady = false;
            var rows = (d.items || []).map(function (item) {
                var state;
                if (item.itemStatus === "Hazır") {
                    hasReady = true;
                    state = `<span class="ot-pill is-ready"><i class="fa-solid fa-bell-concierge"></i>Hazır</span>`;
                } else if (item.itemStatus === "Servis Edildi") {
                    state = `<span class="ot-pill is-served"><i class="fa-solid fa-check"></i>Servis edildi</span>`;
                } else {
                    state = `<span class="ot-pill"><i class="fa-solid fa-fire-burner"></i>Mutfakta</span>`;
                }
                var del = item.itemStatus === "Hazırlanıyor"
                    ? `<button type="button" class="btn-action-icon is-delete" title="Ürünü iptal et" aria-label="Ürünü iptal et" onclick="deleteOrderItem(${item.orderDetailId}, ${d.orderId})"><i class="fa-solid fa-trash-can"></i></button>`
                    : "";
                return `
                    <tr>
                        <td class="fw-semibold">${escapeHtml(item.productName)}</td>
                        <td class="lz-n">${item.quantity}</td>
                        <td>${state}</td>
                        <td class="lz-n fw-bold">${otMoney(item.totalPrice)}</td>
                        <td class="text-end">${del}</td>
                    </tr>`;
            }).join("");

            $("#otItemsBody").html(rows || `<tr><td colspan="5" class="text-center text-muted py-3">Bu siparişte ürün yok.</td></tr>`);

            var footer = `<button type="button" class="btn btn-light border" data-bs-dismiss="modal">Kapat</button>`;
            if (hasReady) {
                footer += `<button type="button" class="btn btn-brand" onclick="approveDelivery(${d.orderId}, true)"><i class="fa-solid fa-check me-2"></i>Hazır ürünleri teslim aldım</button>`;
            }
            $("#otModalFooter").html(footer);
        },
        error: function () {
            Swal.fire("Hata", "Sunucuya ulaşılamadı.", "error");
        }
    });
}

function deleteOrderItem(orderDetailId, orderId) {
    BillActions.askDeleteReason().then(function (reason) {
        if (!reason) return;
        $.ajax({
            url: "/Admin/DeleteOrderItem",
            type: "POST",
            data: { orderDetailId: orderDetailId, reason: reason },
            success: function (res) {
                if (!res.success) {
                    otToast("error", res.message || "Ürün iptal edilemedi.");
                    return;
                }
                otToast("success", res.message || "Ürün 1 adet eksiltildi.");
                if (res.isOrderCancelled) {
                    var modal = bootstrap.Modal.getInstance(document.getElementById("otDetailsModal"));
                    if (modal) modal.hide();
                } else {
                    openOrderDetails(orderId);
                }
                loadOrders();
            },
            error: function () { otToast("error", "Sunucuya ulaşılamadı."); }
        });
    });
}

function approveDelivery(orderId, closeModal) {
    $.ajax({
        url: "/Order/ApproveOrderDelivery",
        type: "POST",
        data: { orderId: orderId },
        success: function (res) {
            if (!res.success) {
                Swal.fire("Hata", res.message || "Teslim alınamadı.", "error");
                return;
            }
            otToast("success", "Hazır ürünler servis edildi olarak işaretlendi.");
            if (closeModal) {
                var modal = bootstrap.Modal.getInstance(document.getElementById("otDetailsModal"));
                if (modal) modal.hide();
            }
            $("#ot-toast-" + orderId).remove();
            loadOrders();
        },
        error: function () {
            Swal.fire("Hata", "Sunucuya ulaşılamadı.", "error");
        }
    });
}

function otToast(icon, title) {
    Swal.fire({ toast: true, position: "top-end", icon: icon, title: title, showConfirmButton: false, timer: icon === "error" ? 2500 : 1500 });
}

// Mutfaktan "hazır" bildirimi gelince sol altta 20 sn kalan kart
function showReadyToast(orderId, title, summary) {
    var id = "ot-toast-" + orderId;
    $("#" + id).remove();
    var time = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    var $t = $(`
        <div class="ot-toast" id="${id}" role="status">
            <div class="ot-toast-head">
                <span class="ot-toast-icon"><i class="fa-solid fa-bell-concierge"></i></span>
                <div><strong>${escapeHtml(title)}: ürün hazır</strong><small>${time}</small></div>
                <button type="button" class="btn-close btn-close-sm" aria-label="Kapat"></button>
            </div>
            ${summary ? `<p>${escapeHtml(summary)}</p>` : ""}
            <button type="button" class="btn btn-brand btn-sm w-100"><i class="fa-solid fa-check me-1"></i>Teslim aldım</button>
            <div class="ot-toast-bar"></div>
        </div>`);
    $t.find(".btn-close").on("click", function () { $t.remove(); });
    $t.find(".btn-brand").on("click", function () { approveDelivery(orderId); });
    $("#otToastContainer").append($t);
    setTimeout(function () { $t.fadeOut(300, function () { $t.remove(); }); }, 20000);
}

function renderSoundMenu() {
    $("#otSoundLabel").text(OT_SOUNDS[OrderTracking.sound] || OT_SOUNDS.chime);
    $("#otSoundMenu").html(Object.keys(OT_SOUNDS).map(function (k) {
        var active = k === OrderTracking.sound;
        return `<li><button type="button" class="dropdown-item d-flex justify-content-between align-items-center ${active ? "active" : ""}" data-sound="${k}">${OT_SOUNDS[k]}${active ? '<i class="fa-solid fa-check ms-3"></i>' : ""}</button></li>`;
    }).join(""));
}

function otAudioContext() {
    if (!OrderTracking.audio) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        OrderTracking.audio = new Ctx();
    }
    if (OrderTracking.audio.state === "suspended") OrderTracking.audio.resume();
    return OrderTracking.audio;
}

function playReadySound() {
    var key = OrderTracking.sound;
    if (key === "off") return;
    var ctx = otAudioContext();
    if (!ctx) return;
    var tone = function (freq, start, duration, vol, type) {
        var osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
        gain.gain.setValueAtTime(vol, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + duration);
    };
    if (key === "double-beep") { tone(800, 0, 0.15, 0.3); tone(800, 0.2, 0.15, 0.3); }
    else if (key === "melody") { tone(587, 0, 0.15, 0.2); tone(659, 0.15, 0.15, 0.2); tone(880, 0.3, 0.25, 0.3); }
    else if (key === "alarm") { tone(1300, 0, 0.2, 0.5, "sawtooth"); tone(1300, 0.25, 0.2, 0.5, "sawtooth"); }
    else if (key === "whistle") { tone(1500, 0, 0.4, 0.2, "triangle"); }
    else if (key === "digital") { tone(1000, 0, 0.1, 0.2, "square"); tone(1500, 0.12, 0.15, 0.2, "square"); }
    else { tone(900, 0, 0.3, 0.3); tone(1200, 0.2, 0.4, 0.4); }
}
