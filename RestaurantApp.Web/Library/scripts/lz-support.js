// Destek talepleri: işletme sayfası (/Support/Index) ve yönetim paneli (/Panel/Support) aynı ekranı kullanır.
// Kök: <div id="lzSupport" data-side="isletme|panel">. Panelde talep açılmaz; cevap yazılır ve talep kapatılır.
(function () {
    const $root = $("#lzSupport"), panel = $root.data("side") === "panel", base = panel ? "/Panel/" : "/Support/";
    const STATES = panel
        ? { bekliyor: "Cevap bekliyor", cevaplandi: "Cevaplandı", kapandi: "Kapandı" }
        : { bekliyor: "Gönderildi", cevaplandi: "Cevap geldi", kapandi: "Kapandı" };
    let tickets = [], openId = null, request = 0;

    const when = iso => new Date(iso).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    const badge = t => `<span class="sp-state is-${t.status}">${STATES[t.status]}</span>`;
    const person = t => escapeHtml([t.user, t.role].filter(Boolean).join(" · "));

    function renderList() {
        $("#spList").html(tickets.map(t => `<button type="button" class="sp-item ${t.id === openId ? "is-active" : ""}" data-id="${t.id}">
            <span class="sp-item-top"><b>${t.unread ? '<i class="sp-dot" title="Okunmadı"></i>' : ""}${escapeHtml(t.subject)}</b>${badge(t)}</span>
            <small>${panel ? escapeHtml(t.company) + " · " : ""}${person(t)} · ${when(t.updated)}</small>
        </button>`).join("") || `<p class="sp-empty">${panel ? "Henüz destek talebi yok." : "Henüz talebiniz yok. Bir sorun olursa “Yeni talep” düğmesinden yazın."}</p>`);
    }

    function load() {
        return $.ajax({ url: base + "GetTickets", cache: false }).done(res => {
            if (!res.success) return $("#spList").html(`<p class="sp-empty">${escapeHtml(res.message)}</p>`);
            tickets = res.data;
            renderList();
        }).fail(() => $("#spList").html('<p class="sp-empty">Sunucuya ulaşılamadı. Sayfayı yenileyin.</p>'));
    }

    const showBox = html => { $("#spBox").html(html); $root.toggleClass("is-open", !!html); };
    const back = '<button type="button" class="sp-back" id="spBack"><i class="fa-solid fa-arrow-left me-2"></i>Talepler</button>';

    function open(id, keepText) {
        const mine = ++request, draft = keepText ? $("#spText").val() : "";
        openId = id;
        const t = tickets.find(x => x.id === id);
        if (t) t.unread = false;
        renderList();
        if (!keepText) showBox(back + lzLoader("Talep açılıyor…"));
        $.ajax({ url: base + "GetTicket", data: { id }, cache: false }).done(res => {
            if (mine !== request) return;
            if (!res.success) return showBox(back + `<p class="sp-empty">${escapeHtml(res.message)}</p>`);
            const k = res.ticket;
            showBox(`${back}
                <div class="sp-head">
                    <div><h5>${escapeHtml(k.subject)}</h5>
                        <small>${panel ? `<a href="/Panel/Company/${k.companyId}">${escapeHtml(k.company)}</a> · ` : ""}${person(k)}</small></div>
                    ${badge(k)}
                </div>
                <div class="sp-thread" id="spThread">${res.messages.map(m => `<div class="sp-msg ${m.fromPanel === panel ? "is-mine" : ""}">
                    <small>${escapeHtml(m.author)} · ${when(m.date)}</small><p>${escapeHtml(m.text)}</p></div>`).join("")}</div>
                <form class="sp-form" id="spReply">
                    <textarea class="form-control" id="spText" rows="3" maxlength="2000" placeholder="${k.status === "kapandi" ? "Yazarsanız talep yeniden açılır" : "Mesajınızı yazın"}" aria-label="Mesaj"></textarea>
                    <div class="sp-buttons">
                        ${panel && k.status !== "kapandi" ? '<button type="button" class="btn btn-outline-purple" id="spClose">Talebi kapat</button>' : ""}
                        <button type="submit" class="btn btn-purple-main"><i class="fa-solid fa-paper-plane me-2"></i>Gönder</button>
                    </div>
                </form>`);
            $("#spText").val(draft);
            const box = document.getElementById("spThread");
            box.scrollTop = box.scrollHeight;
        }).fail(() => { if (mine === request) showBox(back + '<p class="sp-empty">Sunucuya ulaşılamadı.</p>'); });
    }

    function newTicket() {
        request++;
        openId = null;
        renderList();
        showBox(`${back}
            <form class="sp-form" id="spNew">
                <h5>Yeni talep</h5>
                <label class="form-label" for="spSubject">Konu</label>
                <input type="text" class="form-control" id="spSubject" maxlength="120" placeholder="Örneğin: Mutfak fişi çıkmıyor">
                <label class="form-label" for="spText">Ne oldu?</label>
                <textarea class="form-control" id="spText" rows="6" maxlength="2000" placeholder="Ne yaparken oldu, ekranda ne yazdı? Hata kodu gördüyseniz onu da yazın."></textarea>
                <div class="sp-buttons"><button type="submit" class="btn btn-purple-main"><i class="fa-solid fa-paper-plane me-2"></i>Gönder</button></div>
            </form>`);
        $("#spSubject").trigger("focus");
    }

    // Gönderilirken düğmeler kilitlenir; hata olursa yazılan metin yerinde kalır
    function send(url, data, done) {
        const $buttons = $("#spBox button").prop("disabled", true);
        const fail = message => { $buttons.prop("disabled", false); Swal.fire({ icon: "warning", text: message, confirmButtonText: "Tamam", confirmButtonColor: "#4a154b" }); };
        $.post(base + url, data).done(res => res.success ? done(res) : fail(res.message)).fail(() => fail("Sunucuya ulaşılamadı. Yazdığınız metin duruyor, yeniden deneyin."));
    }

    $(function () {
        $root.html('<div class="card sp-list" id="spList"></div><div class="card sp-box" id="spBox"></div>');
        $("#spList").html(lzLoader("Talepler yükleniyor…"));
        const wanted = Number(new URLSearchParams(location.search).get("id"));
        load().done(() => { if (tickets.some(t => t.id === wanted)) open(wanted); });

        $("#spNewButton").on("click", newTicket);
        $root.on("click", ".sp-item", function () { open($(this).data("id")); });
        $root.on("click", "#spBack", () => { request++; openId = null; showBox(""); renderList(); });
        $root.on("submit", "#spNew", e => {
            e.preventDefault();
            send("CreateTicket", { subject: $("#spSubject").val(), text: $("#spText").val() }, res => load().always(() => open(res.id)));
        });
        $root.on("submit", "#spReply", e => {
            e.preventDefault();
            const id = openId;
            send(panel ? "ReplyTicket" : "Reply", { id, text: $("#spText").val() }, () => load().always(() => open(id)));
        });
        $root.on("click", "#spClose", () => { const id = openId; send("CloseTicket", { id }, () => load().always(() => open(id))); });

        // Sayfa açık kalırsa yeni mesajlar kendiliğinden gelir; yazılmakta olan metne dokunulmaz
        setInterval(() => {
            if (document.hidden) return;
            const before = tickets.find(t => t.id === openId);
            load().done(() => {
                const now = tickets.find(t => t.id === openId);
                if (before && now && now.updated !== before.updated && !$("#spBox button").prop("disabled")) open(openId, true);
            });
        }, 30000);
    });
})();
