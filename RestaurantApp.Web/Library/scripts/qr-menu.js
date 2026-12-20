// MÜŞTERİ QR MENÜSÜ (Views/Menu/Index.cshtml)
// Restoran, QR koddaki adresten bulunur: /Menu/Index?tableId=5 veya /Menu/Index?companyId=1.
// Bütün veri tek istekte gelir (MenuController.GetMenuData). Ekranlar adresin # kısmına göre çizilir, böylece
// telefonun geri tuşu çalışır: (boş) açılış · #kategori/3 · #one-cikanlar · #urun/25 · #favoriler · #ara
(function () {
    "use strict";

    var DEFAULT_IMAGE = "/Content/images/default-food.png";
    var FAVORITES_KEY = "lzMenuFavorites";

    var ALLERGEN_ICONS = {
        "Gluten": ["wheat-awn", "#b8651b"], "Süt": ["cow", "#5f66b3"], "Yumurta": ["egg", "#a07a00"],
        "Sert kabuklu yemiş": ["tree", "#8a5a35"], "Yer fıstığı": ["seedling", "#96602c"], "Susam": ["braille", "#7d6a33"],
        "Soya": ["leaf", "#4e7c31"], "Hardal": ["jar", "#967100"], "Kereviz": ["carrot", "#3f7d4c"],
        "Balık": ["fish", "#2a73a5"], "Kabuklu deniz ürünü": ["shrimp", "#c04a5d"], "Yumuşakça": ["water", "#447489"],
        "Sülfit": ["wine-bottle", "#84456b"], "Acı bakla": ["spa", "#7a58a6"]
    };

    var data = null, products = {}, categories = [];
    var view = document.getElementById("view"), bar = document.getElementById("bar");
    var search = document.getElementById("search"), searchClear = document.getElementById("searchClear");
    var positions = {}, current = "", depth = 0;

    // ---------- Veri ----------

    function load() {
        var url = new URLSearchParams(location.search), query = new URLSearchParams();
        ["tableId", "companyId"].forEach(function (k) { if (url.get(k)) query.set(k, url.get(k)); });
        // Adreste restoran bilgisi yoksa (QR yerine adres elle açılmış) sunucuya gitmeye gerek yok
        if (!query.toString()) return showError("Menü bulunamadı. Lütfen masadaki QR kodu tekrar okutun.");

        fetch("/Menu/GetMenuData?" + query, { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (res) {
            if (!res.success) return showError(res.message);
            data = res.data;
            data.products.forEach(function (p) {
                products[p.productId] = p;
                if (!/[a-zçğıöşü0-9]/i.test(p.description || "")) p.description = "";   // "..." gibi boş açıklamalar
            });
            // Ürünü olmayan kategori gösterilmez
            categories = data.categories.filter(function (c) { return inCategory(c.categoryId).length; });
            document.title = data.restaurantName + " · Menü";
            bar.hidden = false;
            inspectLogo();
            render();
        }).catch(function () { showError("Menü şu an yüklenemedi. Lütfen biraz sonra tekrar deneyin."); });
    }

    function inCategory(id) { return data.products.filter(function (p) { return p.categoryId === id; }); }
    function popular() { return data.popularProductIds.map(function (id) { return products[id]; }).filter(Boolean); }
    function category(id) { return categories.filter(function (c) { return c.categoryId === id; })[0]; }

    // Kategoriyi temsil eden fotoğraf: listede satışta olan ilk fotoğraflı ürün
    function cover(list) {
        var withPhoto = list.filter(function (p) { return p.imageUrl !== DEFAULT_IMAGE; });
        var best = withPhoto.filter(function (p) { return p.isAvailable; })[0];
        return (best || withPhoto[0] || { imageUrl: DEFAULT_IMAGE }).imageUrl;
    }

    // Favoriler yalnızca müşterinin kendi telefonunda durur
    function favorites() {
        try { return JSON.parse(localStorage.getItem(FAVORITES_KEY)) || []; } catch (e) { return []; }
    }
    function toggleFavorite(id) {
        var list = favorites(), i = list.indexOf(id);
        if (i >= 0) list.splice(i, 1); else list.push(id);
        try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(list)); } catch (e) { /* depolama kapalı olabilir */ }
        return i < 0;
    }

    // ---------- Ekranlar ----------

    function render() {
        var route = location.hash.slice(1), parts = route.split("/"), id = Number(parts[1]);
        current = route;
        if (route !== "ara" && search.value) { search.value = ""; searchClear.hidden = true; }

        if (parts[0] === "kategori" && category(id)) renderList(category(id).categoryName, inCategory(id), id);
        else if (route === "one-cikanlar") renderList("Öne Çıkanlar", popular(), "pop");
        else if (parts[0] === "urun" && products[id]) renderProduct(products[id]);
        else if (route === "favoriler") renderPlain("Favorilerim", favorites().map(function (x) { return products[x]; }).filter(Boolean),
            "Beğendiğiniz ürünün sayfasında kalbe dokunun, burada toplansın.");
        else if (route === "ara") renderSearch();
        else { current = ""; renderHome(); }

        document.body.classList.toggle("is-home", current === "");
        document.querySelectorAll(".qm-tabs a").forEach(function (a) {
            a.classList.toggle("is-active", (a.getAttribute("href") === "#favoriler") === (current === "favoriler"));
        });
    }

    function renderHome() {
        var tiles = categories.map(function (c) { return tile("#kategori/" + c.categoryId, inCategory(c.categoryId), c.categoryName); });
        if (popular().length) tiles.push(tile("#one-cikanlar", popular(), "Öne Çıkanlar"));
        view.innerHTML =
            '<section class="qm-home"><img class="qm-home-bg" src="' + esc(cover(popular().length ? popular() : data.products)) + '" alt="">' +
            (data.logoUrl ? '<header class="has-logo">' + logo() + "<h1>" + esc(data.restaurantName) + "</h1>"
                : "<header><small>Hoş geldiniz</small><h1>" + esc(data.restaurantName) + '</h1><div class="qm-ornament"><i></i></div>') +
            (data.tableName ? '<p><i class="fa-solid fa-chair"></i>' + esc(data.tableName) + "</p>" : "") + "</header>" +
            (tiles.length ? '<div class="qm-tiles">' + tiles.join("") + "</div>" : '<p class="qm-home-empty">Menüde henüz ürün bulunmuyor.</p>') + "</section>";
    }

    // Restoranın kendi logosu (Admin > QR Menü); yüklenmediyse yalnız adı görünür
    function logo() {
        return data.logoUrl ? '<span class="qm-logo"><img src="' + esc(data.logoUrl) + '" alt=""></span>' : "";
    }

    // Logo kutusuz, doğrudan fotoğrafın üstünde durur. Okunmayacak olanlar için resme bakılıp sınıf seçilir:
    // is-solid: zemini dolu resim (köşeleri yuvarlanır), is-dark: saydam zeminli koyu yazı (açılışta beyaz zemin alır),
    // is-light: saydam zeminli açık yazı (iç sayfaların açık çubuğunda koyu zemin alır)
    function inspectLogo() {
        if (!data.logoUrl) return;
        var img = new Image();
        img.onload = function () {
            var kind = "is-solid";
            try {
                var n = 48, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
                canvas.width = canvas.height = n;
                ctx.drawImage(img, 0, 0, n, n);
                var px = ctx.getImageData(0, 0, n, n).data, filled = 0, light = 0;
                for (var i = 0; i < px.length; i += 4) {
                    if (px[i + 3] < 128) continue;
                    filled++;
                    light += (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
                }
                var share = filled / (n * n), tone = filled ? light / filled : 1;
                if (share < 0.97) kind = tone > 0.7 ? "is-light" : share < 0.6 && tone < 0.5 ? "is-dark" : "is-plain";
            } catch (e) { /* okunamazsa dolu resim sayılır */ }
            document.body.classList.add("logo-" + kind);
        };
        img.src = data.logoUrl;
    }

    function tile(href, list, text) {
        return '<a class="qm-tile" href="' + href + '"><img src="' + esc(cover(list)) + '" alt=""><span>' + esc(text) + "</span></a>";
    }

    function topBar(title, logoHtml) {
        return '<div class="qm-top"><button type="button" class="qm-back" data-back><i class="fa-solid fa-chevron-left"></i>Geri</button>' + "<b>" + esc(title) + "</b>" + (logoHtml || "") + "</div>";
    }

    function renderList(title, list, active) {
        var chips = categories.map(function (c) {
            return chip("#kategori/" + c.categoryId, inCategory(c.categoryId), c.categoryName, c.categoryId === active);
        });
        if (popular().length) chips.push(chip("#one-cikanlar", popular(), "Öne Çıkanlar", active === "pop"));
        view.innerHTML = topBar(data.restaurantName, logo()) + '<div class="qm-chips">' + chips.join("") + "</div>" +
            '<div class="qm-banner"><img src="' + esc(cover(list)) + '" alt=""><div><h1>' + esc(title) + "</h1><p>" + list.length + " ürün</p></div></div>" +
            '<div class="qm-list is-over">' + list.map(row).join("") + "</div>";
        var on = view.querySelector(".qm-chip.is-active");
        if (on) on.parentNode.scrollLeft = on.offsetLeft - (on.parentNode.clientWidth - on.offsetWidth) / 2;
    }

    // Kategoriler arasında geçiş geçmişe yazılmaz: geri tuşu doğrudan açılışa döner
    function chip(href, list, text, on) {
        return '<a class="qm-chip' + (on ? ' is-active" aria-current="true' : "") + '" href="' + href + '" data-replace><img src="' + esc(cover(list)) + '" alt="">' + esc(text) + "</a>";
    }

    function renderPlain(title, list, empty) {
        view.innerHTML = topBar(title) + (list.length ? '<div class="qm-list">' + list.map(row).join("") + "</div>"
            : '<p class="qm-empty"><i class="fa-solid fa-bowl-food"></i>' + esc(empty) + "</p>");
    }

    function renderSearch() {
        var text = search.value.trim(), key = searchKey(text);
        renderPlain("Arama", key ? data.products.filter(function (p) {
            return searchKey(p.productName + " " + (p.description || "")).indexOf(key) >= 0;
        }) : [], key ? "“" + text + "” için ürün bulunamadı." : "Aradığınız ürünün adını yazın.");
    }

    function row(p) {
        return '<a class="qm-row' + (p.isAvailable ? "" : " is-out") + '" href="#urun/' + p.productId + '">' + photo(p) +
            "<div><h2><span>" + esc(p.productName) + "</span><b>" + price(p.price) + "</b></h2>" +
            (p.description ? "<p>" + esc(p.description) + "</p>" : "") +
            '<div class="qm-marks">' + (p.isAvailable ? "" : '<span class="qm-out">Tükendi</span>') +
            (p.allergens || []).map(function (a) { return allergenIcon(a, true); }).join("") + "</div></div></a>";
    }

    function photo(p) {
        return '<img src="' + esc(p.imageUrl) + '" alt="' + esc(p.productName) + '" loading="lazy">';
    }

    function renderProduct(p) {
        var liked = favorites().indexOf(p.productId) >= 0;
        var similar = inCategory(p.categoryId).filter(function (x) { return x.productId !== p.productId && x.isAvailable; }).slice(0, 8);

        view.innerHTML =
            '<div class="qm-photo">' + photo(p) + '<div class="qm-actions">' +
            '<button type="button" class="qm-round" data-back aria-label="Geri"><i class="fa-solid fa-chevron-left"></i></button>' +
            (navigator.share ? '<button type="button" class="qm-round" data-share aria-label="Paylaş"><i class="fa-solid fa-share-nodes"></i></button>' : "") +
            '<button type="button" class="qm-round" data-favorite="' + p.productId + '" aria-label="Favori" aria-pressed="' + liked + '"><i class="fa-' +
            (liked ? "solid" : "regular") + ' fa-heart"></i></button></div></div>' +
            '<article class="qm-product"><a class="qm-crumb" href="#kategori/' + p.categoryId + '" data-replace>' + esc(category(p.categoryId).categoryName) + "</a>" +
            "<header><h1>" + esc(p.productName) + '</h1><span class="qm-price">' + price(p.price) + "</span></header>" +
            (p.isAvailable ? "" : '<span class="qm-out">Tükendi</span>') +
            (p.description ? '<p class="qm-desc">' + esc(p.description) + "</p>" : "") +
            // Alerjen, alkol ve domuz ürünü içeren malzemeler listede kalın yazılır (Etiketleme Kılavuzu 41.5)
            (p.ingredients.length ? "<section><h3>İçindekiler</h3><p>" + p.ingredients.map(ingredient).join(", ") + "</p></section>" : "") +
            // allergens: null = restoran henüz bilgi girmedi, boş = kontrol edildi ve yok
            "<section><h3>Alerjenler</h3>" + (p.allergens && p.allergens.length
                ? '<div class="qm-allergens">' + p.allergens.map(allergenTag).join("") + "</div>"
                : "<p>" + (p.allergens ? "Bilinen alerjen içermez." : "Bilgi için personelimize danışın.") + "</p>") + "</section></article>" +
            (similar.length ? '<section class="qm-similar"><h3>Benzer Ürünler</h3><div>' + similar.map(function (s) {
                return '<a href="#urun/' + s.productId + '">' + photo(s) + "<span>" + esc(s.productName) + "</span><b>" + price(s.price) + "</b></a>";
            }).join("") + "</div></section>" : "");
    }

    // "un (gluten)"; not adın içinde zaten geçiyorsa ("süt") tekrar yazılmaz
    function ingredient(i) {
        if (!i.notes.length) return esc(i.name);
        var extra = i.notes.filter(function (n) { return searchKey(i.name).indexOf(searchKey(n)) < 0; });
        return "<strong>" + esc(i.name + (extra.length ? " (" + extra.join(", ").toLocaleLowerCase("tr-TR") + ")" : "")) + "</strong>";
    }

    function allergenIcon(label, named) {
        var a = ALLERGEN_ICONS[label] || ["circle-exclamation", "#6b6475"];
        return '<i class="qm-al fa-solid fa-' + a[0] + '" style="--c:' + a[1] + '"' +
            (named ? ' role="img" title="' + esc(label) + '" aria-label="' + esc(label) + '"' : ' aria-hidden="true"') + "></i>";
    }
    function allergenTag(label) { return "<span>" + allergenIcon(label) + esc(label) + "</span>"; }

    function showError(message) {
        view.innerHTML = '<p class="qm-empty"><i class="fa-solid fa-bowl-food"></i>' + esc(message || "Menü yüklenemedi. Lütfen QR kodu tekrar okutun.") + "</p>";
    }

    // ---------- Gezinme ----------

    history.scrollRestoration = "manual";

    document.addEventListener("click", function (e) {
        var link = e.target.closest('a[href^="#"]'), heart = e.target.closest("[data-favorite]");
        if (link) {
            e.preventDefault();
            go(link.getAttribute("href"), link.hasAttribute("data-replace"));
        } else if (e.target.closest("[data-back]")) {
            if (depth > 0) history.back();
            else go(current.indexOf("urun/") === 0 ? "#kategori/" + products[Number(current.split("/")[1])].categoryId : "#", true);
        } else if (heart) {
            var on = toggleFavorite(Number(heart.dataset.favorite));
            heart.setAttribute("aria-pressed", on);
            heart.firstElementChild.className = "fa-" + (on ? "solid" : "regular") + " fa-heart";
        } else if (e.target.closest("[data-share]")) {
            navigator.share({ title: document.title, url: location.href }).catch(function () { /* vazgeçildi */ });
        }
    });

    function go(hash, replace) {
        if (!data || hash.slice(1) === current) { window.scrollTo(0, 0); return; }
        if (!replace) depth++;
        history[replace ? "replaceState" : "pushState"](null, "", location.pathname + location.search + (hash === "#" ? "" : hash));
        render();
        window.scrollTo(0, 0);
    }

    // Geri tuşu: önceki ekran kaldığı yerden açılır
    window.addEventListener("popstate", function () {
        if (!data) return;
        depth = Math.max(0, depth - 1);
        var y = positions[location.hash.slice(1)] || 0;
        render();
        window.scrollTo(0, y);
    });
    window.addEventListener("scroll", function () { positions[current] = window.scrollY; }, { passive: true });

    search.addEventListener("input", function () {
        searchClear.hidden = !search.value;
        if (current === "ara") { renderSearch(); window.scrollTo(0, 0); } else go("#ara");
    });
    searchClear.addEventListener("click", function () {
        search.value = "";
        search.dispatchEvent(new Event("input"));
        search.focus();
    });

    // Açılamayan fotoğrafın yerine varsayılan görsel gelir
    document.addEventListener("error", function (e) {
        if (e.target.tagName === "IMG" && e.target.getAttribute("src") !== DEFAULT_IMAGE) e.target.src = DEFAULT_IMAGE;
    }, true);

    var info = document.getElementById("info");
    document.getElementById("infoAllergens").innerHTML = Object.keys(ALLERGEN_ICONS).map(allergenTag).join("");
    document.getElementById("btnInfo").addEventListener("click", function () { info.showModal(); });
    document.getElementById("infoClose").addEventListener("click", function () { info.close(); });
    info.addEventListener("click", function (e) { if (e.target === info) info.close(); });

    // ---------- Yardımcılar ----------

    function price(value) {
        return Number(value || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
    }

    // Türkçe büyük/küçük harf ve noktalı/noktasız i farkı aramayı etkilemesin
    function searchKey(text) {
        return (text || "").toLocaleLowerCase("tr-TR").replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }

    // Tırnaklar da kaçırılır: metin hem içerikte hem öznitelikte (alt="…") güvenle kullanılabilir
    function esc(text) {
        return String(text == null ? "" : text)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    load();
})();
