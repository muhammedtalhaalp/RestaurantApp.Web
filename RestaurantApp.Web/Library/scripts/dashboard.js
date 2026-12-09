// Ürün açıklaması düz metin ya da tarif JSON'u olabilir ({hasRecipe, productDesc, ...}; bkz. KitchenController.SaveRecipe).
// Listede yalnızca okunabilir açıklama gösterilir; HTML olarak basıldığı için kaçışlanır.
function productDescriptionText(description) {
    let text = description || '';
    if (text.trim().startsWith('{')) {
        try {
            let parsed = JSON.parse(text);
            if (parsed && typeof parsed === 'object') text = parsed.productDesc || '';
        } catch (e) { /* düz metin */ }
    }
    return $('<div>').text(text).html();
}


const STATE_SAVE_KEY = 'lezzetpos_menu_filters';
let rawProductsList = [];
let rawCategoriesList = [];
let productsLoaded = false;

$(document).ready(function () {
    restoreFilterState();

    loadCategories();
    loadProducts();

    $('#fileImage').on('change', function () {
        handleImagePreview(this, '#imgPreview', '#imgPreviewWrapper');
    });

    $('#editFileImage').on('change', function () {
        handleImagePreview(this, '#editImgPreview', '#editImgPreviewWrapper');
    });

    $('#menuChips').on('click', '.menu-chip', function () {
        $('#filterCategory').val($(this).data('cat')).trigger('change');
    });

    $('#filterSearch, #filterCategory, #filterStatus').on('input change', function () {
        saveFilterState();
        renderProductsTable();
    });

    $('#btnClearFilters').on('click', function () {
        clearFilterState();
    });
});

function saveFilterState() {
    let state = {
        search: $('#filterSearch').val() || '',
        category: $('#filterCategory').val() || '',
        status: $('#filterStatus').val() || ''
    };
    localStorage.setItem(STATE_SAVE_KEY, JSON.stringify(state));
}

function restoreFilterState() {
    let savedState = localStorage.getItem(STATE_SAVE_KEY);
    if (savedState) {
        try {
            let state = JSON.parse(savedState);
            $('#filterSearch').val(state.search || '');
            $('#filterCategory').val(state.category || '');
            $('#filterStatus').val(state.status || '');
        } catch (e) {
            console.log('State restore hatası:', e);
        }
    }
}

function clearFilterState() {
    localStorage.removeItem(STATE_SAVE_KEY);
    $('#filterSearch').val('');
    $('#filterCategory').val('');
    $('#filterStatus').val('');
    renderProductsTable();
}

function handleImagePreview(input, imgSelector, wrapperSelector) {
    if (input && input.files && input.files[0]) {
        var reader = new FileReader();
        reader.onload = function (e) {
            $(imgSelector).attr('src', e.target.result);
            $(wrapperSelector).removeClass('d-none');
        };
        reader.readAsDataURL(input.files[0]);
    }
}

function openAddCategoryModal() {
    $('#txtCategoryNameModal').val('');
    var modalEl = document.getElementById('addCategoryModal');
    var modalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
    modalInstance.show();
}

function openAddProductModal() {
    $('#productForm')[0].reset();
    $('#imgPreviewWrapper').addClass('d-none');
    var modalEl = document.getElementById('addProductModal');
    var modalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
    modalInstance.show();
}

function openCategoryManagementModal() {
    openCategoryModal();
}

function loadCategories() {
    $.get('/Category/GetCategories', function (res) {
        if (res && res.success) {
            rawCategoriesList = res.data || [];

            let ddlAdd = $('#ddlCategories');
            let ddlEdit = $('#editDdlCategories');

            ddlAdd.empty().append('<option value="">-- Kategori Seçin --</option>');
            ddlEdit.empty().append('<option value="">-- Kategori Seçin --</option>');

            $.each(rawCategoriesList, function (i, cat) {
                let isPassive = !cat.IsActive;
                let statusTag = isPassive ? ' (Pasif)' : '';

                let opt = `<option value="${cat.CategoryId}">${escapeHtml(cat.CategoryName)}${statusTag}</option>`;

                ddlAdd.append(opt);
                ddlEdit.append(opt);
            });

            // Ürünler kategorilerden önce gelmişse sıralama ve başlıklar şimdi doğru kurulur
            if (productsLoaded) renderProductsTable();
        }
    });
}

