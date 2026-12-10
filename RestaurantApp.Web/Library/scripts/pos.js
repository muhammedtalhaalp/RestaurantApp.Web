$.ajaxSetup({
    beforeSend: function (xhr) {
        var token = localStorage.getItem("JWToken");
        if (token) {
            xhr.setRequestHeader("Authorization", "Bearer " + token);
        }
    }
});

var map;
var marker;
var geocoder;
var autocomplete;
var cart = []; // Sadece YENİ EKLENECEK ürünler (Mutfağa gidecek olanlar)
var existingCart = []; // Masada ÖNCEDEN VAR OLAN ürünler (Salt okunur)
var defaultLat = 38.7205;
var defaultLng = 35.4826;
var posTablesData = [];
var currentRawProducts = [];
var currentViewMode = localStorage.getItem("posProductView") === "table" ? "table" : "grid";
var activeCategoryId = 0;
var isTargetConfirmed = false;
var pendingProductId = null; // Masa seçilmeden dokunulan ürün; seçim yapılınca sepete eklenir
var posTablesLoaded = false;
var submitButtonBusy = false;
var posCategories = [];

// 1.250,00 ₺
function posMoney(value) {
    return (Number(value) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
}

// Arama anahtarı: büyük/küçük harf ve Türkçe karakter farkı gözetmez
function posSearchKey(text) {
    return String(text || "").toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");
}

// Varsayılan Hızlı Not Şablonları
var defaultQuickNotes = ["Acısız", "Soğansız", "İyi Pişmiş", "Az Pişmiş", "Sos Yanında", "Buzsuz", "Tuzsuz", "Acılı"];
var currentQuickNotes = [];

function initGoogleMap() {
    var defaultLocation = { lat: defaultLat, lng: defaultLng };

    map = new google.maps.Map(document.getElementById('map'), {
        center: defaultLocation,
        zoom: 14,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false
    });

    geocoder = new google.maps.Geocoder();
    marker = new google.maps.Marker({
        position: defaultLocation,
        map: map,
        draggable: true,
        animation: google.maps.Animation.DROP
    });

    updateCoordinates(defaultLat, defaultLng);

    map.addListener('click', function (e) {
        var clickedLat = e.latLng.lat();
        var clickedLng = e.latLng.lng();

        marker.setPosition(e.latLng);
        updateCoordinates(clickedLat, clickedLng);
        askAndUpdateAddress(e.latLng);
    });

    marker.addListener('dragend', function () {
        var pos = marker.getPosition();
        updateCoordinates(pos.lat(), pos.lng());
        askAndUpdateAddress(pos);
    });

    var input = document.getElementById('txtDeliveryAddress');
    autocomplete = new google.maps.places.Autocomplete(input);
    autocomplete.bindTo('bounds', map);

    autocomplete.addListener('place_changed', function () {
        var place = autocomplete.getPlace();
        if (!place.geometry || !place.geometry.location) return;

        if (place.geometry.viewport) {
            map.fitBounds(place.geometry.viewport);
        } else {
            map.setCenter(place.geometry.location);
            map.setZoom(17);
        }

        marker.setPosition(place.geometry.location);
        updateCoordinates(place.geometry.location.lat(), place.geometry.location.lng());
    });
}

function askAndUpdateAddress(latLng) {
    if (!geocoder) return;

    geocoder.geocode({ 'location': latLng }, function (results, status) {
        if (status === 'OK' && results[0]) {
            var fetchedAddress = results[0].formatted_address;
            var currentAddress = ($("#txtDeliveryAddress").val() || "").trim();

            if (currentAddress !== "" && currentAddress !== fetchedAddress) {
                Swal.fire({
                    title: 'Adres Güncellensin mi?',
                    text: `Haritada seçtiğiniz yeni adres:\n"${fetchedAddress}"\n\nMevcut açık adresiniz değiştirilsin mi?`,
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonColor: '#4a154b',
                    cancelButtonColor: '#6c757d',
                    confirmButtonText: 'Evet, Güncelle',
                    cancelButtonText: 'Hayır, Kalsın'
                }).then((result) => {
                    if (result.isConfirmed) {
                        $("#txtDeliveryAddress").val(fetchedAddress);
                    }
                });
            } else if (currentAddress === "") {
                $("#txtDeliveryAddress").val(fetchedAddress);
            }
        }
    });
}

function updateCoordinates(lat, lng) {
    $("#latitude").val(lat);
    $("#longitude").val(lng);
}

$(document).ready(function () {
    console.log("POS JS Yüklendi.");

    loadCategories();
    loadProducts(0);
    loadTables();
    loadQuickNotes();
    renderPaketChannelTiles();
    renderPaketPaymentPlans();

    // Paket Servis ekranındaki "Yeni Paket Sipariş" düğmesi /Order/POS?paket=1 ile gelir
    if (new URLSearchParams(window.location.search).get("paket") === "1") {
        selectInitialOrderType("PaketServis");
    } else {
        openInitialModal();
    }

    // Ürünlere yer açmak için kenar menü bu sayfada dar başlar
    if (window.innerWidth >= 992 && !$("#sidebar").hasClass("collapsed")) $("#sidebarToggle").trigger("click");

    setProductView(currentViewMode);
    $("#btnGridView").on("click", function () { setProductView("grid"); });
    $("#btnTableView").on("click", function () { setProductView("table"); });

    $("#txtPosSearch").on("input", renderProductsView).on("keydown", function (e) {
        if (e.key === "Escape") { $(this).val(""); renderProductsView(); }
        if (e.key === "Enter") {
            e.preventDefault();
            // Enter, listede tek ürün kaldıysa onu ekler
            var $only = $("#product-list .pos-product:not(.is-out)");
            if ($(this).val().trim() && $only.length === 1) {
                addToCart($only.data("id"));
                $(this).val("");
                renderProductsView();
            }
        }
    });

    $("#category-list").on("click", ".lz-chip", function () { filterCategory($(this).data("id")); });
    $("#product-list").on("click", ".pos-product-add", function () { addToCart($(this).closest(".pos-product").data("id")); })
        .on("click", ".pos-product-info", function () { openProductDetailModal($(this).closest(".pos-product").data("id")); });
    $("#cart-items").on("click", "[data-qty]", function () { updateQuantity($(this).data("id"), $(this).data("qty")); })
        .on("click", "[data-remove]", function () { removeFromCart($(this).data("remove")); });

    $("#btnPosPaket").on("click", function () { selectInitialOrderType("PaketServis"); });
    $("#posMobileBar").on("click", function () { document.getElementById("posCart").scrollIntoView({ behavior: "smooth" }); });
    // Sepet ekrandayken "Sepete git" çubuğu gereksizdir
    new IntersectionObserver(function (entries) { $("#posMobileBar").toggleClass("is-off", entries[0].isIntersecting); })
        .observe(document.getElementById("posCart"));
    renderCart();

    $(document).on("click", "#posSectionTabs .nav-link", function () {
        posTableSection = $(this).data("section");
        renderPosTableSelection();
    });

    $("#btnPosViewCards").on("click", function () { setPosTableView("cards"); });
    $("#btnPosViewPlan").on("click", function () { setPosTableView("plan"); });

    $("#btn-submit-order").on("click", function () {
        if (cart.length === 0) {
            Swal.fire("Uyarı", "Yeni eklenecek ürün bulunmamaktadır.", "warning");
            return;
        }

        var orderType = $("#orderType").val();
        var tableId = $("#tableId").val();
        var address = ($("#txtDeliveryAddress").val() || "").trim();
        var lat = parseFloat($("#latitude").val());
        var lng = parseFloat($("#longitude").val());
        var isPriority = $("#chkIsPriorityOrder").is(":checked");

        executeSubmitOrder(orderType, tableId, address, lat, lng, isPriority);
    });
});

// Masa seçim penceresi. productId verilirse (masa seçilmeden ürüne dokunuldu) seçimden sonra sepete eklenir.
function openInitialModal(productId) {
    pendingProductId = productId || null;
    $("#orderType").val("Masa");
    loadTables();
    openPosTableSelection();
}

function selectInitialOrderType(type) {
    if (type === "Masa") {
        openInitialModal();
    } else if (type === "PaketServis") {
        var tableModal = bootstrap.Modal.getInstance(document.getElementById('posTableMapModal'));
        if (tableModal) tableModal.hide();
        resetPaketForm();
        var paketModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('posPaketModal'));
        paketModal.show();

        setTimeout(function () {
            if (map && marker) {
                google.maps.event.trigger(map, 'resize');
                map.setCenter(marker.getPosition());
            }
        }, 300);
    }
}

