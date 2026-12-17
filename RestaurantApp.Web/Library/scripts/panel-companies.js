// Yönetim paneli: işletme listesi (/Panel)
(function () {
    const STATES = { suresiz: "Süresiz", sureli: "Süreli", bitti: "Kapalı" };
    let companies = [], state = "";

    const when = iso => iso ? new Date(iso).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "Hareket yok";
    const fold = s => String(s || "").toLocaleLowerCase("tr-TR");

    function usage(c) {
        const text = c.state === "sureli" ? c.daysLeft + " gün kaldı" : STATES[c.state];
        return `<span class="pn-state is-${c.state}${c.state === "sureli" && c.daysLeft <= 3 ? " is-soon" : ""}">${text}</span>`;
    }

    function renderAttention() {
        const list = companies.filter(c => c.attention.length), order = ["destek", "not", "sure", "hata", "sessiz", "yeni"];
        const rank = c => order.indexOf(c.attention[0].key);
        $("#pnAttention").prop("hidden", !list.length).html("<h5>İlgilenmen gerekenler</h5>" + list.sort((a, b) => rank(a) - rank(b)).map(c =>
            `<a href="/Panel/Company/${c.id}"><b>${escapeHtml(c.name)}</b>${c.attention.map(r => `<span class="pn-why">${escapeHtml(r.text)}</span>`).join("")}</a>`).join(""));
    }

    function render() {
        const count = key => companies.filter(c => !key || c.state === key).length;
        $("#pnChips").html([["", "Hepsi"], ...Object.entries(STATES)].map(([key, label]) =>
            `<button type="button" class="lz-chip ${state === key ? "is-active" : ""}" data-state="${key}" aria-pressed="${state === key}">${label}<span>${count(key)}</span></button>`).join(""));
        const q = fold($("#pnSearch").val().trim());
        const list = companies.filter(c => (!state || c.state === state) && (!q || fold([c.name, c.adminName, c.adminEmail].join(" ")).includes(q)));
        $("#pnRows").html(list.map(c => `<tr data-id="${c.id}">
            <td><a href="/Panel/Company/${c.id}"><b>${escapeHtml(c.name)}</b></a></td>
            <td>${c.adminName ? escapeHtml(c.adminName) + `<small>${escapeHtml(c.adminEmail || "")}</small>` : '<span class="text-muted">Yönetici yok</span>'}</td>
            <td>${usage(c)}${c.plan ? `<small>${escapeHtml(c.plan)}</small>` : ""}</td>
            <td class="lz-n" data-label="Sipariş (30 gün)">${c.orders.toLocaleString("tr-TR")}</td>
            <td data-label="Son hareket">${when(c.lastActivity)}</td>
        </tr>`).join("") || '<tr><td colspan="5" class="pn-empty">Bu seçime uyan işletme yok.</td></tr>');
    }

    function fail(message) { $("#pnRows").html(`<tr><td colspan="5" class="pn-empty">${escapeHtml(message)}</td></tr>`); }

    $(function () {
        $("#pnRows").html(`<tr><td colspan="5" class="pn-empty">${lzLoader("İşletmeler yükleniyor…")}</td></tr>`);
        $.ajax({ url: "/Panel/GetCompanies", cache: false }).done(res => {
            if (!res.success) return fail(res.message);
            companies = res.data;
            $("#pnSummary").text(`${companies.length} işletme · son 24 saatte ${res.errorsToday ? res.errorsToday + " hata" : "hata yok"}`);
            renderAttention();
            render();
            $("#pnSearch").on("input", render);
        }).fail(() => fail("Sunucuya ulaşılamadı. Sayfayı yenileyin."));
        $("#pnChips").on("click", ".lz-chip", function () { state = $(this).data("state"); render(); });
        $("#pnRows").on("click", "tr[data-id]", function (e) { if (!$(e.target).closest("a").length) location.href = "/Panel/Company/" + $(this).data("id"); });
    });
})();