function openCategoryModal() {
    $.get('/Category/GetCategories', function (res) {
        if (res && res.success) {
            renderCategoryList(res.data || []);
            var modalEl = document.getElementById('categoryManagementModal');
            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }
    });
}

// Kategoriler penceresindeki liste: sürükleyerek sıralama, kalemle yeniden adlandırma, pasife alma, silme
function renderCategoryList(list) {
    let $list = $('#categoryList').empty();
    if (!list.length) {
        $list.html('<div class="text-center text-muted py-4 small">Henüz kategori yok. “Kategori Ekle” ile ekleyin.</div>');
        return;
    }

    $.each(list, function (i, cat) {
        // Ürünü olan kategori silinemez (sunucu da reddeder); düğme soluk görünür, tıklanınca nedenini söyler
        let count = cat.productCount || 0;
        let deleteTitle = count > 0 ? `İçinde ${count} ürün var; önce ürünleri taşıyın ya da silin` : 'Kategoriyi sil';
        let safeName = escapeHtml(cat.CategoryName);
        let status = cat.IsActive
            ? '<span class="cat-status is-active">Aktif</span>'
            : '<span class="cat-status"><i class="fa-solid fa-snowflake me-1"></i>Pasif</span>';

        $list.append(`
            <div class="cat-row ${cat.IsActive ? '' : 'is-passive'}" data-id="${cat.CategoryId}">
                <span class="cat-grip" title="Sürükleyerek taşıyın"><i class="fa-solid fa-grip-vertical"></i></span>
                <span class="cat-no">${i + 1}</span>
                <div class="cat-main">
                    <div class="cat-name-view">
                        <b class="cat-name">${safeName}</b>
                        <button type="button" class="btn btn-link btn-sm p-0 cat-rename" title="Adını değiştir"><i class="fa-solid fa-pen"></i></button>
                    </div>
                    <div class="cat-name-edit d-none">
                        <input type="text" class="form-control form-control-sm cat-name-input" maxlength="100" value="${safeName}" />
                        <button type="button" class="btn btn-purple btn-sm cat-rename-save" title="Kaydet"><i class="fa-solid fa-check"></i></button>
                        <button type="button" class="btn btn-light btn-sm cat-rename-cancel" title="Vazgeç"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <div class="cat-meta">${count} ürün · ${status}
                        <label class="cat-piece" title="İçecek ve paketli ürünler gibi tane olarak satılanlar: en çok satanlara ve porsiyon sayılarına girmez">
                            <input type="checkbox" class="form-check-input cat-piece-input" ${cat.SoldByPiece ? 'checked' : ''} /> Adetle satılır (içecek)
                        </label>
                    </div>
                </div>
                <div class="cat-actions">
                    <button class="btn btn-sm ${cat.IsActive ? 'btn-outline-warning' : 'btn-outline-success'} rounded-2 fw-semibold" onclick="toggleCategoryStatus(${cat.CategoryId})">
                        <i class="fa-solid ${cat.IsActive ? 'fa-snowflake' : 'fa-check'} me-1"></i>${cat.IsActive ? 'Pasife Al' : 'Aktif Et'}
                    </button>
                    <button class="btn btn-sm btn-outline-danger rounded-2 btn-delete-category ${count > 0 ? 'opacity-50' : ''}"
                            data-id="${cat.CategoryId}" data-name="${safeName}" data-count="${count}" title="${deleteTitle}">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </div>
            </div>`);
    });
}