// ===================================================
// PAKET SERVİS: KANAL / MÜŞTERİ / ÖDEME (DeliveryChannels -> delivery-channels.js)
// ===================================================
var paketSelectedChannel = "Telefon";
var paketSelectedPlan = "KapidaNakit";
var deliveryInfo = null; // Onaylanan paket bilgisi; sipariş gönderilirken kullanılır

function renderPaketChannelTiles() {
    var html = Object.keys(DeliveryChannels.channels).map(function (key) {
        var c = DeliveryChannels.channels[key];
        return `<button type="button" class="channel-tile ${key === paketSelectedChannel ? 'active' : ''}" style="--channel-color:${c.color}" onclick="selectPaketChannel('${key}')">
                    ${DeliveryChannels.iconHtml(key)}<span>${c.label}</span>
                </button>`;
    }).join("");
    $("#paketChannelTiles").html(html);
}

function renderPaketPaymentPlans() {
    var html = Object.keys(DeliveryChannels.plans).map(function (key) {
        var p = DeliveryChannels.plans[key];
        return `<button type="button" class="payment-plan ${key === paketSelectedPlan ? 'active' : ''}" onclick="selectPaketPlan('${key}')">
                    <i class="fa-solid ${p.icon}"></i><span>${DeliveryChannels.planLabel(key, paketSelectedChannel)}</span>
                </button>`;
    }).join("");
    $("#paketPaymentPlans").html(html);
}

function selectPaketChannel(key) {
    paketSelectedChannel = key;
    // Platform siparişleri platformda ödenmiş gelir; diğer kanallarda varsayılan kapıda nakit
    paketSelectedPlan = DeliveryChannels.get(key).platform ? "Online" : "KapidaNakit";
    renderPaketChannelTiles();
    renderPaketPaymentPlans();
    updatePaketFormVisibility();
}

function selectPaketPlan(key) {
    paketSelectedPlan = key;
    renderPaketPaymentPlans();
    updatePaketFormVisibility();
}

function updatePaketFormVisibility() {
    var channel = DeliveryChannels.get(paketSelectedChannel);
    var isPickup = paketSelectedChannel === "GelAl";

    $("#paketExternalNoGroup").toggleClass("d-none", !(channel.platform || paketSelectedChannel === "Diger"));
    $("#lblPaketExternalNo").text(channel.platform ? `${channel.label} Sipariş No` : "Referans / Sipariş No");
    $("#paketPhoneRequired").toggleClass("d-none", paketSelectedChannel !== "Telefon");
    $("#paketChangeForGroup").toggleClass("d-none", paketSelectedPlan !== "KapidaNakit");
    $("#paketAddressGroup").toggleClass("d-none", isPickup);
    $("#paketPickupInfo").toggleClass("d-none", !isPickup);

    if (!isPickup) {
        setTimeout(function () {
            if (typeof google !== "undefined" && map && marker) {
                google.maps.event.trigger(map, 'resize');
                map.setCenter(marker.getPosition());
            }
        }, 200);
    }
}

function resetPaketForm() {
    paketSelectedChannel = "Telefon";
    paketSelectedPlan = "KapidaNakit";
    deliveryInfo = null;
    $("#txtPaketExternalNo, #txtPaketCustomerName, #txtPaketCustomerPhone, #txtPaketChangeFor, #txtDeliveryAddress").val("");
    renderPaketChannelTiles();
    renderPaketPaymentPlans();
    updatePaketFormVisibility();
}

function warnPaket(title, text) {
    Swal.fire({ title: title, text: text, icon: "warning", confirmButtonColor: "#4a154b" });
}

