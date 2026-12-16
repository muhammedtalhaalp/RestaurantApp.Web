const STAFF_STATE_KEY = 'lezzetpos_staff_filters';
let allStaffList = [];   // işten ayrılanlar (isActive = false) dahil
let rawStaffList = [];   // listede gösterilen: anahtar kapalıyken yalnız çalışanlar

// Roller, listedeki ve süzgeçteki sırasıyla (AdminController.StaffRoles)
const STAFF_ROLES = [
    ['Mutfak Şefi', 'fa-utensils'], ['Mutfak', 'fa-fire-burner'], ['Kasiyer', 'fa-cash-register'], ['Garson', 'fa-bell-concierge'], ['Kurye', 'fa-motorcycle']
];

$(document).ready(function () {
    console.log("Personel Yönetimi JS yüklendi.");

    restoreStaffFilterState();
    loadStaffList();

    $('#staffChips').on('click', '.lz-chip', function () {
        $('#filterStaffRole').val($(this).data('role')).trigger('change');
    });

    $('#filterStaffSearch, #filterStaffRole').on('input change', function () {
        saveStaffFilterState();
        renderStaffTable();
    });

    $('#btnClearStaffFilters').on('click', function () {
        clearStaffFilterState();
    });

    $('#btnExportStaffExcel').on('click', function () {
        exportStaffToExcel();
    });

    $('#chkShowInactive').on('change', function () {
        saveStaffFilterState();
        applyInactiveToggle();
    });

    $('#tblStaffList').on('click', '[data-staff-edit]', function () {
        openEditStaff(Number($(this).data('staff-edit')));
    });
    $('#tblStaffList').on('click', '[data-staff-activate]', function () {
        activateStaff(Number($(this).data('staff-activate')));
    });

    $('#ddlEditStaffRole').on('change', function () {
        let staff = rawStaffList.find(s => s.id === Number($('#hdnEditStaffId').val()));
        $('#editRoleHint').toggleClass('text-warning fw-semibold', !!staff && staff.role !== $(this).val());
    });

    $('#formEditStaff').on('submit', function (e) {
        e.preventDefault();
        saveEditedStaff($(this).find("button[type='submit']"));
    });

    // Yeni Personel Kayıt Formu Gönderimi
    $("#formAddStaff").on("submit", function (e) {
        e.preventDefault();

        var fullName = $("#txtStaffFullName").val().trim();
        var email = $("#txtStaffEmail").val().trim();
        var role = $("#ddlStaffRole").val();

        if (!fullName || !email || !role) {
            Swal.fire("Uyarı", "Lütfen tüm alanları eksiksiz doldurun.", "warning");
            return;
        }

        var $btn = $(this).find("button[type='submit']");
        $btn.prop("disabled", true).html('<i class="fa-solid fa-spinner fa-spin me-1"></i>Kaydediliyor...');

        $.ajax({
            url: "/Admin/AddStaff",
            type: "POST",
            data: {
                FullName: fullName,
                Email: email,
                Role: role
            },
            success: function (response) {
                $btn.prop("disabled", false).html('<i class="fa-solid fa-check me-1"></i>Kullanıcıyı Kaydet & Şifre Gönder');

                if (response.success) {
                    Swal.fire({
                        icon: "success",
                        title: "Başarılı!",
                        text: response.message || "Personel başarıyla eklendi ve şifresi e-postasına gönderildi.",
                        confirmButtonColor: "#4a154b"
                    });

                    $("#modalAddStaff").modal("hide");
                    $("#formAddStaff")[0].reset();
                    loadStaffList();
                } else {
                    Swal.fire("Hata", response.message, "error");
                }
            },
            error: function () {
                $btn.prop("disabled", false).html('<i class="fa-solid fa-check me-1"></i>Kullanıcıyı Kaydet & Şifre Gönder');
                Swal.fire("Hata", "Personel eklenirken sunucu hatası gerçekleşti.", "error");
            }
        });
    });
});

function saveStaffFilterState() {
    let state = {
        search: $('#filterStaffSearch').val() || '',
        role: $('#filterStaffRole').val() || '',
        inactive: $('#chkShowInactive').is(':checked')
    };
    localStorage.setItem(STAFF_STATE_KEY, JSON.stringify(state));
}

function restoreStaffFilterState() {
    let savedState = localStorage.getItem(STAFF_STATE_KEY);
    if (savedState) {
        try {
            let state = JSON.parse(savedState);
            $('#filterStaffSearch').val(state.search || '');
            $('#filterStaffRole').val(state.role || '');
            $('#chkShowInactive').prop('checked', !!state.inactive);
        } catch (e) {
            console.log('Filtre okuma hatası:', e);
        }
    }
}

function clearStaffFilterState() {
    localStorage.removeItem(STAFF_STATE_KEY);
    $('#filterStaffSearch').val('');
    $('#filterStaffRole').val('');
    renderStaffTable();
}