// Görünen sırayı numaralar ve sunucuya kaydeder
function saveCategoryOrder() {
    let $rows = $('#categoryList .cat-row');
    $rows.each(function (i) { $(this).find('.cat-no').text(i + 1); });
    let ids = $rows.map(function () { return $(this).data('id'); }).get();

    $.ajax({ url: '/Category/Reorder', type: 'POST', traditional: true, data: { categoryIds: ids } })
        .done(function (res) {
            if (res && res.success) {
                Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: res.message, showConfirmButton: false, timer: 1200 });
                loadCategories();
                loadProducts();
            } else {
                Swal.fire('Kaydedilemedi', res ? res.message : 'İşlem başarısız.', 'error');
                openCategoryModal();
            }
        })
        .fail(function () { Swal.fire('Hata', 'Sıra kaydedilemedi.', 'error'); openCategoryModal(); });
}

function flashCategoryRow($row) {
    $row.addClass('is-moved');
    setTimeout(function () { $row.removeClass('is-moved'); }, 700);
}

// Sürükleyerek sıralama (fare ve dokunmatik ekran). Fareyle satırın boş bir yerinden, dokunmatikte
// ⋮⋮ tutamağından tutulur (satırın kalanı listeyi kaydırmaya devam eder). Bırakınca sıra kaydedilir.
let catDrag = null;

$(document).on('pointerdown', '#categoryList .cat-row', function (e) {
    if (e.button !== 0) return;
    if ($(e.target).closest('button, input, label, a, .cat-name-edit').length) return;
    let onGrip = $(e.target).closest('.cat-grip').length > 0;
    if (e.pointerType !== 'mouse' && !onGrip) return;

    e.preventDefault();
    let row = this;
    catDrag = {
        row: row,
        list: row.parentNode,
        pointerId: e.pointerId,
        startY: e.clientY,
        topAtStart: row.getBoundingClientRect().top,
        offset: 0,
        started: false,
        orderBefore: categoryOrder()
    };
    try { row.setPointerCapture(e.pointerId); } catch (err) { }
});

$(document).on('pointermove', '#categoryList .cat-row', function (e) {
    if (!catDrag || catDrag.row !== this || e.pointerId !== catDrag.pointerId) return;
    let y = e.clientY;
    if (!catDrag.started) {
        if (Math.abs(y - catDrag.startY) < 4) return;   // küçük titreme tıklama sayılır
        catDrag.started = true;
        $(this).addClass('is-dragging');
        $('body').addClass('cat-dragging');
    }

    // İmleç komşu satırın ortasını geçince yer değiştir
    let mid = function (el) { let r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    let prev = this.previousElementSibling, next = this.nextElementSibling;
    if (prev && y < mid(prev)) catDrag.list.insertBefore(this, prev);
    else if (next && y > mid(next)) catDrag.list.insertBefore(this, next.nextElementSibling);

    // Satır imleci izlesin: doğal yerine göre kaydır
    let naturalTop = this.getBoundingClientRect().top - catDrag.offset;
    catDrag.offset = catDrag.topAtStart + (y - catDrag.startY) - naturalTop;
    this.style.transform = 'translateY(' + catDrag.offset + 'px)';
});

$(document).on('pointerup pointercancel', '#categoryList .cat-row', function (e) {
    if (!catDrag || catDrag.row !== this) return;
    let drag = catDrag;
    catDrag = null;
    $('body').removeClass('cat-dragging');
    let $row = $(this).removeClass('is-dragging');
    this.style.transform = '';
    if (drag.started && drag.orderBefore !== categoryOrder()) {
        flashCategoryRow($row);
        saveCategoryOrder();
    }
});

function categoryOrder() {
    return $('#categoryList .cat-row').map(function () { return $(this).data('id'); }).get().join(',');
}

// Yeniden adlandırma
$(document).on('click', '#categoryList .cat-rename', function () {
    let $row = $(this).closest('.cat-row');
    $('#categoryList .cat-row').not($row).each(function () { cancelCategoryRename($(this)); });
    $row.find('.cat-name-view').addClass('d-none');
    $row.find('.cat-name-edit').removeClass('d-none');
    let $input = $row.find('.cat-name-input');
    $input.val($row.find('.cat-name').text()).trigger('focus').trigger('select');
});
$(document).on('click', '#categoryList .cat-rename-cancel', function () { cancelCategoryRename($(this).closest('.cat-row')); });
$(document).on('click', '#categoryList .cat-rename-save', function () { saveCategoryRename($(this).closest('.cat-row')); });
// Liste pencerenin içinde olduğu için olay pencereye ulaşmadan durdurulur: Esc yalnız düzenlemeyi iptal eder, pencereyi kapatmaz
$(function () {
    $('#categoryList').on('keydown', '.cat-name-input', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); saveCategoryRename($(this).closest('.cat-row')); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelCategoryRename($(this).closest('.cat-row')); }
    });
});