function confirmPaketServisModal() {
    var isPickup = paketSelectedChannel === "GelAl";
    var address = ($("#txtDeliveryAddress").val() || "").trim();
    var phone = ($("#txtPaketCustomerPhone").val() || "").trim();
    var changeFor = parseFloat($("#txtPaketChangeFor").val());

    if (!isPickup && !address) {
        warnPaket("Teslimat Adresi Eksik!", "Lütfen paket servis için açık adresi giriniz.");
        return;
    }
    if (paketSelectedChannel === "Telefon" && !phone) {
        warnPaket("Telefon Eksik!", "Telefon siparişlerinde müşterinin telefon numarası zorunludur.");
        return;
    }

    deliveryInfo = {
        channel: paketSelectedChannel,
        plan: paketSelectedPlan,
        isPickup: isPickup,
        externalOrderNo: ($("#txtPaketExternalNo").val() || "").trim() || null,
        customerName: ($("#txtPaketCustomerName").val() || "").trim() || null,
        customerPhone: phone || null,
        changeFor: paketSelectedPlan === "KapidaNakit" && changeFor > 0 ? changeFor : null,
        address: isPickup ? null : address,
        latitude: isPickup ? null : parseFloat($("#latitude").val()),
        longitude: isPickup ? null : parseFloat($("#longitude").val())
    };

    var paketModalInstance = bootstrap.Modal.getInstance(document.getElementById('posPaketModal'));
    if (paketModalInstance) paketModalInstance.hide();

    var channelLabel = DeliveryChannels.get(deliveryInfo.channel).label;
    var targetText = channelLabel
        + (deliveryInfo.externalOrderNo ? ` #${deliveryInfo.externalOrderNo}` : "")
        + (deliveryInfo.customerName ? ` · ${deliveryInfo.customerName}` : "")
        + (!isPickup && !deliveryInfo.customerName ? ` · ${address.length > 20 ? address.substring(0, 20) + "..." : address}` : "");
    $("#orderType").val("PaketServis");
    $("#tableId").val("");
    startNewCart();
    confirmTargetSession(targetText);
    addPendingProduct();
}

function confirmTargetSession(targetText) {
    isTargetConfirmed = true;
    $("#lblSelectedTargetName").text(targetText);
    $("#posTargetIcon").attr("class", "fa-solid " + ($("#orderType").val() === "PaketServis" ? "fa-motorcycle" : "fa-chair"));
    $("#stepTargetSelectionPanel").addClass("d-none");
    $("#stepCartPanel").removeClass("d-none");
    renderCart();
}

// Yeni hedef seçildi: önceki masanın sepeti, notu ve adisyonu taşınmaz
function startNewCart() {
    cart = [];
    existingCart = [];
    $("#txtOrderGeneralNote").val("");
    $("#chkIsPriorityOrder").prop("checked", false);
    renderExistingOrders();
    renderCart();
}

function addPendingProduct() {
    var id = pendingProductId;
    pendingProductId = null;
    if (id) addToCart(id);
}

// Dolu masanın önceki siparişleri. Yanıt gelene kadar eklenen yeni ürünler korunur.
function loadTableActiveOrder(tableId) {
    $.ajax({
        url: "/Admin/GetActiveOrderByTableId",
        type: "GET",
        data: { tableId: tableId },
        cache: false,
        success: function (res) {
            if ($("#tableId").val() != tableId || !isTargetConfirmed) return; // bu arada başka masa seçildi
            existingCart = res.success && res.data ? res.data.map(item => ({
                id: item.productId,
                name: item.productName,
                price: item.unitPrice,
                quantity: item.quantity
            })) : [];
            renderExistingOrders();
            renderCart();
        },
        error: function () {
            Swal.fire("Uyarı", "Masanın önceki siparişleri yüklenemedi. Yeni ürün ekleyebilirsiniz.", "warning");
        }
    });
}

function renderExistingOrders() {
    $("#existingOrdersWrapper").toggleClass("d-none", !existingCart.length);
    $("#existing-items-body").html(existingCart.map(item =>
        `<div><span>${item.quantity} × ${escapeHtml(item.name)}</span><span>${posMoney(item.price * item.quantity)}</span></div>`).join(""));
    $("#lblExistingTotal").text(posMoney(calculateExistingTotal()));
}

function resetTargetSelection() {
    if (cart.length > 0) {
        Swal.fire({
            title: "Masa değiştirilsin mi?",
            text: "Sepete eklediğiniz ama henüz göndermediğiniz ürünler silinecek.",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#4a154b",
            cancelButtonColor: "#6c757d",
            confirmButtonText: "Evet, değiştir",
            cancelButtonText: "Vazgeç"
        }).then((result) => {
            if (result.isConfirmed) {
                startNewCart();
                executeResetTargetUI();
                openInitialModal();
            }
        });
    } else {
        executeResetTargetUI();
        openInitialModal();
    }
}

function executeResetTargetUI() {
    isTargetConfirmed = false;
    $("#orderType").val("Masa");
    $("#tableId").val("");
    startNewCart();
    $("#stepCartPanel").addClass("d-none");
    $("#stepTargetSelectionPanel").removeClass("d-none");

    if (typeof renderRoleSidebar === "function") {
        renderRoleSidebar();
    }
}

function executeSubmitOrder(orderType, tableId, address, lat, lng, isPriority) {
    var generalNote = ($("#txtOrderGeneralNote").val() || "").trim();

    var isDelivery = orderType === "PaketServis";
    if (isDelivery && !deliveryInfo) {
        Swal.fire("Uyarı", "Lütfen önce paket servis bilgilerini onaylayın.", "warning");
        selectInitialOrderType("PaketServis");
        return;
    }

    var orderData = {
        OrderType: orderType,
        TableId: orderType === "Masa" ? parseInt(tableId) : null,
        DeliveryAddress: isDelivery ? deliveryInfo.address : null,
        Latitude: isDelivery ? deliveryInfo.latitude : null,
        Longitude: isDelivery ? deliveryInfo.longitude : null,
        OrderChannel: isDelivery ? deliveryInfo.channel : null,
        CustomerName: isDelivery ? deliveryInfo.customerName : null,
        CustomerPhone: isDelivery ? deliveryInfo.customerPhone : null,
        ExternalOrderNo: isDelivery ? deliveryInfo.externalOrderNo : null,
        DeliveryPaymentPlan: isDelivery ? deliveryInfo.plan : null,
        ChangeFor: isDelivery ? deliveryInfo.changeFor : null,
        TotalAmount: calculateTotal(),
        OrderNote: generalNote || null,
        IsPriority: isPriority === true,
        Items: cart.map(item => ({
            ProductId: item.id,
            Quantity: item.quantity,
            UnitPrice: item.price
        }))
    };
    var submittedDelivery = isDelivery ? Object.assign({}, deliveryInfo) : null;

    submitButtonBusy = true;
    renderSubmitButton();

    $.ajax({
        url: "/Order/CreateOrder",
        type: "POST",
        data: JSON.stringify(orderData),
        contentType: "application/json",
        success: function (response) {
            submitButtonBusy = false;
            renderSubmitButton();
            if (response.success) {
                Swal.fire({
                    title: 'Sipariş Mutfağa İletildi!',
                    html: isDelivery
                        ? `Paket sipariş <b>#${response.orderId}</b> Paket Servis ekranına eklendi.<br>Sipariş fişi yazdırılsın mı?`
                        : 'Sipariş fişi yazdırılsın mı?',
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonColor: '#4a154b',
                    cancelButtonColor: '#6c757d',
                    confirmButtonText: '<i class="fa-solid fa-print me-1"></i>Evet, Yazdır',
                    cancelButtonText: 'Hayır, Devam Et'
                }).then((result) => {
                    if (result.isConfirmed) {
                        printOrderReceipt(orderType, tableId, address, generalNote, isPriority, submittedDelivery, response.orderId);
                    }

                    startNewCart();
                    $("#txtDeliveryAddress").val("");
                    deliveryInfo = null;
                    loadTables();
                    executeResetTargetUI();
                });
            } else {
                Swal.fire("Hata", response.message, "error");
            }
        },
        error: function () {
            submitButtonBusy = false;
            renderSubmitButton();
            Swal.fire("Hata", "Sipariş gönderilirken sunucu hatası oluştu.", "error");
        }
    });
}

