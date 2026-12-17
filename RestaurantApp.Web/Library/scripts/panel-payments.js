// Yönetim paneli: işletmelerden alınan ödemeler, ay ay (/Panel/Payments). Ödeme, işletmenin kendi sayfasından eklenir.
(function () {
    const money = v => Number(v).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
    const day = iso => new Date(iso + "T00:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
    const month = key => new Date(key + "-01T00:00").toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
    const sum = list => list.reduce((t, p) => t + p.amount, 0);
    const fail = message => $("#pyRows").html(`<tr><td colspan="5" class="pn-empty">${escapeHtml(message)}</td></tr>`);

    function render(res) {
        $("#pyYear").html(res.years.map(y => `<option ${y === res.year ? "selected" : ""}>${y}</option>`).join(""));
        $("#pySummary").text(res.data.length ? `${res.year} toplamı: ${money(sum(res.data))} · ${res.data.length} ödeme` : `${res.year} yılında ödeme yok`);
        const months = [...new Set(res.data.map(p => p.date.slice(0, 7)))];
        $("#pyRows").html(months.map(m => {
            const list = res.data.filter(p => p.date.startsWith(m));
            return `<tr class="pn-month"><td colspan="4">${month(m)}</td><td class="lz-n">${money(sum(list))}</td></tr>` + list.map(p => `<tr>
                <td>${day(p.date)}</td>
                <td>${res.companyIds.includes(p.companyId) ? `<a href="/Panel/Company/${p.companyId}"><b>${escapeHtml(p.company)}</b></a>` : `<b>${escapeHtml(p.company)}</b><small>silindi</small>`}</td>
                <td data-label="Paket">${p.plan ? escapeHtml(p.plan) : "-"}</td>
                <td data-label="Ödeme yolu">${escapeHtml(p.method)}${p.note ? `<small>${escapeHtml(p.note)}</small>` : ""}</td>
                <td class="lz-n" data-label="Tutar"><b>${money(p.amount)}</b></td>
            </tr>`).join("");
        }).join("") || '<tr><td colspan="5" class="pn-empty">Bu yıl ödeme yok. Ödemeyi işletmenin sayfasındaki “Ödeme ekle” düğmesinden girin.</td></tr>');
    }

    function load(year) {
        $.ajax({ url: "/Panel/GetPayments", data: { year }, cache: false })
            .done(res => res.success ? render(res) : fail(res.message)).fail(() => fail("Sunucuya ulaşılamadı. Sayfayı yenileyin."));
    }

    $(function () {
        load();
        $("#pyYear").on("change", function () { load(this.value); });
    });
})();