function cancelCategoryRename($row) {
    $row.find('.cat-name-edit').addClass('d-none');
    $row.find('.cat-name-view').removeClass('d-none');
}

function saveCategoryRename($row) {
    let name = ($row.find('.cat-name-input').val() || '').trim();
    let old = $row.find('.cat-name').text();
    if (!name) { Swal.fire('Uyarı', 'Kategori adı boş olamaz.', 'warning'); return; }
    if (name === old) { cancelCategoryRename($row); return; }

    let $btn = $row.find('.cat-rename-save').prop('disabled', true);
    $.post('/Category/Rename', { categoryId: $row.data('id'), categoryName: name }, function (res) {
        $btn.prop('disabled', false);
        if (res && res.success) {
            $row.find('.cat-name').text(res.categoryName);
            $row.find('.btn-delete-category').attr('data-name', res.categoryName);
            cancelCategoryRename($row);
            Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: res.message, showConfirmButton: false, timer: 1500 });
            loadCategories();
            loadProducts();
        } else {
            Swal.fire('Kaydedilemedi', res ? res.message : 'İşlem başarısız.', 'warning');
        }
    }).fail(function () {
        $btn.prop('disabled', false);
        Swal.fire('Hata', 'Kategori adı değiştirilemedi.', 'error');
    });
}

// İçecek gibi tane olarak satılan kategori: "en çok satan" listelerine ve porsiyon sayılarına girmez
$(document).on('change', '#categoryList .cat-piece-input', function () {
    let $input = $(this).prop('disabled', true);
    let checked = $input.is(':checked');
    $.post('/Category/SetSoldByPiece', { categoryId: $input.closest('.cat-row').data('id'), soldByPiece: checked }, function (res) {
        $input.prop('disabled', false);
        if (res && res.success) {
            Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: res.message, showConfirmButton: false, timer: 1800 });
        } else {
            $input.prop('checked', !checked);
            Swal.fire('Hata', res ? res.message : 'İşlem başarısız.', 'error');
        }
    }).fail(function () {
        $input.prop('disabled', false).prop('checked', !checked);
        Swal.fire('Hata', 'Kategori güncellenemedi.', 'error');
    });
});

function toggleCategoryStatus(categoryId) {
    $.post('/Category/ToggleCategoryStatus', { categoryId: categoryId }, function (res) {
        if (res && res.success) {
            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'success',
                title: res.message,
                showConfirmButton: false,
                timer: 1500
            });

            openCategoryModal();
            loadCategories();
            loadProducts();
        } else {
            Swal.fire('Hata', res ? res.message : 'İşlem başarısız.', 'error');
        }
    });
}

function escapeHtml(value) {
    return String(value == null ? "" : value)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Kategori silme: yalnızca boş kategori silinir (CategoryController.Delete)
$(document).on("click", ".btn-delete-category", function () {
    let id = $(this).data("id");
    let name = escapeHtml($(this).attr("data-name"));   // attr() kaçışı çözer; pencereye HTML olarak yazılacağı için yeniden kaçışlanır
    let count = parseInt($(this).data("count"), 10) || 0;

    if (count > 0) {
        Swal.fire({
            icon: 'info',
            title: 'Kategori silinemez',
            html: `<b>${escapeHtml(name)}</b> kategorisinde ${count} ürün var.<br>Önce ürünleri başka kategoriye taşıyın ya da silin. Menüden kaldırmak için kategoriyi <b>pasife alabilirsiniz</b>.`
        });
        return;
    }

    Swal.fire({
        icon: 'warning',
        title: 'Kategori silinsin mi?',
        html: `<b>${escapeHtml(name)}</b> kategorisi kalıcı olarak silinecek.`,
        showCancelButton: true,
        confirmButtonColor: '#d33',
        confirmButtonText: 'Evet, sil',
        cancelButtonText: 'Vazgeç'
    }).then(function (result) {
        if (!result.isConfirmed) return;
        $.post('/Category/Delete', { id: id }, function (res) {
            if (res && res.success) {
                Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: res.message, showConfirmButton: false, timer: 1800 });
                openCategoryModal();
                loadCategories();
            } else {
                Swal.fire('Silinemedi', res ? res.message : 'İşlem başarısız.', 'error');
            }
        }).fail(function () {
            Swal.fire('Hata', 'Kategori silinemedi.', 'error');
        });
    });
});