function escapeReceiptText(text) {
    return $("<div>").text(text == null ? "" : String(text)).html();
}

// delivery: paket siparişte onaylanan kanal / müşteri / ödeme bilgisi (masa siparişinde null)
function printOrderReceipt(orderType, tableId, address, generalNote, isPriority, delivery, orderId) {
    var nowStr = new Date().toLocaleString('tr-TR');

    var targetTitle = "Paket Servis";
    if (orderType === "Masa") {
        var selectedTable = posTablesData.find(t => t.tableId == tableId);
        targetTitle = selectedTable ? selectedTable.tableName : `Masa #${tableId}`;
    } else if (delivery) {
        targetTitle = DeliveryChannels.get(delivery.channel).label + (delivery.externalOrderNo ? ` #${escapeReceiptText(delivery.externalOrderNo)}` : "");
    }

    var newTotal = calculateNewCartTotal();
    var deliveryHtml = "";
    if (delivery) {
        var isPaid = delivery.plan === "Online";
        var paymentLine = isPaid
            ? `*** ÖDENDİ - ${DeliveryChannels.get(delivery.channel).label.toUpperCase()} ***`
            : `${DeliveryChannels.planLabel(delivery.plan, delivery.channel).toUpperCase()}: ${newTotal.toFixed(2)} ₺`;
        var changeLine = !isPaid && delivery.changeFor
            ? `<div>Müşteri ${delivery.changeFor.toFixed(2)} ₺ verecek, para üstü: <strong>${(delivery.changeFor - newTotal).toFixed(2)} ₺</strong></div>`
            : "";
        deliveryHtml = `
            ${orderId ? `<div><strong>Sipariş No:</strong> #${orderId}</div>` : ''}
            ${delivery.customerName ? `<div><strong>Müşteri:</strong> ${escapeReceiptText(delivery.customerName)}</div>` : ''}
            ${delivery.customerPhone ? `<div><strong>Telefon:</strong> ${escapeReceiptText(delivery.customerPhone)}</div>` : ''}
            ${delivery.isPickup ? '<div><strong>GEL-AL</strong> (restorandan teslim)</div>' : ''}
            <div style="margin-top:4px; padding:4px; border:1px solid #000; text-align:center; font-weight:bold;">${paymentLine}</div>
            ${changeLine}`;
    }

    var itemsHtml = "";
    $.each(cart, function (i, item) {
        var lineTotal = (item.price * item.quantity).toFixed(2);
        itemsHtml += `
            <tr style="border-bottom: 1px dashed #ccc;">
                <td style="text-align:center; padding: 4px 0; font-weight:bold;">${item.quantity}</td>
                <td style="text-align:left; padding: 4px 5px; word-break: break-word;">${escapeHtml(item.name)}</td>
                <td style="text-align:right; padding: 4px 0;">${lineTotal} ₺</td>
            </tr>`;
    });

    var priorityBadgeHtml = isPriority ? `
        <div style="background-color:#dc3545; color:#fff; text-align:center; font-weight:bold; padding:4px; font-size:13px; margin:4px 0; border-radius:4px;">
            *** ACİL / VIP SİPARİŞ ***
        </div>` : '';

    var noteSectionHtml = generalNote ? `
        <div class="divider"></div>
        <div class="info-block" style="background-color: #f8f9fa; padding: 4px; border-radius: 4px;">
            <strong>Sipariş Notu:</strong> ${escapeReceiptText(generalNote)}
        </div>` : '';

    var receiptHtml = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Sipariş Fişi</title>
            <style>
                @page { size: 80mm 200mm; margin: 0; }
                body { font-family: 'Courier New', Courier, monospace; font-size: 11px; width: 72mm; margin: 0 auto; padding: 5px; color: #000; background-color: #fff; }
                .text-center { text-align: center; }
                .receipt-header { text-align: center; margin-bottom: 6px; }
                .receipt-logo { font-size: 18px; font-weight: bold; color: #000; margin: 0; text-transform: uppercase; }
                .divider { border-bottom: 1px dashed #000; margin: 5px 0; }
                .info-block { font-size: 11px; margin-bottom: 4px; line-height: 1.3; }
                table { width: 100%; border-collapse: collapse; margin: 6px 0; }
                th { font-size: 10px; border-bottom: 1px solid #000; border-top: 1px solid #000; padding: 3px 0; }
                .total-box { border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 5px 0; font-size: 13px; font-weight: bold; margin-top: 6px; }
                .footer-note { text-align: center; font-size: 10px; margin-top: 10px; }
            </style>
        </head>
        <body>
            <div class="receipt-header">
                <h1 class="receipt-logo">LezzetPOS</h1>
                <div class="receipt-sub">Yeni Sipariş Fişi</div>
            </div>
            ${priorityBadgeHtml}
            <div class="divider"></div>
            <div class="info-block">
                <div><strong>Tarih:</strong> ${nowStr}</div>
                <div><strong>Hedef:</strong> ${targetTitle}</div>
                ${orderType === "PaketServis" && delivery && delivery.address ? `<div style="margin-top:2px;"><strong>Adres:</strong> ${escapeReceiptText(delivery.address)}</div>` : ''}
                ${deliveryHtml}
            </div>
            ${noteSectionHtml}
            <div class="divider"></div>
            <table>
                <thead>
                    <tr>
                        <th style="text-align:center; width: 15%;">Adet</th>
                        <th style="text-align:left; width: 55%;">Ürün</th>
                        <th style="text-align:right; width: 30%;">Tutar</th>
                    </tr>
                </thead>
                <tbody>
                    ${itemsHtml}
                </tbody>
            </table>
            <div class="total-box">
                <div style="display:flex; justify-content:space-between;">
                    <span>YENİ SİPARİŞ TUTARI:</span>
                    <span>${calculateNewCartTotal().toFixed(2)} ₺</span>
                </div>
            </div>
            <div class="footer-note">
                <p style="margin:0; font-weight:bold;">Afiyet Olsun!</p>
            </div>
        </body>
        </html>
    `;

    var printWin = window.open('', '_blank', 'width=380,height=600,scrollbars=no,menubar=no,toolbar=no,location=no,status=no');
    if (printWin) {
        printWin.document.open();
        printWin.document.write(receiptHtml);
        printWin.document.close();

        setTimeout(function () {
            printWin.focus();
            printWin.print();
            printWin.close();
        }, 300);
    }
}

function loadTables() {
    $.ajax({
        url: "/Order/GetTables",
        type: "GET",
        cache: false,
        success: function (res) {
            posTablesLoaded = true;
            posTablesData = res.success && res.data ? res.data : [];
            // Açık duran masa penceresi yeni bilgiyle yenilenir
            if (posTableView === "cards" && bootstrap.Modal.getInstance(document.getElementById("posTableMapModal"))) renderPosTableSelection(true);
        },
        error: function () {
            posTablesLoaded = true;
            if (posTableView === "cards") $("#posTableCardGrid").html('<div class="text-center text-danger py-4">Masalar yüklenemedi.</div>');
        }
    });
}

function renderPosTableCards(sectionFilter) {
    var $grid = $("#posTableCardGrid");
    $grid.empty();

    if (!posTablesData.length) {
        $grid.html('<div class="pos-empty">' + (posTablesLoaded ? "Kayıtlı masa bulunamadı." : lzLoader("Masalar yükleniyor…")) + '</div>');
        return;
    }

    var filtered = sectionFilter === "Hepsi"
        ? posTablesData
        : posTablesData.filter(t => (t.section || "Salon").toLowerCase() === sectionFilter.toLowerCase());

    if (filtered.length === 0) {
        $grid.html('<div class="pos-empty">Bu alanda masa bulunmuyor.</div>');
        return;
    }

    filtered.forEach(function (t) {
        var amount = parseFloat(t.currentAmount || 0);
        var isOccupied = (t.status || "").toLowerCase() === "dolu" || amount > 0;
        $(`<button type="button" class="pos-table ${isOccupied ? "is-busy" : ""}">
                <span class="pos-table-name"><b>${escapeHtml(t.tableNumber)}</b><i class="fa-solid fa-chair"></i></span>
                <small>${escapeHtml(t.section || "Salon")}</small>
                <span class="pos-table-state">${isOccupied ? (amount > 0 ? posMoney(amount) : "Dolu · ödendi") : "Boş"}</span>
            </button>`)
            .on("click", function () { selectPosTable(t.tableId, t.tableNumber, isOccupied ? "Dolu" : "Bos"); })
            .appendTo($grid);
    });
}

function loadCategories() {
    $.get("/Category/GetCategories", function (res) {
        if (res.success && res.data) {
            posCategories = res.data.filter(c => c.IsActive);
            renderCategoryChips();
        }
    });
}

function renderCategoryChips() {
    var chip = (id, name) => `<button type="button" class="lz-chip ${id == activeCategoryId ? "is-active" : ""}" data-id="${id}" aria-pressed="${id == activeCategoryId}">${escapeHtml(name)}</button>`;
    $("#category-list").html(chip(0, "Tüm ürünler") + posCategories.map(c => chip(c.CategoryId, c.CategoryName)).join(""));
}

function loadProducts(categoryId) {
    activeCategoryId = categoryId;
    $.get("/Order/GetProducts", function (res) {
        if (res.success && res.data) {
            currentRawProducts = res.data;
            renderProductsView();
        }
    }).fail(function () {
        if (!currentRawProducts.length) $("#product-list").html('<div class="pos-empty text-danger">Ürünler yüklenemedi. Sayfayı yenileyin.</div>');
    });
}

function setProductView(mode) {
    currentViewMode = mode;
    try { localStorage.setItem("posProductView", mode); } catch (e) { }
    $("#btnGridView").toggleClass("active", mode === "grid");
    $("#btnTableView").toggleClass("active", mode === "table");
    $("#product-list").toggleClass("is-compact", mode === "table");
}

// Ürün kartları: karta dokununca sepete eklenir, köşede sepetteki adet görünür.
// Arama yazılınca kategoriye bakılmaz, bütün ürünlerde aranır.
function renderProductsView() {
    var query = posSearchKey($("#txtPosSearch").val()).trim();
    var list = currentRawProducts.filter(p => p.IsCategoryActive !== false)
        .filter(p => query ? posSearchKey(p.ProductName).indexOf(query) !== -1 : (activeCategoryId == 0 || p.CategoryId == activeCategoryId));

    if (!list.length) {
        $("#product-list").html('<div class="pos-empty"><i class="fa-solid fa-utensils me-2"></i>' + (query ? "Aramanıza uygun ürün yok." : "Bu kategoride ürün yok.") + '</div>');
        return;
    }

    $("#product-list").html(list.map(function (p) {
        var out = p.IsAvailable === false;
        var name = escapeHtml(p.ProductName);
        return `
            <div class="pos-product ${out ? "is-out" : ""}" data-id="${p.ProductId}">
                <button type="button" class="pos-product-add" ${out ? "disabled" : ""}>
                    <img src="${escapeHtml(p.ImageUrl || "/Content/images/default-food.png")}" alt="" loading="lazy">
                    <span class="pos-product-name">${name}</span>
                    <span class="pos-product-price">${out ? "Tükendi" : posMoney(p.Price)}</span>
                </button>
                <button type="button" class="pos-product-info" title="Ürün bilgisi" aria-label="${name} bilgisi"><i class="fa-solid fa-info"></i></button>
                <span class="pos-product-qty"></span>
            </div>`;
    }).join(""));
    updateProductQuantities();
}

function updateProductQuantities() {
    $("#product-list .pos-product").each(function () {
        var id = $(this).data("id");
        var item = cart.find(x => x.id == id);
        $(this).toggleClass("in-cart", !!item).find(".pos-product-qty").text(item ? item.quantity : "");
    });
}

function openProductDetailModal(productId) {
    var product = currentRawProducts.find(p => p.ProductId == productId);
    if (product) {
        var isAvailable = product.IsAvailable !== false;

        var displayDescription = "Bu ürün için detaylı açıklama girilmemiştir.";
        if (product.Description && product.Description.trim() !== "") {
            var rawDesc = product.Description.trim();
            if (rawDesc.startsWith("{") && rawDesc.endsWith("}")) {
                try {
                    var parsed = JSON.parse(rawDesc);
                    if (parsed.productDesc && parsed.productDesc.trim() !== "") {
                        displayDescription = parsed.productDesc;
                    } else if (parsed.chefTip && parsed.chefTip.trim() !== "") {
                        displayDescription = parsed.chefTip;
                    } else {
                        displayDescription = "Standart porsiyon olarak hazırlanmaktadır.";
                    }
                } catch (e) {
                    displayDescription = "Standart porsiyon olarak hazırlanmaktadır.";
                }
            } else {
                displayDescription = rawDesc;
            }
        }

        $("#modalProductName").text(product.ProductName);
        $("#modalProductImage").attr("src", product.ImageUrl || '/Content/images/default-food.png');
        $("#modalProductCategory").text(product.CategoryName || 'Genel');
        $("#modalProductDescription").text(displayDescription);
        $("#modalProductPrice").text(posMoney(product.Price));

        var $addBtn = $("#btnModalAddToCart");
        if (isAvailable) {
            $addBtn.prop("disabled", false).removeClass("btn-secondary").addClass("btn-purple-main").html('<i class="fa-solid fa-plus me-1"></i>Sepete Ekle');
            $addBtn.off("click").on("click", function () {
                addToCart(product.ProductId);
                var modalElem = document.getElementById('productDetailModal');
                var modalInstance = bootstrap.Modal.getInstance(modalElem);
                if (modalInstance) modalInstance.hide();
            });
        } else {
            $addBtn.prop("disabled", true).removeClass("btn-purple-main").addClass("btn-secondary").html('<i class="fa-solid fa-ban me-1"></i>Tükendi (Sipariş Verilemez)');
        }

        var modal = new bootstrap.Modal(document.getElementById('productDetailModal'));
        modal.show();
    }
}

function filterCategory(catId) {
    activeCategoryId = catId;
    $("#txtPosSearch").val("");
    renderCategoryChips();
    renderProductsView();
    loadProducts(catId); // stok durumu güncellensin
}

function addToCart(id) {
    var product = currentRawProducts.find(x => x.ProductId == id);
    if (!product || product.IsAvailable === false) return;
    if (!isTargetConfirmed) {
        openInitialModal(id);
        return;
    }

    var item = cart.find(x => x.id === id);
    if (item) item.quantity += 1;
    else cart.push({ id: id, name: product.ProductName, price: product.Price, quantity: 1 });
    renderCart();

    var $card = $(`#product-list .pos-product[data-id="${id}"]`).removeClass("just-added");
    if ($card.length) { void $card[0].offsetWidth; $card.addClass("just-added"); }
}

function updateQuantity(id, change) {
    var item = cart.find(x => x.id === id);
    if (item) {
        item.quantity += change;
        if (item.quantity <= 0) {
            removeFromCart(id);
            return;
        }
    }
    renderCart();
}

function removeFromCart(id) {
    cart = cart.filter(x => x.id !== id);
    renderCart();
}

function renderCart() {
    $("#cart-items").html(cart.length ? cart.map(item => `
        <div class="pos-line">
            <div class="pos-line-name"><b>${escapeHtml(item.name)}</b><small>${posMoney(item.price)}</small></div>
            <div class="pos-qty">
                <button type="button" data-id="${item.id}" data-qty="-1" aria-label="Azalt">−</button>
                <span>${item.quantity}</span>
                <button type="button" data-id="${item.id}" data-qty="1" aria-label="Artır">+</button>
            </div>
            <span class="pos-line-total">${posMoney(item.price * item.quantity)}</span>
            <button type="button" class="pos-line-remove" data-remove="${item.id}" aria-label="Sepetten çıkar"><i class="fa-solid fa-xmark"></i></button>
        </div>`).join("")
        : '<div class="pos-cart-empty"><i class="fa-solid fa-hand-pointer"></i>Eklemek için ürüne dokunun.</div>');

    var total = calculateExistingTotal() + calculateNewCartTotal();
    var count = cart.reduce((sum, x) => sum + x.quantity, 0);
    $("#lblCartTotalTitle").text(existingCart.length ? "Masanın toplamı" : "Toplam");
    $("#total-price").text(posMoney(total));
    $("#posMobileBar").toggleClass("d-none", !count);
    $("#posMobileCount").text(count + " ürün");
    $("#posMobileTotal").text(posMoney(calculateNewCartTotal()));
    renderSubmitButton();
    updateProductQuantities();
}

function renderSubmitButton() {
    $("#btn-submit-order").prop("disabled", submitButtonBusy || !cart.length).html(submitButtonBusy
        ? '<i class="fa-solid fa-spinner fa-spin me-2"></i>Gönderiliyor…'
        : '<i class="fa-solid fa-paper-plane me-2"></i>Mutfağa gönder' + (cart.length ? " · " + posMoney(calculateNewCartTotal()) : ""));
}

function calculateExistingTotal() {
    return existingCart.reduce((sum, x) => sum + (x.price * x.quantity), 0);
}

function calculateNewCartTotal() {
    return cart.reduce((sum, x) => sum + (x.price * x.quantity), 0);
}

function calculateTotal() {
    return calculateNewCartTotal();
}

// ===================================================
// HIZLI SİPARİŞ NOTU ŞABLON YÖNETİMİ
// ===================================================
function loadQuickNotes() {
    var savedNotes = localStorage.getItem("POSQuickNotesList");
    if (savedNotes) {
        try {
            currentQuickNotes = JSON.parse(savedNotes);
        } catch (e) {
            currentQuickNotes = [...defaultQuickNotes];
        }
    } else {
        currentQuickNotes = [...defaultQuickNotes];
        saveQuickNotesToStorage();
    }
    renderQuickNotes();
}

function saveQuickNotesToStorage() {
    localStorage.setItem("POSQuickNotesList", JSON.stringify(currentQuickNotes));
}

function renderQuickNotes() {
    var $wrapper = $("#quickNoteBadgesWrapper");
    $wrapper.empty();

    $.each(currentQuickNotes, function (i, noteText) {
        var tagHtml = `
            <span class="btn-quick-tag" onclick="appendQuickNoteToTextarea(currentQuickNotes[${i}])">
                <span>${escapeHtml(noteText)}</span>
                <i class="fa-solid fa-xmark tag-delete-btn" onclick="event.stopPropagation(); deleteQuickNote(${i})" title="Şablonu Sil"></i>
            </span>
        `;
        $wrapper.append(tagHtml);
    });

    // Yeni Ekle (+) Butonu
    var addBtnHtml = `
        <button type="button" class="btn-quick-tag-add" onclick="promptAddNewQuickNote()" title="Yeni Not Şablonu Ekle">
            <i class="fa-solid fa-plus me-1"></i>Ekle
        </button>
    `;
    $wrapper.append(addBtnHtml);
}

function appendQuickNoteToTextarea(tagText) {
    var $textarea = $("#txtOrderGeneralNote");
    var currentText = $textarea.val().trim();

    if (currentText === "") {
        $textarea.val(tagText);
    } else {
        // Eğer not zaten ekliyse mükerrer ekleme uyarısı
        var tags = currentText.split(",").map(t => t.trim());
        if (!tags.includes(tagText)) {
            $textarea.val(currentText + ", " + tagText);
        }
    }
    $textarea.focus();
}

function clearOrderNote() {
    $("#txtOrderGeneralNote").val("");
}

function promptAddNewQuickNote() {
    Swal.fire({
        title: 'Yeni Hazır Not Şablonu',
        input: 'text',
        inputPlaceholder: 'Örn: Sosu Ayrı, Az Pişmiş, vb.',
        showCancelButton: true,
        confirmButtonColor: '#4a154b',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Kaydet',
        cancelButtonText: 'Vazgeç',
        inputValidator: (value) => {
            if (!value || value.trim() === "") {
                return 'Lütfen bir not metni giriniz!';
            }
            if (currentQuickNotes.includes(value.trim())) {
                return 'Bu şablon zaten listenizde mevcut!';
            }
        }
    }).then((result) => {
        if (result.isConfirmed && result.value) {
            var newNote = result.value.trim();
            currentQuickNotes.push(newNote);
            saveQuickNotesToStorage();
            renderQuickNotes();

            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'success',
                title: `"${newNote}" şablonu eklendi!`,
                showConfirmButton: false,
                timer: 1200
            });
        }
    });
}

