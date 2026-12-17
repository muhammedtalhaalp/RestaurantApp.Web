// Duyuru şeridi ve "destek cevabı geldi" işareti (_Layout, #lzNotices'in hemen altında; sayfa çizilirken çalışır, jQuery beklemez).
// İlk veri sayfayla gelir; açık kalan ekranlar 5 dakikada bir /Support/GetStatus'tan tazeler.
(function () {
    const box = document.getElementById("lzNotices"), KEY = "lzHiddenNotices";
    if (!box) return;
    let last = JSON.parse(box.dataset.state);

    const hidden = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };

    function draw() {
        box.textContent = "";
        last.items.filter(x => !hidden().includes(x.id)).forEach(x => {
            const bar = document.createElement("div");
            bar.className = "lz-trial-bar lz-notice";
            bar.setAttribute("role", "status");
            bar.innerHTML = '<i class="fa-solid fa-bullhorn"></i><span></span><button type="button" aria-label="Duyuruyu gizle" title="Gizle"><i class="fa-solid fa-xmark"></i></button>';
            bar.querySelector("span").textContent = x.text;
            bar.querySelector("button").onclick = () => {
                localStorage.setItem(KEY, JSON.stringify(hidden().concat(x.id).slice(-50)));
                draw();
            };
            box.appendChild(bar);
        });
        document.querySelectorAll(".lz-unread").forEach(el => { el.hidden = !last.unread; });
    }

    draw();
    setInterval(() => {
        fetch("/Support/GetStatus", { headers: { "X-Requested-With": "XMLHttpRequest" }, cache: "no-store" })
            .then(r => r.json()).then(state => { if (state.items) { last = state; draw(); } }).catch(() => { });
    }, 300000);
})();