function addCategoryFromModal() {
    let catName = ($('#txtCategoryNameModal').val() || '').trim();
    if (!catName) {
        Swal.fire('Uyarı', 'Lütfen kategori adı giriniz.', 'warning');
        return;
    }

    $.post('/Category/Create', { categoryName: catName }, function (res) {
        if (res && res.success) {
            Swal.fire('Başarılı', res.message, 'success');
            $('#txtCategoryNameModal').val('');

            var modalEl = document.getElementById('addCategoryModal');
            var modalInstance = bootstrap.Modal.getInstance(modalEl);
            if (modalInstance) modalInstance.hide();

            loadCategories();
        } else {
            Swal.fire('Hata', res ? res.message : 'Kategori eklenemedi.', 'error');
        }
    });
}

function loadProducts() {
    $.get('/Admin/GetProducts', function (res) {
        if (res && res.success) {
            rawProductsList = res.data || [];
            productsLoaded = true;
            renderProductsTable();
        }
    });
}

// Kategori düğmeleri (ürün sayılarıyla). Seçili kategori artık yoksa "Tümü"ne dönülür.
function renderMenuChips() {
    let selected = String($('#filterCategory').val() || '');
    let cats = rawCategoriesList.filter(c => rawProductsList.some(p => p.CategoryId === c.CategoryId));
    if (selected && rawCategoriesList.length && !cats.some(c => String(c.CategoryId) === selected)) {
        selected = '';
        $('#filterCategory').val('');
        saveFilterState();
    }
    let chip = (id, name, count, passive) =>
        `<button type="button" class="menu-chip ${String(id) === selected ? 'is-active' : ''}" data-cat="${id}" aria-pressed="${String(id) === selected}">${passive ? '<i class="fa-solid fa-snowflake me-1"></i>' : ''}${escapeHtml(name)}<span>${count}</span></button>`;
    $('#menuChips').html(chip('', 'Tümü', rawProductsList.length, false) + cats.map(c =>
        chip(c.CategoryId, c.CategoryName, rawProductsList.filter(p => p.CategoryId === c.CategoryId).length, !c.IsActive)).join(''));
}