function deleteQuickNote(index) {
    if (index >= 0 && index < currentQuickNotes.length) {
        var removed = currentQuickNotes.splice(index, 1);
        saveQuickNotesToStorage();
        renderQuickNotes();

        Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'info',
            title: `"${removed}" şablonu silindi.`,
            showConfirmButton: false,
            timer: 1000
        });
    }
}

// ---------- MASA SEÇİMİ: KARTLAR | KROKİ ----------
// Kroki görünümü yalnızca Admin'in Kroki Yönetimi'nde çizip YAYINLADIĞI alanları gösterir
// (FloorPlanController.GetPublishedPlan). Yayınlanmış kroki yoksa uyarı verilir, kartlar kullanılır.
var posTableView = readPosTableView();
var posTableSection = "Hepsi";
var posFloorPlanData = null;
var posPlanTimer = null;
var posPlanOpen = false;
var posHubLive = false;
var posPlanPushTimer = null;

// Kroki açıkken masa durumları güncel tutulur:
// - Canlı bağlantı (SignalR) varken kamera durumu değişince (onTableCameraStatus) ve yeni sipariş gelince
//   (onNewOrderCreated) kroki hemen yenilenir. Ödeme / masa kapatma için bildirim olmadığından ayrıca
//   30 sn'de bir yedek yenileme yapılır.
// - Canlı bağlantı yoksa (kurulamadı / koptu) eskisi gibi 5 sn'de bir yenilenir.
var POS_PLAN_POLL_LIVE_MS = 30000;
var POS_PLAN_POLL_OFFLINE_MS = 5000;

