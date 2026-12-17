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

    const money = v => Number(v).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";

    function paymentRow(p) {
        return `<tr>
            <td>${day(p.date)}</td>
            <td data-label="Tutar"><b>${money(p.amount)}</b></td>
            <td data-label="Ödeme yolu">${escapeHtml(p.method)}${p.note ? `<small>${escapeHtml(p.note)}</small>` : ""}</td>
            <td data-label="Paket">${p.plan ? escapeHtml(p.plan) : "-"}</td>
            <td data-label="Süre">${p.usageEndsAt ? day(p.usageEndsAt) + " sonuna kadar" : "Değişmedi"}</td>
            <td class="pn-actions"><button type="button" class="btn btn-sm btn-outline-danger" data-payment="${p.id}">Sil</button></td>
        </tr>`;
    }

    function noteRow(n) {
        return `<div class="pn-note ${n.due ? "is-due" : ""}">
            <div><p>${escapeHtml(n.text)}</p><small>${day(n.created)}${n.remindOn ? " · Hatırlatma: " + day(n.remindOn) : ""}</small></div>
            <div class="pn-actions">
                ${n.remindOn ? `<button type="button" class="btn btn-sm btn-outline-purple" data-note-done="${n.id}">Hatırlatmayı kapat</button>` : ""}
                <button type="button" class="btn btn-sm btn-outline-danger" data-note="${n.id}">Sil</button>
            </div>
        </div>`;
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
                <div class="pn-actions">
                ${c.waitingTickets ? `<a class="btn btn-outline-purple" href="/Panel/Support"><i class="fa-solid fa-life-ring me-2"></i>${c.waitingTickets} destek talebi bekliyor</a>` : ""}
                <a class="btn btn-purple-main" href="/Panel/Logs?companyId=${c.id}"><i class="fa-solid fa-clock-rotate-left me-2"></i>Kayıtlarını aç</a>
                </div>
            </div>
            <div class="pn-grid">
                <section class="card pn-card">
                    <h5>Paket ve kullanım süresi</h5>
                    <p class="pn-big is-${c.state}">${title}</p>
                    <p class="text-muted">${note}<br>Paket: <b>${c.plan ? escapeHtml(c.plan) : "seçilmedi"}</b></p>
                    <div class="pn-actions">
                        <button type="button" class="btn btn-purple-main" id="pnPay">Ödeme ekle</button>
                        <button type="button" class="btn btn-outline-purple" id="pnPeriod">Süreyi değiştir</button>
                        <button type="button" class="btn btn-outline-purple" id="pnPlan">Paketi değiştir</button>
                        ${c.state === "bitti" ? "" : '<button type="button" class="btn btn-outline-danger" id="pnStop">Kullanımı durdur</button>'}
                    </div>
                </section>
                <section class="card pn-card">
                    <h5>Kurulum ve kullanım</h5>
                    <dl class="pn-facts">${fact("Masa", c.tables)}${fact("Ürün", c.products)}${fact("Sipariş (30 gün)", c.orders.toLocaleString("tr-TR"))}</dl>
                </section>
            </div>
            <div class="card lz-list-card">
                <div class="pn-list-head"><h5>Notlar</h5><button type="button" class="btn btn-sm btn-outline-purple" id="pnAddNote">Not ekle</button></div>
                ${c.notes.map(noteRow).join("") || '<p class="pn-empty mb-0 border-top">Not yok. Buraya yazdıklarınızı yalnız siz görürsünüz.</p>'}
            </div>
            <div class="card lz-list-card">
                <h5 class="pn-list-title">Ödemeler</h5>
                <div class="lz-table-wrap"><table class="lz-table pn-table">
                    <thead><tr><th>Tarih</th><th>Tutar</th><th>Ödeme yolu</th><th>Paket</th><th>Verilen süre</th><th></th></tr></thead>
                    <tbody>${c.payments.map(paymentRow).join("") || '<tr><td colspan="6" class="pn-empty">Ödeme kaydı yok.</td></tr>'}</tbody>
                </table></div>
            </div>
            <div class="card lz-list-card">
                <h5 class="pn-list-title">Kullanıcılar</h5>
                <div class="lz-table-wrap"><table class="lz-table pn-table">
                    <thead><tr><th>Kişi</th><th>Rol</th><th>Hesap</th><th>Son giriş</th><th></th></tr></thead>
                    <tbody>${c.users.map(userRow).join("") || '<tr><td colspan="5" class="pn-empty">Kullanıcı yok.</td></tr>'}</tbody>
                </table></div>
            </div>
            <section class="card pn-card pn-danger">
                <h5>İşletmeyi sil</h5>
                <p class="text-muted">Siparişler, menü, kullanıcılar ve fotoğraflar kalıcı olarak silinir; geri alınamaz. Yalnız aldığınız ödemelerin kaydı kalır.</p>
                ${c.state === "bitti" ? '<div><button type="button" class="btn btn-outline-danger" id="pnDelete">Kalıcı olarak sil</button></div>' : '<p class="mb-0">Silebilmek için önce kullanımını durdurun.</p>'}
            </section>`);
    }

    const error = message => $root.html(`<div class="card pn-card pn-empty">${escapeHtml(message)}</div>`);

    function load() {
        return $.ajax({ url: "/Panel/GetCompany", data: { id: id }, cache: false })
            .done(res => res.success ? render(res.data) : error(res.message))
            .fail(() => error("Sunucuya ulaşılamadı. Sayfayı yenileyin."));
    }

    function send(url, data, done) {
        Swal.fire({ title: "Kaydediliyor…", allowOutsideClick: false, showConfirmButton: false, didOpen: () => Swal.showLoading() });
        $.post(url, data).done(res => {
            if (!res.success) return Swal.fire("Yapılamadı", escapeHtml(res.message), "error");
            if (done) return done(res);
            load();
            Swal.fire({ icon: "success", titleText: res.message, timer: 2200, showConfirmButton: false });
        }).fail(() => Swal.fire("Yapılamadı", "Sunucuya ulaşılamadı.", "error"));
    }

    const ask = (title, text, confirm, danger) => Swal.fire({
        title, text, icon: danger ? "warning" : "question", showCancelButton: true, confirmButtonText: confirm, cancelButtonText: "Vazgeç",
        confirmButtonColor: danger ? "#c0392b" : "#4a154b"
    });

    // Süre düğmelerinin tarihleri (süre ve ödeme pencereleri ortak)
    function plusDate(days, months) {
        // Süre hâlâ işliyorsa üstüne eklenir; bitmişse ya da süresizse bugünden başlar
        const base = company.state === "sureli" ? new Date(company.endsAt + "T00:00") : new Date();
        const d = new Date(base), date = d.getDate();
        d.setDate(1);
        d.setMonth(d.getMonth() + months);
        // 31 Ocak + 1 ay = 28 Şubat (Mart'a taşmasın)
        d.setDate(Math.min(date, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
        d.setDate(d.getDate() + days);
        return isoDay(d);
    }

    const options = (list, chosen) => list.map(x => `<option value="${x.key}" ${x.key === chosen ? "selected" : ""}>${escapeHtml(x.name)}</option>`).join("");
    const form = (title, html, confirm, more) => Swal.fire({
        title, html: `<div class="pn-period">${html}</div>`, showCancelButton: true, confirmButtonText: confirm, cancelButtonText: "Vazgeç", confirmButtonColor: "#4a154b", ...more
    });
    const invalid = message => { Swal.showValidationMessage(message); return false; };

    function addPayment() {
        const plans = options([{ key: "", name: "Seçilmedi" }, ...company.plans], company.planKey || "");
        form("Ödeme ekle", `
            <div class="pn-two">
                <div><label class="form-label" for="pyAmount">Tutar (₺)</label><input type="number" class="form-control" id="pyAmount" min="0.01" step="0.01" inputmode="decimal"></div>
                <div><label class="form-label" for="pyDate">Ödeme günü</label><input type="date" class="form-control" id="pyDate" max="${isoDay(new Date())}" value="${isoDay(new Date())}"></div>
                <div><label class="form-label" for="pyMethod">Ödeme yolu</label><select class="form-select" id="pyMethod">${options(company.methods)}</select></div>
                <div><label class="form-label" for="pyPlan">Paket</label><select class="form-select" id="pyPlan">${plans}</select></div>
            </div>
            <label class="form-label" for="pyUsage">Kullanım süresi</label>
            <select class="form-select" id="pyUsage">
                <option value="${plusDate(0, 1)}">1 ay uzat (${day(plusDate(0, 1))})</option>
                <option value="${plusDate(0, 12)}">1 yıl uzat (${day(plusDate(0, 12))})</option>
                <option value="" ${company.state === "suresiz" ? "selected" : ""}>Değiştirme</option>
            </select>
            <label class="form-label" for="pyNote">Açıklama (isteğe bağlı)</label>
            <input type="text" class="form-control" id="pyNote" maxlength="300">`, "Kaydet", {
            preConfirm: () => {
                if (!(Number($("#pyAmount").val()) > 0)) return invalid("Ödenen tutarı yazın.");
                if (!$("#pyDate").val()) return invalid("Ödeme gününü seçin.");
                return {
                    amount: $("#pyAmount").val(), paidDate: $("#pyDate").val(), method: $("#pyMethod").val(), planKey: $("#pyPlan").val(),
                    until: $("#pyUsage").val(), note: $("#pyNote").val()
                };
            }
        }).then(r => { if (r.isConfirmed) send("/Panel/AddPayment", { companyId: id, ...r.value }); });
    }

    function editPlan() {
        form("Paket", `<label class="form-label" for="pnPlanKey">İşletmenin paketi</label>
            <select class="form-select" id="pnPlanKey">${options([{ key: "", name: "Seçilmedi" }, ...company.plans], company.planKey || "")}</select>
            <p class="text-muted small mt-2 mb-0">Bu yalnız sizin için bir bilgidir, işletmenin ekranlarını açıp kapatmaz.</p>`, "Kaydet", { preConfirm: () => ({ planKey: $("#pnPlanKey").val() }) })
            .then(r => { if (r.isConfirmed) send("/Panel/SetPlan", { companyId: id, ...r.value }); });
    }

    function addNote() {
        form("Not ekle", `<label class="form-label" for="pnNoteText">Not</label>
            <textarea class="form-control" id="pnNoteText" rows="4" maxlength="1000" placeholder="Örneğin: Aradım, yazıcı alacak."></textarea>
            <label class="form-label" for="pnNoteDay">Hatırlatma günü (isteğe bağlı)</label>
            <input type="date" class="form-control" id="pnNoteDay" min="${isoDay(new Date())}">`, "Ekle", {
            preConfirm: () => $("#pnNoteText").val().trim() ? { text: $("#pnNoteText").val(), remindOn: $("#pnNoteDay").val() } : invalid("Notu yazın.")
        }).then(r => { if (r.isConfirmed) send("/Panel/AddNote", { companyId: id, ...r.value }); });
    }

    function deleteCompany() {
        form("İşletme kalıcı olarak silinsin mi?", `<p>Bütün verileri silinir ve <b>geri getirilemez</b>. Onaylamak için işletmenin adını yazın:</p>
            <p><b>${escapeHtml(company.name)}</b></p>
            <input type="text" class="form-control" id="pnDeleteName" autocomplete="off" aria-label="İşletmenin adı">`, "Kalıcı olarak sil", {
            icon: "warning", confirmButtonColor: "#c0392b",
            preConfirm: () => $("#pnDeleteName").val().trim() === company.name.trim() ? { name: $("#pnDeleteName").val() } : invalid("Ad aynı değil.")
        }).then(r => {
            if (r.isConfirmed) send("/Panel/DeleteCompany", { companyId: id, ...r.value }, res =>
                Swal.fire({ icon: "success", titleText: res.message, confirmButtonText: "Tamam", confirmButtonColor: "#4a154b" }).then(() => { location.href = "/Panel"; }));
        });
    }

    function editPeriod() {
        const plus = plusDate;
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
        $root.on("click", "#pnPay", addPayment);
        $root.on("click", "#pnPlan", editPlan);
        $root.on("click", "#pnAddNote", addNote);
        $root.on("click", "#pnDelete", deleteCompany);
        $root.on("click", "[data-note-done]", function () { send("/Panel/RemoveNote", { id: $(this).data("note-done"), keep: true }); });
        $root.on("click", "[data-note]", function () {
            const note = $(this).data("note");
            ask("Not silinsin mi?", "", "Sil", true).then(r => { if (r.isConfirmed) send("/Panel/RemoveNote", { id: note }); });
        });
        $root.on("click", "[data-payment]", function () {
            const p = company.payments.find(x => x.id === $(this).data("payment"));
            ask("Ödeme kaydı silinsin mi?", `${day(p.date)} · ${money(p.amount)}. Kullanım süresi değişmez; gerekirse ayrıca düzeltin.`, "Sil", true)
                .then(r => { if (r.isConfirmed) send("/Panel/DeletePayment", { id: p.id }); });
        });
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