function loadStaffList() {
    var $tbody = $("#tblStaffList");
    $tbody.html('<tr><td colspan="3" class="py-4">' + lzLoader("Personeller yükleniyor…", true) + '</td></tr>');

    $.ajax({
        url: "/Admin/GetStaffList",
        type: "GET",
        data: { includeInactive: true },
        success: function (response) {
            if (response.success && response.data) {
                allStaffList = response.data;
                applyInactiveToggle();
            } else {
                $tbody.html('<tr><td colspan="3" class="text-center py-4 text-muted">Henüz kayıtlı personel bulunmuyor.</td></tr>');
            }
        },
        error: function () {
            $tbody.html('<tr><td colspan="3" class="text-center py-4 text-danger"><i class="fa-solid fa-triangle-exclamation me-2"></i>Personeller yüklenirken bir hata oluştu.</td></tr>');
        }
    });
}

// "İşten ayrılanları göster (n)": ayrılan yoksa anahtar hiç görünmez
function applyInactiveToggle() {
    let inactiveCount = allStaffList.filter(s => s.isActive === false).length;
    $('#staffInactiveCount').text(inactiveCount);
    $('#staffInactiveToggle').toggleClass('d-none', !inactiveCount);
    let show = inactiveCount > 0 && $('#chkShowInactive').is(':checked');
    rawStaffList = show ? allStaffList : allStaffList.filter(s => s.isActive !== false);
    renderStaffTable();
}

function getFilteredStaffList() {
    let searchText = ($('#filterStaffSearch').val() || '').toLowerCase().trim();
    let selectedRole = $('#filterStaffRole').val();

    return rawStaffList.filter(function (staff) {
        let matchesSearch = true;
        if (searchText) {
            let name = (staff.fullName || '').toLowerCase();
            let email = (staff.email || '').toLowerCase();
            matchesSearch = name.includes(searchText) || email.includes(searchText);
        }

        let matchesRole = true;
        if (selectedRole) {
            matchesRole = staff.role === selectedRole;
        }

        return matchesSearch && matchesRole;
    });
}

function staffInitials(name) {
    let parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : '')).toLocaleUpperCase('tr-TR');
}

// Rol düğmeleri (kişi sayılarıyla); yalnız personeli olan roller görünür
function renderStaffChips() {
    let count = role => rawStaffList.filter(s => s.role === role).length;
    if ($('#filterStaffRole').val() && !count($('#filterStaffRole').val())) {
        $('#filterStaffRole').val('');
        saveStaffFilterState();
    }
    let selected = $('#filterStaffRole').val() || '';
    let chip = (role, label, n) =>
        `<button type="button" class="lz-chip ${role === selected ? 'is-active' : ''}" data-role="${role}" aria-pressed="${role === selected}">${label}<span>${n}</span></button>`;
    $('#staffChips').html(chip('', 'Tümü', rawStaffList.length) +
        STAFF_ROLES.filter(r => count(r[0])).map(r => chip(r[0], r[0], count(r[0]))).join(''));
}

function renderStaffTable() {
    let $tbody = $("#tblStaffList");
    renderStaffChips();
    $('#btnClearStaffFilters').toggleClass('d-none', !($('#filterStaffSearch').val() || '').trim() && !$('#filterStaffRole').val());

    let order = role => { let i = STAFF_ROLES.findIndex(r => r[0] === role); return i < 0 ? STAFF_ROLES.length : i; };
    let list = getFilteredStaffList().sort((a, b) =>
        order(a.role) - order(b.role) || (a.fullName || '').localeCompare(b.fullName || '', 'tr'));

    if (list.length === 0) {
        $tbody.html('<tr><td colspan="3" class="text-center py-5 text-muted"><i class="fa-solid fa-magnifying-glass me-2"></i>' +
            (rawStaffList.length ? 'Aramanıza uygun personel bulunamadı.' : 'Henüz kayıtlı personel yok. “Personel Ekle” ile başlayın.') + '</td></tr>');
        return;
    }

    $tbody.html(list.map(function (staff) {
        let role = STAFF_ROLES.find(r => r[0] === staff.role);
        let name = escapeHtml(staff.fullName || '');
        let id = Number(staff.id);
        let inactive = staff.isActive === false;
        let actions = inactive
            ? `<button type="button" class="btn-action-icon" data-staff-activate="${id}" title="Yeniden etkinleştir" aria-label="${name} yeniden etkinleştir"><i class="fa-solid fa-user-check"></i></button>`
            : `<button type="button" class="btn-action-icon" data-staff-edit="${id}" title="Düzenle" aria-label="${name} düzenle"><i class="fa-solid fa-pen"></i></button>` +
              `<button type="button" class="btn-action-icon is-delete" onclick="deleteStaff(${id})" title="Sil" aria-label="${name} sil"><i class="fa-solid fa-trash-can"></i></button>`;
        return `
            <tr class="${inactive ? 'is-inactive' : ''}">
                <td>
                    <div class="staff-person">
                        <span class="staff-avatar" aria-hidden="true">${escapeHtml(staffInitials(staff.fullName))}</span>
                        <div><b>${name}${inactive ? '<span class="staff-pasif">Ayrıldı</span>' : ''}</b><small>${escapeHtml(staff.email || '')}</small></div>
                    </div>
                </td>
                <td><span class="staff-role"><i class="fa-solid ${role ? role[1] : 'fa-user'}"></i>${escapeHtml(staff.role || '-')}</span></td>
                <td class="staff-c-act">${actions}</td>
            </tr>`;
    }).join(''));
}