$(function () {
    $("#posTableMapModal")
        .on("shown.bs.modal", function () {
            posPlanOpen = true;
            restartPosPlanPolling();
        })
        .on("hidden.bs.modal", function () {
            posPlanOpen = false;
            clearInterval(posPlanTimer);
            clearTimeout(posPlanPushTimer);
        });
    initPosSignalR();
});

function restartPosPlanPolling() {
    clearInterval(posPlanTimer);
    if (!posPlanOpen) return;
    posPlanTimer = setInterval(function () {
        if (posTableView === "plan") renderPosTableSelection(true);
    }, posHubLive ? POS_PLAN_POLL_LIVE_MS : POS_PLAN_POLL_OFFLINE_MS);
}

// Art arda gelen bildirimler tek yenilemede birleşir
function refreshPosPlanSoon() {
    if (!posPlanOpen || posTableView !== "plan") return;
    clearTimeout(posPlanPushTimer);
    posPlanPushTimer = setTimeout(function () { renderPosTableSelection(true); }, 300);
}

function setPosHubLive(live) {
    if (posHubLive === live) return;
    posHubLive = live;
    restartPosPlanPolling();
    if (live) refreshPosPlanSoon();   // kopukken kaçan değişiklikler gelsin
}

function initPosSignalR() {
    if (!($.connection && $.connection.orderHub)) return;
    var hub = $.connection.orderHub;

    hub.client.onTableCameraStatus = function () { refreshPosPlanSoon(); };
    hub.client.onNewOrderCreated = function () { refreshPosPlanSoon(); };

    $.connection.hub.qs = { access_token: getAuthToken() };
    $.connection.hub.reconnecting(function () { setPosHubLive(false); });
    $.connection.hub.reconnected(function () { setPosHubLive(true); });
    $.connection.hub.disconnected(function () {
        setPosHubLive(false);
        schedulePosHubConnect(5000);   // kalıcı kopma: kendimiz yeniden bağlanırız
    });
    connectPosHub();
}

