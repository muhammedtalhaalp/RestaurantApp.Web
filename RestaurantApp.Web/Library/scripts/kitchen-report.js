// Global AJAX Ayarı (JWT Token Otomatik Eklenir)
$.ajaxSetup({
    beforeSend: function (xhr) {
        var token = localStorage.getItem("JWToken");
        if (token) {
            xhr.setRequestHeader("Authorization", "Bearer " + token);
        }
    }
});

var rawReportData = [];

function krMoney(v) {
    return (Number(v) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
}

// Satırdaki içerik özeti: ilk üç ürün, kalanı "+N ürün"
function krItems(items) {
    if (!items || !items.length) return '<span class="text-muted">-</span>';
    var html = items.slice(0, 3).map(function (p) {
        return '<span class="kr-item' + (p.isReturned ? " is-returned" : "") + '"><b>' + Number(p.quantity) + '×</b> ' + escapeHtml(p.productName) + '</span>';
    }).join("");
    return html + (items.length > 3 ? '<span class="kr-more">+' + (items.length - 3) + ' ürün</span>' : '');
}

$(document).ready(function () {
    console.log("Mutfak Raporu JS Yüklendi.");

    fetchKitchenReport();

    // Satırın herhangi bir yerine basınca sipariş içeriği açılır
    $("#tblKitchenReportBody").on("click", "tr[data-id]", function () {
        showOrderDetailsModal(Number($(this).data("id")));
    });

    $("#txtReportDate").on("change", function () {
        fetchKitchenReport();
    });

    // ARAMA KUTUSUNA YAZILINCA VEYA İÇERİĞİ TEMİZLENİNCE BUTON FİLTRELERİNİ SIFIRLA
    $("#filterSearchText").on("keyup input search", function () {
        if ($(this).val().trim() !== "") {
            $("#chkHasNote").prop("checked", false);
            $("#chkHasReturned").prop("checked", false);
        }
        applyFilters();
    });

    $("#filterOrderType").on("change", function () {
        applyFilters();
    });

    // MÜŞTERİ NOTU BUTONUNA TIKLANDIĞINDA İADE FİLTRESİNİ VE ARAMA KUTUSUNU SIFIRLA
    $("#chkHasNote").on("change", function () {
        if ($(this).is(":checked")) {
            $("#chkHasReturned").prop("checked", false);
            $("#filterSearchText").val("");
        }
        applyFilters();
    });

    // İADE / İPTAL BUTONUNA TIKLANDIĞINDA MÜŞTERİ NOTU FİLTRESİNİ VE ARAMA KUTUSUNU SIFIRLA
    $("#chkHasReturned").on("change", function () {
        if ($(this).is(":checked")) {
            $("#chkHasNote").prop("checked", false);
            $("#filterSearchText").val("");
        }
        applyFilters();
    });

    // FİLTRELERİ TEMİZLE BUTONU
    $("#btnClearFilters").on("click", function () {
        $("#filterSearchText").val("");
        $("#filterOrderType").val("");
        $("#chkHasNote").prop("checked", false);
        $("#chkHasReturned").prop("checked", false);
        applyFilters();
    });

    $("#btnExportExcel").on("click", function () {
        exportTableToExcel();
    });
});

function fetchKitchenReport() {
    var selectedDate = $("#txtReportDate").val();
    if (!selectedDate) return;

    var $tbody = $("#tblKitchenReportBody");
    $tbody.html(`
        <tr>
            <td colspan="5" class="py-5">${lzLoader("Sipariş verileri getiriliyor…")}</td>
        </tr>`);

    $.ajax({
        url: "/Admin/GetKitchenReportByDate",
        type: "GET",
        data: { reportDate: selectedDate },
        cache: false,
        success: function (res) {
            if (res.success && res.data) {
                rawReportData = res.data;
                applyFilters();
            } else {
                rawReportData = [];
                renderReportTable([]);
            }
        },
        error: function (xhr) {
            console.error("Mutfak Raporu Çekme Hatası:", xhr);
            rawReportData = [];
            renderReportTable([]);
        }
    });
}

function applyFilters() {
    var searchText = ($("#filterSearchText").val() || "").toLowerCase().trim();
    var orderType = $("#filterOrderType").val();
    var onlyHasNote = $("#chkHasNote").is(":checked");
    var onlyHasReturned = $("#chkHasReturned").is(":checked");

    var filteredList = rawReportData.filter(function (item) {
        // 1. Sipariş Türü Filtresi
        if (orderType && item.orderType !== orderType) {
            return false;
        }

        // 2. Müşteri Notu Filtresi
        if (onlyHasNote && (!item.orderNote || item.orderNote.trim() === "")) {
            return false;
        }

        // 3. İade / İptal Filtresi
        if (onlyHasReturned) {
            var hasReturnedItem = item.items && item.items.some(function (p) { return p.isReturned === true; });
            if (!hasReturnedItem) {
                return false;
            }
        }

        // 4. Metin Arama Filtresi
        if (searchText) {
            var matchTitle = (item.title || "").toLowerCase().includes(searchText);
            var matchAddress = (item.deliveryAddress || "").toLowerCase().includes(searchText);
            var matchOrderId = (item.orderId || "").toString().includes(searchText);
            var matchOrderNote = (item.orderNote || "").toLowerCase().includes(searchText);

            var matchProduct = false;
            if (item.items && item.items.length > 0) {
                matchProduct = item.items.some(function (p) {
                    var matchName = (p.productName || "").toLowerCase().includes(searchText);
                    var matchReason = (p.returnReason || "").toLowerCase().includes(searchText);
                    return matchName || matchReason;
                });
            }

            return matchTitle || matchAddress || matchOrderId || matchOrderNote || matchProduct;
        }

        return true;
    });

    renderReportTable(filteredList);
}

function renderReportTable(dataList) {
    var $tbody = $("#tblKitchenReportBody");
    var dayTotal = 0;

    if (!dataList || dataList.length === 0) {
        $tbody.html(`
            <tr>
                <td colspan="5" class="text-center py-5 text-muted">
                    <i class="fa-solid fa-folder-open fs-2 mb-2 d-block opacity-50"></i>
                    <span>Seçilen tarihte ve filtrede mutfak sipariş kaydı bulunamadı.</span>
                </td>
            </tr>`);
        $("#lblReportSummary").text("Toplam 0 sipariş gösteriliyor.");
        $("#lblDayTotalAmount").text(krMoney(0));
        return;
    }

    var html = "";
    $.each(dataList, function (i, order) {
        var isCancelled = order.status === "İptal";
        if (!isCancelled) dayTotal += (order.totalAmount || 0);

        var isMasa = order.orderType === "Masa";

        var tags = isCancelled ? '<span class="kr-tag is-red">İptal</span>' : "";
        if ((order.items || []).some(function (p) { return p.isReturned; })) tags += '<span class="kr-tag is-red">İade var</span>';
        if (order.orderNote && order.orderNote.trim()) tags += '<span class="kr-tag"><i class="fa-solid fa-note-sticky me-1"></i>Not</span>';

        html += `
            <tr data-id="${Number(order.orderId)}">
                <td class="kr-time">${escapeHtml(order.orderTime)}</td>
                <td>
                    <div class="kr-order">
                        <span class="kr-icon${isMasa ? "" : " is-delivery"}"><i class="fa-solid ${isMasa ? "fa-chair" : "fa-motorcycle"}"></i></span>
                        <div class="kr-order-text">
                            <div><b>${escapeHtml(order.title)}</b> <span class="kr-no">#${Number(order.orderId)}</span>${tags}</div>
                            ${isMasa ? "" : `<small>${escapeHtml(order.deliveryAddress || "Adres girilmedi")}</small>`}
                        </div>
                    </div>
                </td>
                <td class="kr-c-items">${krItems(order.items)}</td>
                <td class="lz-n kr-price${isCancelled ? " text-decoration-line-through text-muted" : ""}">${krMoney(order.totalAmount)}</td>
                <td class="kr-c-go"><button type="button" class="kr-go" title="İçeriği gör" aria-label="Sipariş içeriğini gör"><i class="fa-solid fa-chevron-right"></i></button></td>
            </tr>`;
    });

    $tbody.html(html);
    $("#lblReportSummary").text(`Toplam ${dataList.length} sipariş gösteriliyor.`);
    $("#lblDayTotalAmount").text(krMoney(dayTotal));
}

function showOrderDetailsModal(orderId) {
    var order = rawReportData.find(function (x) { return x.orderId === orderId; });
    if (!order) return;

    var isMasa = order.orderType === "Masa";

    var firstTime = order.firstOrderTime || order.orderTime || "--:--";
    var deliveryTime = order.lastDeliveryTime || "--:--";
    var closedTime = order.tableClosedTime || "--:--";

    var infoText = `
        <div class="d-flex justify-content-between align-items-center mb-3">
            <span class="fw-bold text-dark fs-6"><i class="fa-solid ${isMasa ? 'fa-chair' : 'fa-motorcycle'} me-2" style="color:#4a154b;"></i>${escapeHtml(order.title)}</span>
            <span class="badge bg-secondary-subtle text-dark border px-2 py-1 fw-bold">Sipariş #${order.orderId}</span>
        </div>
        <div class="row g-2 text-center pt-2 border-top extra-small">
            <div class="col-4">
                <div class="p-2 bg-white rounded border h-100 d-flex flex-column justify-content-center align-items-center">
                    <span class="text-muted d-block mb-1">İlk Sipariş</span>
                    <strong class="text-dark fs-6">${firstTime}</strong>
                </div>
            </div>
            <div class="col-4">
                <div class="p-2 bg-white rounded border h-100 d-flex flex-column justify-content-center align-items-center">
                    <span class="text-muted d-block mb-1">Teslimat Saati</span>
                    <strong class="text-dark fs-6">${deliveryTime}</strong>
                </div>
            </div>
            <div class="col-4">
                <div class="p-2 bg-white rounded border h-100 d-flex flex-column justify-content-center align-items-center">
                    <span class="text-muted d-block mb-1">Masa Boşalma</span>
                    <strong class="text-dark fs-6">${closedTime}</strong>
                </div>
            </div>
        </div>
    `;

    if (!isMasa && order.deliveryAddress) {
        infoText += `<div class="mt-2 pt-2 border-top extra-small text-muted"><i class="fa-solid fa-location-dot me-1"></i>Adres: ${escapeHtml(order.deliveryAddress)}</div>`;
    }

    if (order.status === "İptal") {
        infoText += `<div class="mt-2 pt-2 border-top extra-small text-danger fw-bold"><i class="fa-solid fa-ban me-1"></i>Sipariş iptal edildi: ${escapeHtml(order.cancelReason || "sebep yazılmamış")}</div>`;
    }

    if (order.orderNote) {
        infoText += `<div class="mt-2 pt-2 border-top extra-small text-dark fw-bold bg-warning-subtle p-2 rounded"><i class="fa-solid fa-note-sticky me-1 text-warning-emphasis"></i>Sipariş Notu: "${escapeHtml(order.orderNote)}"</div>`;
    }

    $("#modalOrderInfoBar").html(infoText);
    $("#modalTotalAmount").text(krMoney(order.totalAmount));

    var containerHtml = "";
    if (order.items && order.items.length > 0) {
        $.each(order.items, function (idx, item) {
            var isRet = item.isReturned || false;
            var titleStyle = isRet ? 'text-decoration: line-through; color: #dc2626 !important;' : 'color: #212529;';
            var bgStyle = isRet ? 'background-color: #fef2f2; border-left: 4px solid #dc2626;' : 'background-color: #ffffff;';

            var returnedBadge = isRet
                ? `<span class="badge bg-danger text-white ms-2 extra-small"><i class="fa-solid fa-rotate-left me-1"></i>İADE EDİLDİ</span>`
                : ``;

            var reasonHtml = isRet
                ? `<div class="text-danger extra-small fw-bold mt-1"><i class="fa-solid fa-circle-exclamation me-1"></i>İade Sebebi: "${escapeHtml(item.returnReason || 'Belirtilmedi')}"</div>`
                : ``;

            containerHtml += `
                <div class="modal-product-item p-2 mb-2 rounded border ${isRet ? 'border-danger-subtle' : ''}" style="${bgStyle}">
                    <div class="d-flex justify-content-between align-items-center">
                        <div>
                            <h6 class="fw-bold mb-0" style="${titleStyle}">
                                ${escapeHtml(item.productName)}
                                ${returnedBadge}
                            </h6>
                            <span class="text-muted extra-small">${item.quantity} Adet x ${krMoney(item.unitPrice)}</span>
                        </div>
                        <span class="fw-bold ${isRet ? 'text-decoration-line-through text-muted' : ''}" style="${isRet ? '' : 'color: #4a154b;'}">
                            ${krMoney(item.totalLinePrice)}
                        </span>
                    </div>
                    ${reasonHtml}
                </div>`;
        });
    } else {
        containerHtml = `<div class="text-center text-muted py-3">Ürün detay bilgisi bulunamadı.</div>`;
    }

    $("#modalProductsContainer").html(containerHtml);

    var bsModal = new bootstrap.Modal(document.getElementById('modalOrderItems'));
    bsModal.show();
}

function exportTableToExcel() {
    if (!rawReportData || rawReportData.length === 0) {
        Swal.fire({
            icon: 'warning',
            title: 'Aktarılacak Veri Yok',
            text: 'Seçilen tarihte dışa aktarılacak mutfak sipariş verisi bulunmuyor.',
            confirmButtonColor: '#4a154b'
        });
        return;
    }

    var exportData = [];
    $.each(rawReportData, function (i, item) {
        var itemsSummary = item.items ? item.items.map(function (p) {
            var retStr = p.isReturned ? ` [İADE EDİLDİ: ${p.returnReason || ''}]` : '';
            return `${p.productName} (${p.quantity} Adet)${retStr}`;
        }).join(', ') : '';

        exportData.push({
            "Sipariş No": "#" + item.orderId,
            "Sipariş Saati": item.orderTime,
            "İlk Sipariş Saati": item.firstOrderTime || item.orderTime,
            "Son Teslimat Saati": item.lastDeliveryTime || "--:--",
            "Masa Boşalma Saati": item.tableClosedTime || "--:--",
            "Sipariş Türü": item.orderType,
            "Durum": item.status,
            "Masa / Adres": item.title + (item.deliveryAddress ? " - " + item.deliveryAddress : ""),
            "Sipariş Notu": item.orderNote || "-",
            "Ürün İçeriği": itemsSummary,
            "Sipariş Fiyatı (TL)": parseFloat(item.totalAmount || 0).toFixed(2)
        });
    });

    var ws = XLSX.utils.json_to_sheet(exportData);
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Mutfak Raporu");

    var reportDate = $("#txtReportDate").val() || "Tarihsiz";
    XLSX.writeFile(wb, `Mutfak_Raporu_${reportDate}.xlsx`);
}