function exportStaffToExcel() {
    let filteredData = getFilteredStaffList();

    if (filteredData.length === 0) {
        Swal.fire("Uyarı", "Dışa aktarılacak personel kaydı bulunamadı.", "warning");
        return;
    }

    let excelRows = filteredData.map(function (staff, index) {
        return {
            "No": index + 1,
            "Ad Soyad": staff.fullName || "",
            "E-Posta / Kullanıcı Adı": staff.email || "",
            "Rol": staff.role || "",
            "Durum": staff.isActive === false ? "Ayrıldı" : "Çalışıyor"
        };
    });

    let worksheet = XLSX.utils.json_to_sheet(excelRows);
    let workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Personel Listesi");

    worksheet['!cols'] = [
        { wch: 6 },
        { wch: 25 },
        { wch: 30 },
        { wch: 20 },
        { wch: 10 }
    ];

    let fileName = `Personel_Listesi_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(workbook, fileName);
}

function deleteStaff(staffId) {
    Swal.fire({
        title: "Emin misiniz?",
        text: "Bu kişi artık giriş yapamaz. Geçmiş siparişi varsa adı raporlarda kalır; geri dönerse “İşten ayrılanları göster” ile hesabını yeniden açabilirsiniz.",
        icon: "warning",
        showCancelButton: true,
        confirmColor: "#e53e3e",
        cancelColor: "#718096",
        confirmButtonText: "Evet, Sil",
        cancelButtonText: "Vazgeç"
    }).then((result) => {
        if (result.isConfirmed) {
            $.ajax({
                url: "/Admin/DeleteStaff",
                type: "POST",
                data: { id: staffId },
                success: function (response) {
                    if (response.success) {
                        Swal.fire({
                            icon: "success",
                            title: "Silindi!",
                            text: response.message || "Personel başarıyla silindi.",
                            timer: 1500,
                            showConfirmButton: false
                        });
                        loadStaffList();
                    } else {
                        Swal.fire("Hata", response.message, "error");
                    }
                },
                error: function () {
                    Swal.fire("Hata", "Silme işlemi sırasında hata oluştu.", "error");
                }
            });
        }
    });
}

function openEditStaff(id) {
    let staff = rawStaffList.find(s => s.id === id);
    if (!staff) return;
    $('#hdnEditStaffId').val(staff.id);
    $('#txtEditStaffFullName').val(staff.fullName || '');
    $('#txtEditStaffEmail').val(staff.email || '');
    $('#ddlEditStaffRole').val(staff.role);
    $('#editRoleHint').removeClass('text-warning fw-semibold');
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalEditStaff')).show();
}

function saveEditedStaff($btn) {
    let data = {
        id: Number($('#hdnEditStaffId').val()),
        FullName: $('#txtEditStaffFullName').val().trim(),
        Email: $('#txtEditStaffEmail').val().trim(),
        Role: $('#ddlEditStaffRole').val()
    };
    if (!data.FullName || !data.Email || !data.Role) {
        Swal.fire("Uyarı", "Lütfen tüm alanları eksiksiz doldurun.", "warning");
        return;
    }
    let label = $btn.html();
    $btn.prop('disabled', true).html('<i class="fa-solid fa-spinner fa-spin me-1"></i>Kaydediliyor...');
    $.post('/Admin/UpdateStaff', data).done(function (res) {
        if (res.success) {
            bootstrap.Modal.getOrCreateInstance(document.getElementById('modalEditStaff')).hide();
            Swal.fire({ icon: 'success', title: 'Kaydedildi', text: res.message, confirmButtonColor: '#4a154b' });
            loadStaffList();
        } else {
            Swal.fire('Kaydedilemedi', res.message || 'İşlem yapılamadı.', 'warning');
        }
    }).fail(function () {
        Swal.fire('Hata', 'Sunucuya ulaşılamadı.', 'error');
    }).always(function () {
        $btn.prop('disabled', false).html(label);
    });
}

function activateStaff(id) {
    let staff = rawStaffList.find(s => s.id === id);
    Swal.fire({
        title: 'Yeniden etkinleştirilsin mi?',
        text: (staff ? staff.fullName + ' ' : '') + 'tekrar giriş yapabilecek.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Etkinleştir',
        cancelButtonText: 'Vazgeç',
        confirmButtonColor: '#4a154b'
    }).then(function (r) {
        if (!r.isConfirmed) return;
        $.post('/Admin/ActivateStaff', { id: id }).done(function (res) {
            Swal.fire({ icon: res.success ? 'success' : 'warning', title: res.success ? 'Etkinleştirildi' : 'Yapılamadı', text: res.message, confirmButtonColor: '#4a154b' });
            if (res.success) loadStaffList();
        }).fail(function () {
            Swal.fire('Hata', 'Sunucuya ulaşılamadı.', 'error');
        });
    });
}