var posHubRetryTimer = null;

function connectPosHub() {
    posHubRetryTimer = null;
    $.connection.hub.start()
        .done(function () { setPosHubLive(true); })
        .fail(function () {
            setPosHubLive(false);
            schedulePosHubConnect(10000);   // sunucuya ulaşılamıyor: aralıklı tekrar dene
        });
}

function schedulePosHubConnect(delayMs) {
    if (posHubRetryTimer) return;   // zaten bekleyen bir deneme var
    posHubRetryTimer = setTimeout(connectPosHub, delayMs);
}

function readPosTableView() {
    try { return localStorage.getItem("posTableView") === "plan" ? "plan" : "cards"; } catch (e) { return "cards"; }
}

function openPosTableSelection() {
    posTableSection = posTableView === "plan" ? null : "Hepsi";
    renderPosTableSelection();
    bootstrap.Modal.getOrCreateInstance(document.getElementById('posTableMapModal')).show();
}

function setPosTableView(mode) {
    posTableView = mode;
    try { localStorage.setItem("posTableView", mode); } catch (e) { }
    if (mode === "plan" && posTableSection === "Hepsi") posTableSection = null;
    if (mode === "cards" && !posTableSection) posTableSection = "Hepsi";
    renderPosTableSelection();
}

// silent: arka plan yenilemesi; "yükleniyor" gösterilmez, sekme korunur
function renderPosTableSelection(silent) {
    $("#btnPosViewCards").toggleClass("active", posTableView === "cards");
    $("#btnPosViewPlan").toggleClass("active", posTableView === "plan");
    $("#posTableCardGrid").toggleClass("d-none", posTableView === "plan");
    $("#posFloorPlan").toggleClass("d-none", posTableView !== "plan");

    if (posTableView === "cards") {
        renderPosSectionTabs(posSectionsFromTables(), true);
        renderPosTableCards(posTableSection || "Hepsi");
        return;
    }

    // Kroki her açılışta yeniden alınır: masaların dolu/boş durumu güncel olsun
    if (!silent) $("#posFloorPlan").html('<div class="py-5">' + lzLoader("Kroki yükleniyor…") + '</div>');
    $.get("/FloorPlan/GetPublishedPlan", function (res) {
        if (silent && posTableView !== "plan") return;
        if (!res || !res.success) {
            if (silent) return;
            $("#posFloorPlan").html('<div class="text-center text-danger py-5">Kroki yüklenemedi.</div>');
            return;
        }
        posFloorPlanData = res.data;
        var sections = posFloorPlanData.sections;

        // Hiç yayınlanmış kroki yok: krokiden seçim yapılamaz
        if (!sections.length) {
            $("#posSectionTabs").empty();
            $("#posFloorPlan").html(`
                <div class="plan-missing">
                    <i class="fa-solid fa-map-location-dot"></i>
                    <h6>Restoranın krokisi henüz tamamlanmadı</h6>
                    <p>Krokiden masa seçebilmek için yöneticinin <b>Kroki Yönetimi</b>'nde her kat/alan için binanın şeklini çizip
                       masaları yerleştirmesi ve krokiyi <b>yayınlaması</b> gerekir. O zamana kadar masaları kartlardan seçebilirsiniz.</p>
                    <button type="button" class="btn btn-purple btn-sm" onclick="setPosTableView('cards')"><i class="fa-solid fa-grip me-1"></i>Kartlarla Seç</button>
                </div>`);
            return;
        }

        if (!posTableSection || sections.indexOf(posTableSection) === -1) posTableSection = sections[0];
        renderPosSectionTabs(sections, false);
        var missing = posFloorPlanData.unpublishedSections || [];
        var notice = missing.length
            ? `<div class="alert alert-warning py-2 small mb-2"><i class="fa-solid fa-triangle-exclamation me-1"></i>Krokisi tamamlanmamış alan: <b>${missing.map(function (s) { return $("<div>").text(s).html(); }).join(", ")}</b>. Bu alanlardaki masaları kartlardan seçin.</div>`
            : "";
        $("#posFloorPlan").html(notice + posCameraAlertsHtml(posFloorPlanData.tables) + '<div id="posFloorPlanCanvas"></div>');
        FloorPlan.render("#posFloorPlanCanvas", posFloorPlanData, posTableSection, {
            showStatus: true,
            onTableClick: function (t) {
                selectPosTable(t.tableId, t.tableNumber, t.isOccupied ? "Dolu" : "Bos");
            }
        });
    });
}