function renderProductsTable() {
    renderMenuChips();
    let tbody = $('#tblProductList');
    tbody.empty();

    let searchText = ($('#filterSearch').val() || '').toLowerCase().trim();
    let selectedCat = $('#filterCategory').val();
    let selectedStatus = $('#filterStatus').val();
    $('#btnClearFilters').toggleClass('d-none', !searchText && !selectedCat && !selectedStatus);

    let filteredList = rawProductsList.filter(function (p) {
        let matchesSearch = true;
        if (searchText) {
            let pName = (p.ProductName || '').toLowerCase();
            let pDesc = productDescriptionText(p.Description).toLowerCase();
            matchesSearch = pName.includes(searchText) || pDesc.includes(searchText);
        }

        let matchesCategory = true;
        if (selectedCat) {
            matchesCategory = p.CategoryId == selectedCat;
        }

        let matchesStatus = true;
        if (selectedStatus === 'available') {
            matchesStatus = p.IsAvailable === true;
        } else if (selectedStatus === 'out') {
            matchesStatus = p.IsAvailable === false;
        }

        return matchesSearch && matchesCategory && matchesStatus;
    });

    if (filteredList.length === 0) {
        tbody.append('<tr><td colspan="4" class="text-center py-5 text-muted"><i class="fa-solid fa-magnifying-glass me-2"></i>' +
            (rawProductsList.length ? 'Aramanıza uygun ürün bulunamadı.' : 'Menüde henüz ürün yok. “Ürün Ekle” ile başlayın.') + '</td></tr>');
        return;
    }

    // SIRALAMA ALGORİTMASI:
    // 1. Kategorisi pasif veya stokta tükenmiş olanlar tablonun EN ALTINA atılır.
    // 2. Aktif olanlar kategori sırasına göre (Kategoriler penceresinde belirlenen) gruplanır, kendi içinde isme göre dizilir.
    filteredList.sort(function (a, b) {
        let parentCatA = rawCategoriesList.find(c => c.CategoryId === a.CategoryId);
        let parentCatB = rawCategoriesList.find(c => c.CategoryId === b.CategoryId);

        let isAInactive = (parentCatA && !parentCatA.IsActive) || a.IsAvailable === false;
        let isBInactive = (parentCatB && !parentCatB.IsActive) || b.IsAvailable === false;

        // Pasif/Tükenmiş ürünleri en alta taşı
        if (isAInactive !== isBInactive) {
            return isAInactive ? 1 : -1;
        }

        // Kategori sırasına göre grupla (GetCategories listeyi sıralı döner)
        let orderA = parentCatA ? rawCategoriesList.indexOf(parentCatA) : rawCategoriesList.length;
        let orderB = parentCatB ? rawCategoriesList.indexOf(parentCatB) : rawCategoriesList.length;

        if (orderA !== orderB) {
            return orderA - orderB;
        }

        // Kategori içi ürün adlarına göre sırala
        return (a.ProductName || '').toLowerCase().localeCompare((b.ProductName || '').toLowerCase(), 'tr');
    });

    // Her kategorinin başına bir başlık satırı; satışta olmayanlar (pasif kategori ya da tükenen) en altta ayrı grupta
    let groupOf = function (p) {
        let cat = rawCategoriesList.find(c => c.CategoryId === p.CategoryId);
        return (cat && !cat.IsActive) || p.IsAvailable === false ? 'Satışta olmayanlar' : (p.CategoryName || 'Kategorisiz');
    };
    let counts = {};
    filteredList.forEach(function (p) { let g = groupOf(p); counts[g] = (counts[g] || 0) + 1; });

    let html = '', lastGroup = null;
    filteredList.forEach(function (p) {
        let cat = rawCategoriesList.find(c => c.CategoryId === p.CategoryId);
        let catPassive = !!cat && !cat.IsActive;
        let out = p.IsAvailable === false;
        let group = groupOf(p);
        if (group !== lastGroup) {
            html += `<tr class="menu-group"><td colspan="4">${escapeHtml(group)} <span>${counts[group]} ürün</span></td></tr>`;
            lastGroup = group;
        }

        let name = escapeHtml(p.ProductName || '');
        let desc = productDescriptionText(p.Description);
        // Kategori, başlıkta yazmadığı grupta ürünün yanında gösterilir
        let catTag = catPassive || out
            ? `<span class="menu-tag">${catPassive ? '<i class="fa-solid fa-snowflake me-1"></i>' : ''}${escapeHtml(p.CategoryName || 'Kategorisiz')}${catPassive ? ' (Pasif)' : ''}</span>` : '';
        let price = (Number(p.Price) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        html += `
            <tr class="${catPassive || out ? 'is-off' : ''}">
                <td>
                    <div class="menu-product">
                        <img src="${escapeHtml(p.ImageUrl || '/Content/images/default-food.png')}" alt="" loading="lazy">
                        <div class="menu-product-text">
                            <div><b>${name}</b>${catTag}</div>
                            ${desc ? `<small>${desc}</small>` : ''}
                        </div>
                    </div>
                </td>
                <td class="lz-n menu-price">${price} ₺</td>
                <td class="menu-c-stock">
                    <label class="form-check form-switch menu-stock ${out ? 'is-out' : ''}">
                        <input type="checkbox" class="form-check-input" role="switch" ${out ? '' : 'checked'} onchange="this.disabled = true; toggleStatus(${p.ProductId})">
                        <span>${out ? 'Tükendi' : 'Stokta var'}</span>
                    </label>
                </td>
                <td class="menu-c-act">
                    <button type="button" class="btn-action-icon" title="Düzenle" aria-label="${name} düzenle" onclick="openEditModal(${p.ProductId})"><i class="fa-solid fa-pen"></i></button>
                    <button type="button" class="btn-action-icon is-delete" title="Sil" aria-label="${name} sil" onclick="deleteProduct(${p.ProductId})"><i class="fa-solid fa-trash-can"></i></button>
                </td>
            </tr>`;
    });
    tbody.html(html);
}

function addProduct() {
    let name = ($('#txtProductName').val() || '').trim();
    let catId = $('#ddlCategories').val();
    let price = $('#txtPrice').val();
    let desc = ($('#txtDescription').val() || '').trim();
    let fileInput = $('#fileImage')[0];

    if (!name || !catId || !price) {
        Swal.fire('Uyarı', 'Lütfen Ürün Adı, Kategori ve Fiyat alanlarını doldurun.', 'warning');
        return;
    }

    let $btn = $('#btnAddProductBtn');
    $btn.prop('disabled', true).html('<i class="fa-solid fa-spinner fa-spin me-1"></i>Kaydediliyor...');

    if (fileInput && fileInput.files && fileInput.files[0]) {
        let formData = new FormData();
        formData.append("imageFile", fileInput.files[0]);

        $.ajax({
            url: '/Admin/UploadProductImage',
            type: 'POST',
            data: formData,
            contentType: false,
            processData: false,
            success: function (uploadRes) {
                if (uploadRes && uploadRes.success) {
                    saveProductToDb(name, catId, price, desc, uploadRes.imageUrl, $btn);
                } else {
                    $btn.prop('disabled', false).html('<i class="fa-solid fa-check me-1"></i>Ürünü Kaydet');
                    Swal.fire('Hata', uploadRes ? uploadRes.message : 'Resim yüklenemedi.', 'error');
                }
            },
            error: function () {
                $btn.prop('disabled', false).html('<i class="fa-solid fa-check me-1"></i>Ürünü Kaydet');
                Swal.fire('Hata', 'Resim yükleme hatası oluştu.', 'error');
            }
        });
    } else {
        saveProductToDb(name, catId, price, desc, '/Content/images/default-food.png', $btn);
    }
}

function saveProductToDb(name, catId, price, desc, imageUrl, $btn) {
    let pData = {
        ProductName: name,
        CategoryId: parseInt(catId),
        Price: parseFloat(price),
        Description: desc,
        ImageUrl: imageUrl,
        IsAvailable: true
    };

    $.post('/Admin/AddProduct', { product: pData }, function (res) {
        $btn.prop('disabled', false).html('<i class="fa-solid fa-check me-1"></i>Ürünü Kaydet');
        if (res && res.success) {
            Swal.fire('Başarılı', res.message, 'success');

            var modalEl = document.getElementById('addProductModal');
            var modalInstance = bootstrap.Modal.getInstance(modalEl);
            if (modalInstance) modalInstance.hide();

            loadProducts();
        } else {
            Swal.fire('Hata', res ? res.message : 'Ekleme başarısız.', 'error');
        }
    });
}

function openEditModal(productId) {
    $.get('/Admin/GetProductById', { productId: productId }, function (res) {
        if (res && res.success && res.data) {
            let p = res.data;
            $('#editProductId').val(p.ProductId);
            $('#editProductName').val(p.ProductName);
            $('#editDdlCategories').val(p.CategoryId);
            $('#editPrice').val(p.Price);
            $('#editDescription').val(p.Description);
            $('#editRecipeHint').toggleClass('d-none', !p.HasRecipe);
            $('#editExistingImageUrl').val(p.ImageUrl);

            $('#editImgPreview').attr('src', p.ImageUrl || '/Content/images/default-food.png');
            $('#editImgPreviewWrapper').removeClass('d-none');
            $('#editFileImage').val('');

            var modal = new bootstrap.Modal(document.getElementById('editProductModal'));
            modal.show();
        } else {
            Swal.fire('Hata', res ? res.message : 'Ürün verisi alınamadı.', 'error');
        }
    });
}

function updateProduct() {
    let id = $('#editProductId').val();
    let name = ($('#editProductName').val() || '').trim();
    let catId = $('#editDdlCategories').val();
    let price = $('#editPrice').val();
    let desc = ($('#editDescription').val() || '').trim();
    let existingImg = $('#editExistingImageUrl').val();
    let fileInput = $('#editFileImage')[0];

    if (!name || !catId || !price) {
        Swal.fire('Uyarı', 'Lütfen gerekli alanları doldurun.', 'warning');
        return;
    }

    let $btn = $('#btnUpdateProductBtn');
    $btn.prop('disabled', true).html('<i class="fa-solid fa-spinner fa-spin me-1"></i>Güncelleniyor...');

    if (fileInput && fileInput.files && fileInput.files[0]) {
        let formData = new FormData();
        formData.append("imageFile", fileInput.files[0]);

        $.ajax({
            url: '/Admin/UploadProductImage',
            type: 'POST',
            data: formData,
            contentType: false,
            processData: false,
            success: function (uploadRes) {
                if (uploadRes && uploadRes.success) {
                    saveProductUpdateToDb(id, name, catId, price, desc, uploadRes.imageUrl, $btn);
                } else {
                    $btn.prop('disabled', false).html('<i class="fa-solid fa-check me-1"></i>Değişiklikleri Kaydet');
                    Swal.fire('Hata', uploadRes ? uploadRes.message : 'Resim yüklenemedi.', 'error');
                }
            }
        });
    } else {
        saveProductUpdateToDb(id, name, catId, price, desc, existingImg, $btn);
    }
}

function saveProductUpdateToDb(id, name, catId, price, desc, imageUrl, $btn) {
    let pData = {
        ProductId: parseInt(id),
        ProductName: name,
        CategoryId: parseInt(catId),
        Price: parseFloat(price),
        Description: desc,
        ImageUrl: imageUrl,
        IsAvailable: true
    };

    $.post('/Admin/UpdateProduct', { updatedProduct: pData }, function (res) {
        $btn.prop('disabled', false).html('<i class="fa-solid fa-check me-1"></i>Değişiklikleri Kaydet');
        if (res && res.success) {
            var modalEl = document.getElementById('editProductModal');
            var modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();

            Swal.fire('Başarılı', res.message, 'success');
            loadProducts();
        } else {
            Swal.fire('Hata', res ? res.message : 'Güncelleme başarısız.', 'error');
        }
    });
}

function deleteProduct(id) {
    Swal.fire({
        title: 'Emin misiniz?',
        text: "Bu ürün restoran menüsünden çıkarılacaktır!",
        icon: 'warning',
        showCancelButton: true,
        confirmColor: '#4a154b',
        cancelColor: '#6c757d',
        confirmButtonText: 'Evet, Sil!',
        cancelButtonText: 'İptal'
    }).then((result) => {
        if (result.isConfirmed) {
            $.post('/Admin/DeleteProduct', { productId: id }, function (res) {
                if (res && res.success) {
                    Swal.fire('Silindi!', res.message, 'success');
                    loadProducts();
                } else {
                    Swal.fire('Hata', res ? res.message : 'Silinemedi.', 'error');
                }
            });
        }
    });
}

function toggleStatus(id) {
    $.post('/Admin/ToggleProductStatus', { productId: id }, function (res) {
        if (res && res.success) {
            loadProducts();
        } else {
            renderProductsTable();   // anahtar eski yerine dönsün
            Swal.fire('Hata', res ? res.message : 'İşlem başarısız.', 'error');
        }
    }).fail(function () {
        renderProductsTable();
        Swal.fire('Hata', 'Stok durumu değiştirilemedi.', 'error');
    });
}
