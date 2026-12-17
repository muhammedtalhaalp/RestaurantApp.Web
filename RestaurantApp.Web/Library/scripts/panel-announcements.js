// Yönetim paneli: duyurular (/Panel/Announcements)
(function () {
    const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const day = iso => new Date(iso + "T00:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
    const fail = message => $("#anRows").html(`<tr><td colspan="5" class="pn-empty">${escapeHtml(message)}</td></tr>`);

    function load() {
        $.ajax({ url: "/Panel/GetAnnouncements", cache: false }).done(res => {
            if (!res.success) return fail(res.message);
            const chosen = $("#anCompany").val();
            $("#anCompany").html('<option value="">Bütün işletmeler</option>' + res.companies.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("")).val(chosen || "");
            $("#anRows").html(res.data.map(a => `<tr class="${a.active ? "" : "is-off"}">
                <td class="pn-text">${escapeHtml(a.text)}</td>
                <td data-label="Kim görüyor">${a.company ? escapeHtml(a.company) : "Bütün işletmeler"}<small>${a.adminsOnly ? "yalnız yöneticiler" : "bütün çalışanlar"}</small></td>
                <td data-label="Yayın">${day(a.created)}</td>
                <td data-label="Son gün">${day(a.endsAt)}${a.active ? "" : "<small>bitti</small>"}</td>
                <td class="pn-actions"><button type="button" class="btn btn-sm btn-outline-danger" data-remove="${a.id}">${a.active ? "Kaldır" : "Sil"}</button></td>
            </tr>`).join("") || '<tr><td colspan="5" class="pn-empty">Henüz duyuru yok.</td></tr>');
        }).fail(() => fail("Sunucuya ulaşılamadı. Sayfayı yenileyin."));
    }

    function post(url, data, done) {
        $.post(url, data).done(res => {
            if (!res.success) return Swal.fire({ icon: "warning", text: res.message, confirmButtonText: "Tamam", confirmButtonColor: "#4a154b" });
            if (done) done();
            load();
            Swal.fire({ icon: "success", titleText: res.message, timer: 2000, showConfirmButton: false });
        }).fail(() => Swal.fire("Yapılamadı", "Sunucuya ulaşılamadı.", "error"));
    }

    $(function () {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        $("#anUntil").attr("min", isoDay(new Date())).val(isoDay(tomorrow));
        load();
        $("#anForm").on("submit", e => {
            e.preventDefault();
            post("/Panel/AddAnnouncement", {
                text: $("#anText").val(), companyId: $("#anCompany").val(), until: $("#anUntil").val(), adminsOnly: $("#anWho").val() === "yonetici"
            }, () => $("#anText").val(""));
        });
        $("#anRows").on("click", "[data-remove]", function () { post("/Panel/RemoveAnnouncement", { id: $(this).data("remove") }); });
    });
})();