// Masa doluluk kamerasının sistemle çeliştiği masalar (tüm alanlar); tıklanınca o masanın alanı açılır
function posCameraAlertsHtml(tables) {
    var alerts = (tables || []).map(function (t) { return { table: t, text: FloorPlan.cameraAlert(t) }; })
        .filter(function (a) { return a.text; });
    // Kamera haber vermiyorsa son durumlar güncel değildir; uyarı üretilmez, yalnızca bilgi verilir
    var stale = (tables || []).filter(function (t) { return t.cameraStale; });
    var staleHtml = "";
    if (stale.length) {
        var last = stale.map(function (t) { return t.cameraTime || ""; }).sort().pop();
        staleHtml = `<span class="camera-stale-note"><i class="fa-solid fa-video-slash"></i>Kamera bağlantısı yok: ${stale.length} masanın kamera bilgisi güncel değil${last ? " (son bilgi " + FloorPlan.escapeHtml(last) + ")" : ""}</span>`;
    }
    if (!alerts.length && !staleHtml) return "";
    return '<div class="camera-alerts">' + staleHtml + alerts.map(function (a) {
        return `<span class="camera-alert-chip" data-section="${FloorPlan.escapeHtml(a.table.section)}">
                    <i class="fa-solid fa-video"></i><b>${FloorPlan.escapeHtml(a.table.tableNumber)}</b>${FloorPlan.escapeHtml(a.text)}
                </span>`;
    }).join("") + "</div>";
}

$(document).on("click", ".camera-alert-chip", function () {
    posTableSection = $(this).data("section");
    renderPosTableSelection(true);
});

function posSectionsFromTables() {
    var sections = [];
    $.each(posTablesData || [], function (i, t) {
        var s = t.section || "Salon";
        if (!sections.some(function (x) { return x.toLowerCase() === s.toLowerCase(); })) sections.push(s);
    });
    return sections;
}

function renderPosSectionTabs(sections, includeAll) {
    var active = posTableSection || (includeAll ? "Hepsi" : sections[0]);
    var items = (includeAll ? ["Hepsi"] : []).concat(sections);
    var html = items.map(function (s) {
        var label = s === "Hepsi" ? "Tümü" : s;
        return `<li class="nav-item"><button class="nav-link fw-bold py-2 rounded-3 ${s === active ? "active" : ""}" data-section="${$("<div>").text(s).html()}">${$("<div>").text(label).html()}</button></li>`;
    }).join("");
    $("#posSectionTabs").html(html);
}

// Kart ya da krokiden seçilen masa siparişe bağlanır; dolu masada mevcut adisyon yüklenir
function selectPosTable(selectedId, selectedName, status) {
    $("#tableId").val(selectedId);

    var modalInstance = bootstrap.Modal.getInstance(document.getElementById('posTableMapModal'));
    if (modalInstance) modalInstance.hide();

    $("#orderType").val("Masa");
    startNewCart();
    confirmTargetSession(selectedName);
    if (status === "Dolu") loadTableActiveOrder(selectedId);
    addPendingProduct();
}
