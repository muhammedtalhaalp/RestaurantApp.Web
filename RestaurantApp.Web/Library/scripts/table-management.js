$(document).ready(function () {
    var allTablesData = [];
    var currentSectionFilter = "Hepsi";
    // Alanlar sunucuda (FloorPlanSections) tutulur; kroki ile aynı liste. [{section, tableCount, elementCount, isPublished}]
    var sectionList = [];
    var customSections = [];
    var currentAdminTableTotal = 0;
    var rawAdminTableItems = [];
    var selectedAdminItemsForPay = {};
    var currentAdminPayTargetAmount = 0;

    // Eskiden alanlar yalnızca bu tarayıcıda (localStorage) tutuluyordu. O listede olup sunucuda olmayan,
    // admin'in kendi eklediği alanlar bir kez sunucuya taşınır; sabit varsayılan liste taşınmaz.
    var LEGACY_SECTIONS_KEY = "custom_restaurant_sections";
    var LEGACY_DEFAULTS = ["salon", "bahçe", "balkon", "teras", "üst kat"];

    function escapeHtml(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    function sameSection(a, b) {
        return (a || "").toLocaleLowerCase("tr-TR") === (b || "").toLocaleLowerCase("tr-TR");
    }

    BillActions.changeBox("adminSplitPaymentModal", "#numAdminCashPay");
    loadTables();

    // Dağılım inputları kontrolü
    $(document).on("input", ".admin-pay-input", function () {
        calculateAdminRemainingPayment();
    });

    // Serbest Tutar Inputu Kontrolü
    $(document).on("input", "#txtAdminCustomPayAmount", function () {
        var customVal = parseFloat($(this).val()) || 0;
        if (customVal > currentAdminTableTotal) {
            customVal = currentAdminTableTotal;
            $(this).val(customVal.toFixed(2));
        }
        currentAdminPayTargetAmount = customVal;
        updateAdminPayTargetDisplay();
    });

    // Sekmeler Arası Geçiş
    $('#tabAdminPayByItems').on('shown.bs.tab', function () {
        recalcAdminItemsSelectionTotal();
    });

    $('#tabAdminPayByAmount').on('shown.bs.tab', function () {
        var customVal = parseFloat($("#txtAdminCustomPayAmount").val()) || 0;
        if (customVal === 0) {
            $("#txtAdminCustomPayAmount").val(currentAdminTableTotal.toFixed(2));
            customVal = currentAdminTableTotal;
        }
        currentAdminPayTargetAmount = customVal;
        updateAdminPayTargetDisplay();
    });

    $(document).on("click", "#sectionTabs .nav-link", function () {
        $("#sectionTabs .nav-link").removeClass("active");
        $(this).addClass("active");
        currentSectionFilter = $(this).attr("data-section");
        this.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        renderTableCards();
    });

    $("#btnOpenManageSectionsModal").on("click", function () {
        renderSectionManageList();
    });

    function checkUrlModalTrigger() {
        var urlParams = new URLSearchParams(window.location.search);
        var modalParam = urlParams.get('modal');

        if (modalParam === 'qr') {
            // QR Menü kendi sayfasına taşındı; eski bağlantılar oraya gider
            window.location.replace("/Admin/QrMenu");
        } else if (modalParam === 'sections') {
            renderSectionManageList();
            bootstrap.Modal.getOrCreateInstance(document.getElementById('manageSectionsModal')).show();
        } else if (modalParam === 'addtable') {
            bootstrap.Modal.getOrCreateInstance(document.getElementById('addTableModal')).show();
        }
    }

    var urlModalChecked = false;

    function loadTables() {
        $.when($.get("/Admin/GetTables"), loadSections()).done(function (tablesRes) {
            var res = tablesRes[0];
            if (res.success) {
                allTablesData = res.data;
                renderTableCards();
                if (!urlModalChecked) {
                    urlModalChecked = true;
                    checkUrlModalTrigger();
                }
            } else {
                Swal.fire("Hata", "Masalar yüklenirken sorun oluştu: " + res.message, "error");
            }
        });
    }

    // Alan listesini sunucudan alır, sekmeleri / masa ekleme listesini / Alan Yönet listesini yeniler
    function loadSections() {
        return $.get("/FloorPlan/GetSections").then(function (res) {
            if (!res.success) {
                Swal.fire("Hata", res.message || "Alanlar yüklenemedi.", "error");
                return;
            }
            sectionList = res.data;
            customSections = sectionList.map(function (s) { return s.section; });
            if (currentSectionFilter !== "Hepsi" && !customSections.some(function (s) { return sameSection(s, currentSectionFilter); })) {
                currentSectionFilter = "Hepsi";
            }
            renderSectionTabs();
            renderSectionSelectOptions();
            renderSectionManageList();
            return migrateLegacySections();
        });
    }

    function migrateLegacySections() {
        var stored;
        try { stored = JSON.parse(localStorage.getItem(LEGACY_SECTIONS_KEY) || "null"); } catch (e) { stored = null; }
        try { localStorage.removeItem(LEGACY_SECTIONS_KEY); } catch (e) { }
        if (!Array.isArray(stored)) return;

        var missing = stored.filter(function (name) {
            name = (name || "").trim();
            return name && name.length <= 50
                && LEGACY_DEFAULTS.indexOf(name.toLocaleLowerCase("tr-TR")) === -1
                && !customSections.some(function (s) { return sameSection(s, name); });
        });
        if (!missing.length) return;

        var posts = missing.map(function (name) { return $.post("/FloorPlan/AddSection", { section: name.trim() }); });
        return $.when.apply($, posts).always(function () { return loadSections(); });
    }

    function addSection() {
        var $input = $("#txtNewSectionName");
        var name = ($input.val() || "").trim();
        if (!name) {
            Swal.fire("Uyarı", "Lütfen alan adı yazın.", "warning");
            return;
        }
        if (name.length > 50) {
            Swal.fire("Uyarı", "Alan adı en fazla 50 karakter olabilir.", "warning");
            return;
        }
        if (customSections.some(function (s) { return sameSection(s, name); })) {
            Swal.fire("Uyarı", "“" + name + "” alanı zaten var.", "warning");
            return;
        }

        var $btn = $("#btnAddSectionCustom").prop("disabled", true);
        $.post("/FloorPlan/AddSection", { section: name }, function (res) {
            if (res.success) {
                $input.val("");
                loadSections();
            } else {
                Swal.fire("Hata", res.message, "error");
            }
        }).fail(function () {
            Swal.fire("Hata", "Alan eklenemedi.", "error");
        }).always(function () {
            $btn.prop("disabled", false);
        });
    }

    function deleteSection(name) {
        var info = sectionList.find(function (s) { return sameSection(s.section, name); }) || {};
        if (info.tableCount > 0) {
            Swal.fire("Silinemez", "“" + name + "” alanında " + info.tableCount + " masa var. Önce masaları başka alana taşıyın ya da silin.", "warning");
            return;
        }

        var text = "Alan listeden kaldırılacak.";
        if (info.elementCount > 0) text = "Bu alanın krokisindeki " + info.elementCount + " çizim öğesi (zemin, duvar vb.) de silinecek.";
        if (info.isPublished) text += " Alan yayındaki krokiden de kalkar.";

        Swal.fire({
            title: "“" + name + "” silinsin mi?",
            text: text,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#d33",
            confirmButtonText: "Evet, Sil",
            cancelButtonText: "Vazgeç"
        }).then(function (result) {
            if (!result.isConfirmed) return;
            $.post("/FloorPlan/DeleteSection", { section: name }, function (res) {
                if (res.success) {
                    loadSections();
                } else {
                    Swal.fire("Hata", res.message, "error");
                }
            }).fail(function () {
                Swal.fire("Hata", "Alan silinemedi.", "error");
            });
        });
    }

    $("#btnAddSectionCustom").on("click", addSection);
    $("#txtNewSectionName").on("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); addSection(); }
    });
    $(document).on("click", ".btn-delete-section", function () {
        deleteSection($(this).attr("data-name"));
    });
    $("#addTableModal").on("show.bs.modal", renderSectionSelectOptions);

    function renderSectionTabs() {
        var $tabs = $("#sectionTabs");
        var activeSection = currentSectionFilter;

        var html = `
            <li class="nav-item">
                <button class="nav-link ${activeSection === 'Hepsi' ? 'active' : ''} fw-bold py-2 px-3 rounded-3" data-section="Hepsi">Tümü</button>
            </li>
        `;

        $.each(customSections, function (i, secName) {
            var isActive = sameSection(activeSection, secName) ? "active" : "";
            html += `
                <li class="nav-item">
                    <button class="nav-link ${isActive} fw-bold py-2 px-3 rounded-3" data-section="${escapeHtml(secName)}">${escapeHtml(secName)}</button>
                </li>
            `;
        });

        $tabs.html(html);
        var activeTab = $tabs.find(".nav-link.active")[0];
        if (activeTab) {
            activeTab.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });
        }
    }

    function renderSectionSelectOptions() {
        var $select = $("#selectSection");
        var html = "";
        var previous = $select.val();
        $.each(customSections, function (i, secName) {
            html += `<option value="${escapeHtml(secName)}">${escapeHtml(secName)}</option>`;
        });
        $select.html(html);
        // Açık sekme bir alansa yeni masa varsayılan olarak o alana eklensin
        var preferred = currentSectionFilter !== "Hepsi" ? currentSectionFilter : previous;
        var match = customSections.find(function (s) { return sameSection(s, preferred); });
        if (match) $select.val(match);
    }

    function renderSectionManageList() {
        var $list = $("#sectionListContainer");
        $list.empty();

        if (customSections.length === 0) {
            $list.html('<li class="list-group-item text-center text-muted py-3">Henüz tanımlı alan bulunmuyor.</li>');
            return;
        }

        $.each(sectionList, function (i, info) {
            var secName = info.section;
            var countTables = info.tableCount || 0;
            var badgeText = countTables > 0 ? `${countTables} Masa Var` : 'Masa Yok';
            var badgeClass = countTables > 0 ? 'bg-primary-subtle text-primary' : 'bg-light text-muted border';
            var deleteTitle = countTables > 0 ? "Masası olan alan silinemez" : "Alanı Sil";

            var itemHtml = `
                <li class="list-group-item d-flex justify-content-between align-items-center py-2 px-3">
                    <div>
                        <span class="fw-semibold text-dark">${escapeHtml(secName)}</span>
                        <span class="badge ${badgeClass} ms-2 extra-small">${badgeText}</span>
                    </div>
                    <button class="btn btn-sm btn-outline-danger border-0 rounded-circle py-1 px-2 btn-delete-section" data-name="${escapeHtml(secName)}" title="${deleteTitle}">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </li>
            `;
            $list.append(itemHtml);
        });
    }

    function renderTableCards() {
        var $container = $("#tableCardContainer");
        $container.empty();

        var filteredTables = allTablesData.filter(function (t) {
            if (currentSectionFilter === "Hepsi") return true;
            return sameSection(t.section || "Salon", currentSectionFilter);
        });

        if (filteredTables.length === 0) {
            $container.html(`<div class="col-12 text-center py-5"><p class="text-muted fw-semibold">Bu alanda (${escapeHtml(currentSectionFilter)}) henüz kayıtlı bir masa bulunmuyor.</p></div>`);
            return;
        }

        $.each(filteredTables, function (i, t) {
            var rawStatus = (t.status || "").trim().toLowerCase();
            var amountVal = parseFloat(t.currentAmount || 0);
            var isPaid = t.isPaid || false;

            var isOccupied = amountVal > 0 || (rawStatus !== "bos" && rawStatus !== "boş" && rawStatus !== "");
            var cardClass = isOccupied ? "table-occupied" : "table-empty";

            var badgeHtml = "";
            if (isOccupied) {
                badgeHtml = isPaid
                    ? '<span class="table-card-badge badge-payment-completed"><i class="fa-solid fa-circle-check me-1"></i>ÖDEME ALINDI / DOLU</span>'
                    : '<span class="table-card-badge badge-paid">AÇIK HESAP / DOLU</span>';
            } else {
                badgeHtml = '<span class="table-card-badge badge-empty">BOŞ MASA</span>';
            }

            var statusText = isOccupied
                ? (isPaid ? "Adisyon Ödendi / Müşteri Masada" : "Adisyon Açık / Ödeme Bekliyor")
                : "Boş Masa";

            var priceHtml = isOccupied
                ? `<div class="table-card-price fw-bold fs-5 mt-1">${amountVal.toFixed(2)} ₺</div>`
                : `<div class="table-card-price fw-bold fs-5 mt-1 opacity-50">0.00 ₺</div>`;

            var timeDetailHtml = "";
            if (isOccupied) {
                var idleMinutes = t.idleMinutes !== undefined ? t.idleMinutes : 0;
                var idleBadgeText = idleMinutes > 0 ? `${idleMinutes} dk'dır yeni sipariş yok` : "Yeni sipariş verildi";

                timeDetailHtml = `
                    <div class="idle-time-badge mt-3 text-center">
                        <span class="badge bg-white text-dark w-100 fw-bold py-2 shadow-sm" style="font-size:0.75rem;">
                            <i class="fa-solid fa-hourglass-half me-1 text-danger"></i>${idleBadgeText}
                        </span>
                    </div>
                `;
            }

            var cardHtml = `
                <div class="col-12 col-sm-6 col-md-4 col-lg-3">
                    <div class="table-card ${cardClass} p-3" data-id="${t.tableId}" data-number="${escapeHtml(t.tableNumber)}" data-occupied="${isOccupied}" data-ispaid="${isPaid}">
                        <button class="btn btn-sm btn-danger btn-delete-card-table rounded-circle" data-id="${t.tableId}" title="Masayı Sil">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                        <div class="table-card-header">
                            <span class="table-card-number">${escapeHtml(t.tableNumber)}</span>
                            ${badgeHtml}
                        </div>
                        <div class="table-card-body">
                            <span class="table-card-status-text">${statusText}</span>
                            ${priceHtml}
                            ${timeDetailHtml}
                        </div>
                    </div>
                </div>
            `;

            $container.append(cardHtml);
        });
    }

    $(document).on("click", ".table-card", function () {
        var tableId = $(this).data("id");
        var tableNumber = $(this).data("number");
        var isOccupied = $(this).data("occupied");
        var isPaid = $(this).data("ispaid");

        if (!isOccupied) {
            Swal.fire("Bilgi", `"${escapeHtml(tableNumber)}" numaralı masa boştur. Sipariş eklemek için POS ekranını kullanabilirsiniz.`, "info");
            return;
        }

        $("#checkoutTableId").val(tableId);
        $("#checkoutModalTitle").html(`<i class="fa-solid fa-receipt me-2" style="color: #4a154b;"></i>${escapeHtml(tableNumber)} - Adisyon & İade Detayı`);

        cancelReturnInput();
        openCheckoutModal(tableId, isPaid);
    });

    function openCheckoutModal(tableId, isPaid) {
        Swal.fire({
            title: 'Adisyon Yükleniyor...',
            allowOutsideClick: false,
            didOpen: () => { Swal.showLoading(); }
        });

        $.ajax({
            url: "/Admin/GetActiveOrderByTableId",
            type: "GET",
            data: { tableId: tableId },
            success: function (res) {
                Swal.close();
                if (res.success && res.data) {
                    rawAdminTableItems = res.data;
                    isPaid = res.remainingTotal <= 0;
                    $("#btnOpenAdminPaymentModal").toggleClass("d-none", isPaid);
                    $("#btnVacateAdminTable").toggleClass("d-none", !isPaid);
                    BillActions.setBill(tableId, res, function () {
                        openCheckoutModal(tableId, false);
                        loadTables();
                    });
                    renderCheckoutItems(res.data, isPaid, res.remainingTotal);
                    var modalEl = document.getElementById('tableCheckoutModal');
                    bootstrap.Modal.getOrCreateInstance(modalEl).show();
                } else {
                    Swal.fire("Hata", res.message || "Adisyon detayları çekilemedi.", "error");
                }
            },
            error: function () {
                Swal.close();
                Swal.fire("Hata", "Adisyon çekilirken sunucu hatası oluştu.", "error");
            }
        });
    }

    // remainingTotal: sunucudaki gerçek kalan borç (alınmış kısmi ödemeler düşülmüş)
    function renderCheckoutItems(items, isPaid, remainingTotal) {
        var $tbody = $("#checkoutItemsBody");
        $tbody.empty();
        currentAdminTableTotal = 0;

        if (!items || items.length === 0) {
            $tbody.html('<tr><td colspan="5" class="text-center py-4 text-muted">Adisyonda ürün bulunamadı.</td></tr>');
            $("#checkoutGrandTotal").text("0.00 ₺");
            return;
        }

        $.each(items, function (i, item) {
            var isReturned = item.isReturned || false;
            var lineTotal = item.unitPrice * item.quantity;

            if (!isReturned) {
                currentAdminTableTotal += lineTotal;
            }

            var paidQty = item.paidQuantity || 0;

            var returnBtnHtml = "";
            if (isReturned) {
                returnBtnHtml = `<span class="badge bg-secondary opacity-75" title="${escapeHtml(item.returnReason || 'Neden belirtilmedi')}"><i class="fa-solid fa-rotate-left me-1"></i>İade Edildi</span>`;
            } else if (isPaid || paidQty > 0) {
                returnBtnHtml = `<span class="badge bg-light text-muted border">Ödeme Alındı</span>`;
            } else {
                returnBtnHtml = `<button class="btn btn-sm btn-outline-danger fw-bold rounded-3 px-2 py-1 btn-return-product" data-detailid="${item.orderDetailId}" data-name="${escapeHtml(item.productName)}"><i class="fa-solid fa-rotate-left me-1"></i>İade Et</button>`;
            }

            var rowStyle = isReturned ? 'style="opacity:0.5; text-decoration: line-through; background-color:#f8fafc;"' : '';

            var row = `
                <tr ${rowStyle}>
                    <td class="fw-semibold text-dark">
                        ${escapeHtml(item.productName)}${BillActions.badge(item)}
                        ${isReturned ? `<br><small class="text-danger fw-normal" style="text-decoration:none !important;">(İade Nedeni: ${escapeHtml(item.returnReason)})</small>` : ''}
                        ${(!isReturned && paidQty > 0) ? `<br><small class="text-success fw-normal"><i class="fa-solid fa-check me-1"></i>${paidQty >= item.quantity ? 'Ödendi' : `${paidQty} adet ödendi`}</small>` : ''}
                    </td>
                    <td class="text-center fw-bold">${item.quantity}</td>
                    <td class="text-end">${parseFloat(item.unitPrice).toFixed(2)} ₺</td>
                    <td class="text-end fw-bold text-dark">${lineTotal.toFixed(2)} ₺</td>
                    <td class="text-center text-nowrap">${BillActions.button(item)}${item.isComplimentary ? "" : returnBtnHtml}</td>
                </tr>`;

            $tbody.append(row);
        });

        if (remainingTotal !== undefined) {
            currentAdminTableTotal = remainingTotal;
        }

        $("#checkoutGrandTotal").text(currentAdminTableTotal.toFixed(2) + " ₺");
    }

    // GELİŞMİŞ PARÇALI ÖDEME MODALINI AÇMA
    $(document).on("click", "#btnOpenAdminPaymentModal", function () {
        bootstrap.Modal.getInstance(document.getElementById('tableCheckoutModal')).hide();

        selectedAdminItemsForPay = {};
        var $itemsTbody = $("#adminSplitPayItemsTableBody").empty();

        // Sadece ödenmemiş adetler seçilebilir
        var activeItems = rawAdminTableItems.filter(x => !x.isReturned && x.unitPrice > 0 && (x.quantity - (x.paidQuantity || 0)) > 0);
        $.each(activeItems, function (i, item) {
            var unpaidQty = item.quantity - (item.paidQuantity || 0);
            var row = `
                <tr>
                    <td class="fw-bold text-dark">${escapeHtml(item.productName)}</td>
                    <td class="text-center fw-semibold">${unpaidQty}</td>
                    <td class="text-end">${parseFloat(item.unitPrice).toFixed(2)} ₺</td>
                    <td class="text-center">
                        <div class="d-flex align-items-center justify-content-center gap-1">
                            <button type="button" class="btn btn-sm btn-outline-secondary qty-btn" onclick="changeAdminItemPayQty(${item.orderDetailId}, -1, ${unpaidQty}, ${item.unitPrice})">-</button>
                            <span id="lblAdminPayQty-${item.orderDetailId}" class="fw-bold px-2">0</span>
                            <button type="button" class="btn btn-sm btn-outline-purple qty-btn" onclick="changeAdminItemPayQty(${item.orderDetailId}, 1, ${unpaidQty}, ${item.unitPrice})">+</button>
                        </div>
                    </td>
                </tr>
            `;
            $itemsTbody.append(row);
        });

        $("#lblAdminFreePayTableTotal").text(currentAdminTableTotal.toFixed(2) + " ₺");
        $("#txtAdminCustomPayAmount").val(currentAdminTableTotal.toFixed(2));

        bootstrap.Tab.getOrCreateInstance(document.getElementById('tabAdminPayByItems')).show();
        recalcAdminItemsSelectionTotal();

        bootstrap.Modal.getOrCreateInstance(document.getElementById('adminSplitPaymentModal')).show();
    });

    window.changeAdminItemPayQty = function (detailId, delta, maxQty, unitPrice) {
        if (!selectedAdminItemsForPay[detailId]) {
            selectedAdminItemsForPay[detailId] = { quantity: 0, unitPrice: unitPrice };
        }

        var currentQty = selectedAdminItemsForPay[detailId].quantity;
        var newQty = currentQty + delta;

        if (newQty < 0) newQty = 0;
        if (newQty > maxQty) newQty = maxQty;

        selectedAdminItemsForPay[detailId].quantity = newQty;
        $(`#lblAdminPayQty-${detailId}`).text(newQty);

        recalcAdminItemsSelectionTotal();
    };

    function recalcAdminItemsSelectionTotal() {
        var total = 0;
        $.each(selectedAdminItemsForPay, function (id, obj) {
            total += (obj.quantity * obj.unitPrice);
        });

        // İndirim yapılmışsa ürünlerin toplamı kalan hesabı aşabilir
        currentAdminPayTargetAmount = Math.min(total, currentAdminTableTotal);
        updateAdminPayTargetDisplay();
    }

    function updateAdminPayTargetDisplay() {
        $("#lblAdminTargetPayAmount").text(currentAdminPayTargetAmount.toFixed(2) + " ₺");
        $("#numAdminCashPay").val(currentAdminPayTargetAmount.toFixed(2));
        $("#numAdminCreditPay").val("");
        $("#numAdminMealPay").val("");

        calculateAdminRemainingPayment();
    }

    function calculateAdminRemainingPayment() {
        BillActions.showChange();
        var cash = parseFloat($("#numAdminCashPay").val()) || 0;
        var credit = parseFloat($("#numAdminCreditPay").val()) || 0;
        var meal = parseFloat($("#numAdminMealPay").val()) || 0;

        var paidSum = cash + credit + meal;
        var diff = currentAdminPayTargetAmount - paidSum;

        var $lbl = $("#lblAdminPayRemaining");
        $lbl.text(diff.toFixed(2) + " ₺");

        if (currentAdminPayTargetAmount > 0 && Math.abs(diff) < 0.01) {
            $lbl.removeClass("text-danger").addClass("text-success").text("Ödeme Dağılımı Doğrulandı (0.00 ₺)");
            $("#btnFinalizeAdminSplitPayment").prop("disabled", false);
        } else {
            $lbl.removeClass("text-success").addClass("text-danger");
            $("#btnFinalizeAdminSplitPayment").prop("disabled", true);
        }
    }

    // PARÇALI TAHSİLAT GÖNDERME
    $(document).on("click", "#btnFinalizeAdminSplitPayment", function () {
        var tableId = $("#checkoutTableId").val();
        var cash = parseFloat($("#numAdminCashPay").val()) || 0;
        var credit = parseFloat($("#numAdminCreditPay").val()) || 0;
        var meal = parseFloat($("#numAdminMealPay").val()) || 0;

        var paymentType = "Parçalı Ödeme";
        if (cash === currentAdminPayTargetAmount) paymentType = "Nakit";
        else if (credit === currentAdminPayTargetAmount) paymentType = "Kredi Kartı";
        else if (meal === currentAdminPayTargetAmount) paymentType = "Yemek Kartı";

        var isItemsMode = $("#paneAdminPayByItems").hasClass("active");

        if (isItemsMode) {
            var itemsList = [];
            $.each(selectedAdminItemsForPay, function (id, obj) {
                if (obj.quantity > 0) {
                    itemsList.push({ OrderDetailId: parseInt(id), Quantity: obj.quantity });
                }
            });

            if (itemsList.length === 0) {
                Swal.fire("Uyarı", "Lütfen ödenecek en az bir ürün seçiniz.", "warning");
                return;
            }

            $.ajax({
                url: "/Table/PayByItems",
                type: "POST",
                contentType: "application/json",
                data: JSON.stringify({
                    tableId: tableId,
                    paidItems: itemsList,
                    cashAmount: cash,
                    creditCardAmount: credit,
                    mealCardAmount: meal,
                    paymentType: paymentType
                }),
                success: function (res) {
                    handleAdminPaymentResult(res);
                }
            });
        } else {
            $.post("/Table/PayByAmount", {
                tableId: tableId,
                paidAmount: currentAdminPayTargetAmount,
                cashAmount: cash,
                creditCardAmount: credit,
                mealCardAmount: meal,
                paymentType: paymentType
            }, function (res) {
                handleAdminPaymentResult(res);
            });
        }
    });

    function handleAdminPaymentResult(res) {
        if (res.success) {
            bootstrap.Modal.getInstance(document.getElementById('adminSplitPaymentModal')).hide();
            Swal.fire({
                icon: 'success',
                title: 'Ödeme Alındı!',
                text: res.message,
                timer: 1500,
                showConfirmButton: false
            });
            loadTables();
        } else {
            Swal.fire("Hata", res.message, "error");
        }
    }

    $(document).on("click", "#btnVacateAdminTable", function () {
        var tableId = $("#checkoutTableId").val();

        Swal.fire({
            title: "Masa Boşaltılsın mı?",
            text: "Masa fiziken temizlenecek ve yeni müşteriler için BOŞ durumuna getirilecektir.",
            icon: "question",
            showCancelButton: true,
            confirmButtonColor: "#10b981",
            cancelButtonColor: "#6c757d",
            confirmButtonText: "Evet, Masayı Boşalt",
            cancelButtonText: "İptal"
        }).then((result) => {
            if (result.isConfirmed) {
                $.post("/Table/VacateTable", { tableId: tableId }, function (res) {
                    if (res.success) {
                        bootstrap.Modal.getInstance(document.getElementById('tableCheckoutModal')).hide();
                        Swal.fire({
                            icon: 'success',
                            title: 'Masa Boşaltıldı!',
                            text: 'Masa başarıyla boşaltıldı.',
                            timer: 1500,
                            showConfirmButton: false
                        });
                        loadTables();
                    } else {
                        Swal.fire("Hata", res.message, "error");
                    }
                });
            }
        });
    });

    $(document).on("click", ".btn-return-product", function (e) {
        e.stopPropagation();
        var detailId = $(this).data("detailid");
        var productName = $(this).data("name");

        $("#selectedReturnDetailId").val(detailId);
        $("#lblReturnProductName").text(productName);
        $("#txtReturnReasonInput").val("");
        $("#returnReasonContainer").removeClass("d-none");

        setTimeout(function () {
            $("#txtReturnReasonInput").focus();
        }, 100);
    });

    window.cancelReturnInput = function () {
        $("#returnReasonContainer").addClass("d-none");
        $("#selectedReturnDetailId").val("");
        $("#txtReturnReasonInput").val("");
    };

    $(document).on("click", "#btnConfirmReturnAction", function () {
        var detailId = $("#selectedReturnDetailId").val();
        var reason = $("#txtReturnReasonInput").val() ? $("#txtReturnReasonInput").val().trim() : "";

        if (!reason) {
            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'warning',
                title: 'Lütfen iade sebebini yazınız!',
                showConfirmButton: false,
                timer: 1500
            });
            $("#txtReturnReasonInput").focus();
            return;
        }

        $.post("/Order/ReturnOrderItem", {
            orderDetailId: detailId,
            reason: reason
        }, function (res) {
            if (res.success) {
                cancelReturnInput();
                openCheckoutModal($("#checkoutTableId").val(), false);
                loadTables();
            } else {
                Swal.fire("Hata", res.message, "error");
            }
        });
    });

    $("#btnSaveTable").on("click", function () {
        var tableNum = $("#txtTableNumber").val() ? $("#txtTableNumber").val().trim() : "";
        var section = $("#selectSection").val();

        if (!tableNum) {
            Swal.fire("Uyarı", "Lütfen masa adı/numarası giriniz.", "warning");
            return;
        }

        $.post("/Admin/AddTable", {
            tableNumber: tableNum,
            section: section
        }, function (res) {
            if (res.success) {
                $("#addTableModal").modal("hide");
                $("#txtTableNumber").val("");
                loadTables();
            } else {
                Swal.fire("Hata", res.message, "error");
            }
        });
    });

    $(document).on("click", ".btn-delete-card-table", function (e) {
        e.stopPropagation();
        var id = $(this).data("id");

        Swal.fire({
            title: "Masa Silinsin mi?",
            text: "Bu masayı silmek istediğinize emin misiniz?",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#d33",
            cancelButtonColor: "#3085d6",
            confirmButtonText: "Evet, Sil!",
            cancelButtonText: "İptal"
        }).then(function (result) {
            if (result.isConfirmed) {
                $.post("/Admin/DeleteTable", { id: id }, function (res) {
                    if (res.success) {
                        loadTables();
                    } else {
                        Swal.fire("Hata", res.message, "error");
                    }
                });
            }
        });
    });
});