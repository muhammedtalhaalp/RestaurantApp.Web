// Yönetim paneli: tek işletme (/Panel/Company/5): kullanım süresi, kullanıcılar, kayıtlarına geçiş
(function () {
    const $root = $("#pnCompany"), id = $root.data("id");
    let company = null;

    const day = iso => new Date(iso + "T00:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
    const when = iso => iso ? new Date(iso).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "Kayıt yok";
    const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

    function usageText(c) {
        if (c.state === "suresiz") return ["Süresiz açık", "Bitiş tarihi yok."];
        if (c.state === "sureli") return [c.daysLeft + " gün kaldı", "Son gün: " + day(c.endsAt)];
        return ["Kapalı", day(c.endsAt) + " tarihinde kapandı. Veriler duruyor."];
    }

    function userRow(u) {
        return `<tr class="${u.isActive ? "" : "is-off"}">
            <td><b>${escapeHtml(u.name)}</b><small>${escapeHtml(u.email || "")}</small></td>
            <td>${escapeHtml(u.role)}</td>
            <td data-label="Hesap">${u.isActive ? (u.mustChange ? "Şifresini belirlemedi" : "Açık") : "Kapalı"}</td>
            <td data-label="Son giriş">${when(u.lastSignIn)}</td>
            <td class="pn-actions">
                ${u.isActive ? `<button type="button" class="btn btn-sm btn-outline-purple" data-reset="${u.id}">Şifre sıfırla</button>` : ""}
                <button type="button" class="btn btn-sm ${u.isActive ? "btn-outline-danger" : "btn-outline-purple"}" data-active="${u.id}">${u.isActive ? "Hesabı kapat" : "Hesabı aç"}</button>
            </td>
        </tr>`;
    }

    function render(c) {
        company = c;
        document.title = c.name + " – LezzetPOS Yönetim";
        const [title, note] = usageText(c);
        const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
        $root.html(`
            <div class="pn-head pn-head-row">
                <div>
                    <h4 class="fw-bold text-dark mb-1"><i class="fa-solid fa-store me-2" style="color: #4a154b;"></i>${escapeHtml(c.name)}</h4>
                    <p class="text-muted small mb-0">${[c.created ? "Kayıt tarihi: " + day(c.created) : "", c.errorsToday ? `son 24 saatte ${c.errorsToday} hata` : ""].filter(Boolean).join(" · ")}</p>
                </div>
                <a class="btn btn-purple-main" href="/Panel/Logs?companyId=${c.id}"><i class="fa-solid fa-clock-rotate-left me-2"></i>Kayıtlarını aç</a>
            </div>
            <div class="pn-grid">
                <section class="card pn-card">
                    <h5>Kullanım süresi</h5>
                    <p class="pn-big is-${c.state}">${title}</p>
                    <p class="text-muted">${note}</p>
                    <div class="pn-actions">
                        <button type="button" class="btn btn-purple-main" id="pnPeriod">Süreyi değiştir</button>
                        ${c.state === "bitti" ? "" : '<button type="button" class="btn btn-outline-danger" id="pnStop">Kullanımı durdur</button>'}
                    </div>
                </section>
                <section class="card pn-card">
                    <h5>Kurulum ve kullanım</h5>
                    <dl class="pn-facts">${fact("Masa", c.tables)}${fact("Ürün", c.products)}${fact("Sipariş (30 gün)", c.orders.toLocaleString("tr-TR"))}</dl>
                </section>
            </div>
            <div class="card lz-list-card">
                <h5 class="pn-list-title">Kullanıcılar</h5>
                <div class="lz-table-wrap"><table class="lz-table pn-table">
                    <thead><tr><th>Kişi</th><th>Rol</th><th>Hesap</th><th>Son giriş</th><th></th></tr></thead>
                    <tbody>${c.users.map(userRow).join("") || '<tr><td colspan="5" class="pn-empty">Kullanıcı yok.</td></tr>'}</tbody>
                </table></div>
            </div>`);
    }

    const error = message => $root.html(`<div class="card pn-card pn-empty">${escapeHtml(message)}</div>`);

    function load() {
        return $.ajax({ url: "/Panel/GetCompany", data: { id: id } })
            .done(res => res.success ? render(res.data) : error(res.message))
            .fail(() => error("Sunucuya ulaşılamadı. Sayfayı yenileyin."));
    }

    function send(url, data) {
        Swal.fire({ title: "Kaydediliyor…", allowOutsideClick: false, showConfirmButton: false, didOpen: () => Swal.showLoading() });
        $.post(url, data).done(res => {
            if (!res.success) return Swal.fire("Yapılamadı", escapeHtml(res.message), "error");
            load();
            Swal.fire({ icon: "success", titleText: res.message, timer: 2200, showConfirmButton: false });
        }).fail(() => Swal.fire("Yapılamadı", "Sunucuya ulaşılamadı.", "error"));
    }

    const ask = (title, text, confirm, danger) => Swal.fire({
        title, text, icon: danger ? "warning" : "question", showCancelButton: true, confirmButtonText: confirm, cancelButtonText: "Vazgeç",
        confirmButtonColor: danger ? "#c0392b" : "#4a154b"
    });

    function editPeriod() {
        // Süre hâlâ işliyorsa üstüne eklenir; bitmişse ya da süresizse bugünden başlar
        const base = company.state === "sureli" ? new Date(company.endsAt + "T00:00") : new Date();
        const plus = (days, months) => {
            const d = new Date(base), date = d.getDate();
            d.setDate(1);
            d.setMonth(d.getMonth() + months);
            // 31 Ocak + 1 ay = 28 Şubat (Mart'a taşmasın)
            d.setDate(Math.min(date, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
            d.setDate(d.getDate() + days);
            return isoDay(d);
        };
        Swal.fire({
            title: "Kullanım süresi",
            html: `<div class="pn-period">
                <div class="pn-quick">
                    <button type="button" data-date="${plus(14, 0)}">+14 gün</button>
                    <button type="button" data-date="${plus(0, 1)}">+1 ay</button>
                    <button type="button" data-date="${plus(0, 12)}">+1 yıl</button>
                </div>
                <label class="form-label" for="pnUntil">Bu günün sonuna kadar açık</label>
                <input type="date" class="form-control" id="pnUntil" min="${isoDay(new Date())}" value="${plus(0, 1)}">
                <div class="form-check"><input class="form-check-input" type="checkbox" id="pnForever"><label class="form-check-label" for="pnForever">Süresiz açık kalsın</label></div>
            </div>`,
            showCancelButton: true, confirmButtonText: "Kaydet", cancelButtonText: "Vazgeç", confirmButtonColor: "#4a154b",
            didOpen: box => {
                $(box).find("[data-date]").on("click", function () {
                    $("#pnForever").prop("checked", false).trigger("change");
                    $("#pnUntil").val($(this).data("date"));
                });
                $("#pnForever").on("change", function () { $("#pnUntil").prop("disabled", this.checked); });
            },
            preConfirm: () => {
                if ($("#pnForever").prop("checked")) return { mode: "suresiz" };
                if (!$("#pnUntil").val()) { Swal.showValidationMessage("Bir tarih seçin."); return false; }
                return { mode: "tarih", date: $("#pnUntil").val() };
            }
        }).then(r => { if (r.isConfirmed) send("/Panel/SetPeriod", { companyId: id, ...r.value }); });
    }

    $(function () {
        $root.html(lzLoader("İşletme yükleniyor…"));
        load();
        $root.on("click", "#pnPeriod", editPeriod);
        $root.on("click", "#pnStop", () => ask("Kullanım durdurulsun mu?", company.name + " çalışanları sistemi hemen kullanamaz olur. Veriler silinmez; yeniden süre verince kaldıkları yerden devam ederler.", "Durdur", true)
            .then(r => { if (r.isConfirmed) send("/Panel/SetPeriod", { companyId: id, mode: "durdur" }); }));
        $root.on("click", "[data-reset]", function () {
            const u = company.users.find(x => x.id === $(this).data("reset"));
            ask("Şifre sıfırlansın mı?", `${u.name} için geçici şifre ${u.email} adresine gönderilir. Eski şifresi çalışmaz.`, "Sıfırla ve gönder")
                .then(r => { if (r.isConfirmed) send("/Panel/ResetUserPassword", { userId: u.id }); });
        });
        $root.on("click", "[data-active]", function () {
            const u = company.users.find(x => x.id === $(this).data("active"));
            if (!u.isActive) return send("/Panel/SetUserActive", { userId: u.id, active: true });
            ask("Hesap kapatılsın mı?", `${u.name} (${u.role}) sistemden çıkarılır ve giriş yapamaz. İstediğinizde yeniden açabilirsiniz.`, "Hesabı kapat", true)
                .then(r => { if (r.isConfirmed) send("/Panel/SetUserActive", { userId: u.id, active: false }); });
        });
    });
})();
