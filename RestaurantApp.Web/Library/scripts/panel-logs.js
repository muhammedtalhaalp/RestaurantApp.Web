// Kayıtlar (/Panel/Logs, sistem yönetim paneli): bütün işletmelerde kim, ne zaman, ne yaptı. Süzme ve sayfalama sunucuda (PanelController.GetLogs).
(function () {
    // Anahtarlar Helpers/ActivityLog ile aynı
    const KINDS = {
        giris: { label: 'Giriş ve hesap', icon: 'fa-right-to-bracket' },
        siparis: { label: 'Sipariş', icon: 'fa-receipt' },
        odeme: { label: 'Ödeme ve kasa', icon: 'fa-wallet' },
        mutfak: { label: 'Mutfak', icon: 'fa-fire-burner' },
        menu: { label: 'Menü ve fiyat', icon: 'fa-utensils' },
        personel: { label: 'Personel', icon: 'fa-users-gear' },
        ayar: { label: 'Masa ve ayarlar', icon: 'fa-gear' },
        destek: { label: 'Destek', icon: 'fa-life-ring' },
        hata: { label: 'Hata', icon: 'fa-bug' },
        panel: { label: 'Yönetim paneli', icon: 'fa-shield-halved' }
    };
    const ALERT = 'uyari';

    let kind = '';          // seçili düğme ('' = hepsi)
    let orderId = null;     // tek siparişin geçmişi açıksa
    let rows = [];
    let counts = {};
    // İşletme sayfasından gelindiyse o işletme seçili açılır (?companyId=)
    let firstCompany = new URLSearchParams(location.search).get('companyId') || '';
    let request = 0;        // geç gelen eski cevap yeni listeyi ezmesin

    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
    const money = v => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';

    function dayTitle(date) {
        const text = new Date(date + 'T00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
        return date === daysAgo(0) ? 'Bugün · ' + text : date === daysAgo(1) ? 'Dün · ' + text : text;
    }

    function range() {
        const value = $('#alRange').val();
        if (value === 'ozel') return { from: $('#alFrom').val(), to: $('#alTo').val() };
        if (value === '1') return { from: daysAgo(1), to: daysAgo(1) };
        return { from: daysAgo(value === '0' ? 0 : Number(value) - 1), to: daysAgo(0) };
    }

    function params(extra) {
        if (orderId) return { orderId, ...extra };
        return {
            ...range(), companyId: firstCompany || $('#alCompany').val(), userId: $('#alPerson').val(), q: $('#alSearch').val().trim(),
            category: kind === ALERT ? '' : kind, onlyAlerts: kind === ALERT, ...extra
        };
    }

    function load(more) {
        const mine = ++request;
        if (!more) $('#alRows').html(`<tr class="al-full"><td colspan="5" class="al-empty">${lzLoader('Kayıtlar yükleniyor…')}</td></tr>`);
        $('#alMore').prop('disabled', true);
        $.ajax({ url: '/Panel/GetLogs', data: params(more ? { before: rows[rows.length - 1].id } : {}) })
            .done(res => {
                if (mine !== request) return;
                if (!res.success) return fail(res.message, more);
                rows = more ? rows.concat(res.data) : res.data;
                if (!more && !orderId) {
                    counts = res.counts;
                    renderCompanies(res.companies);
                    renderPeople(res.people);
                }
                render(res.hasMore);
            })
            .fail(() => { if (mine === request) fail('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip Yenile’ye basın.', more); });
    }

    function fail(message, more) {
        $('#alMore').prop('disabled', false);
        if (more) return Swal.fire('Yüklenemedi', message, 'error');
        rows = [];
        $('#alMoreBox').addClass('d-none');
        $('#alRows').html(`<tr class="al-full"><td colspan="5" class="al-empty">${escapeHtml(message)}</td></tr>`);
    }

    function renderCompanies(companies) {
        const $select = $('#alCompany'), chosen = firstCompany || $select.val();
        firstCompany = '';
        $select.html('<option value="">Bütün işletmeler</option>');
        companies.forEach(c => $('<option>').val(c.id).text(c.name).appendTo($select));
        $select.val(chosen);
        $('#alPerson').toggleClass('d-none', !chosen);   // kişi, işletme seçilince süzülür
    }

    function renderPeople(people) {
        const $select = $('#alPerson'), chosen = $select.val();
        const $chosen = $select.find('option:selected').clone();
        $select.html('<option value="">Herkes</option>');
        people.forEach(p => $('<option>').val(p.id).text(p.role ? `${p.name} (${p.role})` : p.name).appendTo($select));
        // Seçili kişinin yeni aralıkta işlemi yoksa da seçimi kaybolmasın
        if (chosen && !people.some(p => String(p.id) === chosen)) $select.append($chosen);
        $select.val(chosen);
    }

    function renderChips() {
        const total = Object.keys(KINDS).reduce((sum, key) => sum + (counts[key] || 0), 0);
        const chip = (key, label, count) => `<button type="button" class="lz-chip ${kind === key ? 'is-active' : ''}" data-kind="${key}" aria-pressed="${kind === key}">${label}<span>${count}</span></button>`;
        $('#alChips').html(chip('', 'Hepsi', total)
            + Object.entries(KINDS).map(([key, k]) => chip(key, k.label, counts[key] || 0)).join('')
            + chip(ALERT, 'Dikkat isteyen', counts[ALERT] || 0)).toggleClass('d-none', !!orderId);
    }

    function rowHtml(r) {
        const place = r.orderId
            ? `<button type="button" class="al-place" data-order="${r.orderId}" title="Bu siparişin bütün geçmişini göster">${r.place ? escapeHtml(r.place) + ' · ' : ''}#${r.orderId}</button>`
            : r.place ? `<span class="al-place">${escapeHtml(r.place)}</span>` : '';
        return `<tr>
            <td class="al-time">${r.time}</td>
            <td class="al-who"><b>${escapeHtml(r.user)}</b><small>${escapeHtml([r.role, r.company].filter(Boolean).join(' · '))}</small></td>
            <td class="al-what"><i class="fa-solid ${(KINDS[r.category] || KINDS.ayar).icon}"></i><b>${escapeHtml(r.action)}</b>${place}${r.alert ? '<i class="fa-solid fa-triangle-exclamation al-alert" title="Dikkat isteyen işlem"></i>' : ''}${r.detail ? `<p>${escapeHtml(r.detail)}</p>` : ''}</td>
            <td class="lz-n">${r.amount == null ? '' : money(r.amount)}</td>
            <td class="al-from">${escapeHtml(r.device || '')} <small>${escapeHtml(r.ip || '')}</small></td>
        </tr>`;
    }

    function render(hasMore) {
        renderChips();
        $('#alOrderBar').toggleClass('d-none', !orderId);
        $('#alOrderNo').text('#' + orderId);
        let day = null, html = '';
        rows.forEach(r => {
            if (r.date !== day) {
                day = r.date;
                html += `<tr class="al-day"><td colspan="5">${dayTitle(day)}</td></tr>`;
            }
            html += rowHtml(r);
        });
        $('#alRows').html(html || `<tr class="al-full"><td colspan="5" class="al-empty">Bu seçime uyan kayıt yok.</td></tr>`);
        $('#alMoreBox').toggleClass('d-none', !hasMore);
        $('#alMore').prop('disabled', false);
    }

    function exportExcel() {
        const $btn = $('#alExcel').prop('disabled', true);
        $.ajax({ url: '/Panel/GetLogs', data: params({ export: true }) })
            .done(res => {
                if (!res.success) return Swal.fire('Aktarılamadı', res.message, 'error');
                if (!res.data.length) return Swal.fire('Kayıt yok', 'Bu seçime uyan kayıt yok.', 'info');
                const sheet = XLSX.utils.json_to_sheet(res.data.map(r => ({
                    'Tarih': r.date.split('-').reverse().join('.'), 'Saat': r.time, 'İşletme': r.company || '', 'Kişi': r.user, 'Rol': r.role || '',
                    'Tür': (KINDS[r.category] || KINDS.ayar).label, 'İşlem': r.action, 'Yer': r.place || '', 'Sipariş No': r.orderId || '',
                    'Ayrıntı': r.detail || '', 'Tutar (₺)': r.amount == null ? '' : r.amount, 'Cihaz': r.device || '', 'IP adresi': r.ip || ''
                })));
                sheet['!cols'] = [11, 9, 24, 22, 13, 16, 26, 18, 11, 60, 12, 24, 18].map(wch => ({ wch }));
                const book = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(book, sheet, 'Sistem Kayıtları');
                XLSX.writeFile(book, `Sistem_Kayitlari_${daysAgo(0)}.xlsx`);
                if (res.hasMore) Swal.fire('Liste uzun', `En yeni ${res.data.length.toLocaleString('tr-TR')} kayıt aktarıldı. Daha eskileri için tarih aralığını daraltın.`, 'info');
            })
            .fail(() => Swal.fire('Aktarılamadı', 'Sunucuya ulaşılamadı.', 'error'))
            .always(() => $btn.prop('disabled', false));
    }

    $(function () {
        $('#alFrom, #alTo').val(daysAgo(0)).attr('max', daysAgo(0));
        let timer;
        $('#alSearch').on('input', () => { clearTimeout(timer); timer = setTimeout(() => { orderId = null; load(); }, 300); });
        $('#alCompany').on('change', () => { $('#alPerson').val(''); orderId = null; load(); });
        $('#alPerson').on('change', () => { orderId = null; load(); });
        $('#alRange').on('change', function () {
            $('#alDates').toggleClass('d-none', this.value !== 'ozel');
            orderId = null;
            load();
        });
        $('#alFrom, #alTo').on('change', function () {
            // Ters aralık seçilirse diğer uç buna eşitlenir
            if ($('#alFrom').val() > $('#alTo').val()) $(this.id === 'alFrom' ? '#alTo' : '#alFrom').val(this.value);
            orderId = null;
            load();
        });
        $('#alChips').on('click', '.lz-chip', function () { kind = $(this).data('kind'); load(); });
        $('#alRows').on('click', 'button.al-place', function () { orderId = Number($(this).data('order')); load(); });
        $('#alOrderClose').on('click', () => { orderId = null; load(); });
        $('#alMore').on('click', () => load(true));
        $('#alRefresh').on('click', () => load());
        $('#alExcel').on('click', exportExcel);
        load();
    });
})();
