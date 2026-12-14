// Tanıtım sayfası: kaydırınca koyulaşan üst menü, telefonda açılır menü, görünür olunca beliren bölümler
// ve görsel efektler (başlıkta değişen kelime, canlı uygulama görseli, eğilen görsel, rakam bandı,
// kart ışığı, canlı kamera kutusu, dolan adım çizgisi).
// "Hareketi azalt" tercihinde efektler çalışmaz; sayfa durağan hâliyle kalır.
(function () {
    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var finePointer = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var hasIO = "IntersectionObserver" in window;

    // ---------- Üst menü ----------
    var nav = document.getElementById("lpNav");
    var links = document.getElementById("lpLinks");
    var menuBtn = document.getElementById("lpMenuBtn");

    function onScroll() { nav.classList.toggle("is-scrolled", window.scrollY > 8); }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    if (menuBtn) {
        menuBtn.addEventListener("click", function () {
            var open = links.classList.toggle("is-open");
            menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
            menuBtn.innerHTML = open ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
        });
        links.addEventListener("click", function (e) {
            if (e.target.closest("a")) {
                links.classList.remove("is-open");
                menuBtn.setAttribute("aria-expanded", "false");
                menuBtn.innerHTML = '<i class="fa-solid fa-bars"></i>';
            }
        });
    }

    // ---------- Görünür olunca beliren içerik ----------
    var items = document.querySelectorAll(".lp-reveal");
    if (!hasIO) {
        items.forEach(function (el) { el.classList.add("is-visible"); });
    } else {
        var revealObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                var el = entry.target;
                // Aynı sıradaki kartlar art arda belirsin
                var index = Array.prototype.indexOf.call(el.parentNode.children, el);
                el.style.transitionDelay = Math.min(index, 7) * 70 + "ms";
                el.classList.add("is-visible");
                // Gecikme yalnızca belirirken; sonra kartın üzerine gelince oluşan geçişleri geciktirmesin
                setTimeout(function () { el.style.transitionDelay = ""; }, 1200);
                revealObserver.unobserve(el);
            });
        }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
        items.forEach(function (el) { revealObserver.observe(el); });
    }

    var steps = document.getElementById("lpSteps");
    if (reduceMotion) {
        if (steps) steps.classList.add("no-track");
        return;
    }

    // ---------- Yardımcılar ----------
    function fmt(n) { return Math.round(n).toLocaleString("tr-TR") + " ₺"; }
    function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

    function restartAnim(el, cls) {
        el.classList.remove(cls);
        void el.offsetWidth;   // animasyon baştan başlasın
        el.classList.add(cls);
    }

    // Bir öğe ekrandayken ve sekme açıkken belli aralıklarla çalışan döngü
    function visibleLoop(el, intervalMs, tick) {
        var visible = !hasIO, timer = null;
        function start() { if (!timer && visible && !document.hidden) timer = setInterval(tick, intervalMs); }
        function stop() { clearInterval(timer); timer = null; }
        if (hasIO) {
            new IntersectionObserver(function (entries) {
                visible = entries[0].isIntersecting;
                visible ? start() : stop();
            }, { threshold: 0.15 }).observe(el);
        }
        document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
        start();
    }

    // Sayıyı yumuşakça artırır/azaltır
    function tween(from, to, ms, onStep, onDone) {
        var t0 = performance.now();
        function frame(now) {
            var k = Math.min(1, (now - t0) / ms);
            var eased = 1 - Math.pow(1 - k, 3);
            onStep(from + (to - from) * eased);
            if (k < 1) requestAnimationFrame(frame); else if (onDone) onDone();
        }
        requestAnimationFrame(frame);
    }

    // ---------- Başlıkta değişen kelime ----------
    var rotator = document.querySelector(".lp-rotator");
    if (rotator) {
        var words = rotator.children, current = 0;
        visibleLoop(rotator, 2800, function () {
            var old = words[current];
            current = (current + 1) % words.length;
            old.classList.remove("is-active");
            old.classList.add("is-leaving");
            words[current].classList.remove("is-leaving");
            words[current].classList.add("is-active");
            setTimeout(function () { old.classList.remove("is-leaving"); }, 600);
        });
    }

    // ---------- Canlı uygulama görseli ----------
    var mockTables = document.getElementById("lpMockTables");
    var ticket = document.getElementById("lpMockTicket");
    if (mockTables && ticket) {
        var rowsBox = ticket.querySelector(".rows");
        var totalEl = ticket.querySelector(".tot b");
        var payBtn = ticket.querySelector(".pay");
        var mainTable = mockTables.querySelector('[data-main="1"]');
        var otherTables = Array.prototype.filter.call(mockTables.children, function (t) { return t !== mainTable; });
        var floatKitchen = document.getElementById("lpFloatKitchen");
        var floatReady = document.getElementById("lpFloatReady");
        var floatCourier = document.getElementById("lpFloatCourier");
        var menu = [["2× Izgara Köfte", 640], ["1× Mercimek Çorbası", 120], ["2× Ayran", 90], ["1× Künefe", 395]];

        // Satırlar eklenirken görsel uzayıp sayfayı kaydırmasın: tam adisyonun yüksekliği baştan ayrılır
        rowsBox.style.minHeight = rowsBox.offsetHeight + "px";

        var step = 0, shown = 0, total = 1245, courierNo = 128;

        function setTable(t, state, text) {
            t.classList.remove("is-busy", "is-ready");
            if (state) t.classList.add(state);
            t.querySelector("small").textContent = text;
            restartAnim(t, "is-flash");
        }

        function ping(el) { if (el) restartAnim(el, "is-ping"); }

        function setTotal(to) {
            var from = total;
            total = to;
            tween(from, to, 500, function (v) { totalEl.textContent = fmt(v); });
        }

        // Ana masa (M1): adisyon satır satır dolar, ödenir, masa boşalır, yeniden başlar.
        // Bir sahne adımı her ~1,5 sn'de bir ilerler.
        function scene() {
            if (step === 0) {                      // ödeme
                payBtn.classList.add("is-press");
                totalEl.classList.add("is-paid");
                totalEl.textContent = "Ödendi ✓";
                setTimeout(function () { payBtn.classList.remove("is-press"); }, 400);
            } else if (step === 1) {               // masa boşaldı, adisyon temizlendi
                setTable(mainTable, null, "Boş");
                rowsBox.innerHTML = "";
                shown = 0;
                total = 0;
                totalEl.classList.remove("is-paid");
                totalEl.textContent = fmt(0);
            } else if (step >= 2 && step <= 5) {   // yeni sipariş, ürünler tek tek
                var item = menu[shown++];
                var row = document.createElement("div");
                row.className = "r is-new";
                row.innerHTML = "<span></span><b></b>";
                row.firstChild.textContent = item[0];
                row.lastChild.textContent = fmt(item[1]);
                rowsBox.appendChild(row);
                setTotal(total + item[1]);
                setTable(mainTable, "is-busy", fmt(total));
                if (shown === 2) {
                    floatKitchen.querySelector("small").textContent = "Masa 1 · 2 ürün";
                    ping(floatKitchen);
                }
            }
            // 6-8: bekleme (dolu adisyon bir süre görünsün)
            step = (step + 1) % 9;
        }

        // Diğer masalar ara ara dolup boşalır; hazır olan masa garsona bildirimi tetikler
        function ambient() {
            var t = pick(otherTables);
            if (t.classList.contains("is-ready")) {
                setTable(t, "is-busy", fmt(pick([215, 380, 540, 760, 925])));
            } else if (t.classList.contains("is-busy")) {
                if (Math.random() < 0.5) {
                    setTable(t, "is-ready", "Hazır");
                    floatReady.querySelector("small").textContent = t.querySelector("b").textContent + " · garsona bildirim gitti";
                    ping(floatReady);
                } else {
                    setTable(t, null, "Boş");
                }
            } else {
                setTable(t, "is-busy", fmt(pick([120, 215, 380, 460, 610])));
            }
        }

        var visual = document.getElementById("lpHeroVisual");
        visibleLoop(visual, 1500, scene);
        visibleLoop(visual, 2600, ambient);
        visibleLoop(visual, 7000, function () {
            courierNo++;
            floatCourier.querySelector("small").textContent = "Paket #" + courierNo;
            ping(floatCourier);
        });
    }

    // ---------- Fareyle eğilen görsel (yalnız fare olan geniş ekranlarda) ----------
    var mock = document.getElementById("lpMock");
    var heroVisual = document.getElementById("lpHeroVisual");
    if (mock && heroVisual && finePointer) {
        var raf = null, lastEvent = null;
        heroVisual.addEventListener("pointermove", function (e) {
            if (window.innerWidth <= 900) return;
            lastEvent = e;
            if (raf) return;
            raf = requestAnimationFrame(function () {
                raf = null;
                var r = mock.getBoundingClientRect();
                var x = (lastEvent.clientX - r.left) / r.width;    // 0..1
                var y = (lastEvent.clientY - r.top) / r.height;
                x = Math.max(0, Math.min(1, x));
                y = Math.max(0, Math.min(1, y));
                mock.classList.add("is-tilting");
                mock.style.setProperty("--ry", ((x - 0.5) * 12).toFixed(2) + "deg");
                mock.style.setProperty("--rx", ((0.5 - y) * 9).toFixed(2) + "deg");
                mock.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
                mock.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
            });
        });
        heroVisual.addEventListener("pointerleave", function () {
            mock.classList.remove("is-tilting");
            mock.style.setProperty("--ry", "0deg");
            mock.style.setProperty("--rx", "0deg");
        });
    }

    // ---------- Rakam bandı: görününce sayarak artar ----------
    var counters = document.querySelectorAll(".lp-stats [data-count]");
    if (counters.length && hasIO) {
        var countObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                var el = entry.target, target = parseInt(el.getAttribute("data-count"), 10) || 0;
                countObserver.unobserve(el);
                tween(0, target, 1300, function (v) { el.textContent = Math.round(v); });
            });
        }, { threshold: 0.6 });
        counters.forEach(function (el) { countObserver.observe(el); });
    }

    // ---------- Özellik kartlarında imleci izleyen ışık ----------
    if (finePointer) {
        document.querySelectorAll(".lp-feature").forEach(function (card) {
            card.addEventListener("pointermove", function (e) {
                var r = card.getBoundingClientRect();
                card.style.setProperty("--mx", (e.clientX - r.left) + "px");
                card.style.setProperty("--my", (e.clientY - r.top) + "px");
            });
        });
    }

    // ---------- Canlı kamera kutusu ----------
    var cam = document.getElementById("lpCam");
    if (cam) {
        var zones = cam.querySelectorAll(".lp-cam-grid .z");
        var alertBox = cam.querySelector(".lp-cam-alert");
        var alertText = alertBox.querySelector("span");
        var CAM_STATE = { B: [null, "Boş"], D: ["is-busy", "Dolu"], T: ["is-clear", "Toplanacak"] };
        // Gerçekçi bir akış: masalar dolar, kalkar, toplanır; sistemle çelişen durumda uyarı çıkar
        var camScenes = [
            { z: "DBTD", alert: "M4: müşteri oturdu, sipariş açılmadı" },
            { z: "DBBD", alert: null },
            { z: "DDBD", alert: "M2: müşteri oturdu, sipariş açılmadı" },
            { z: "TDBD", alert: "M1: masa toplanacak" },
            { z: "BDBD", alert: null },
            { z: "BDDT", alert: "M4: masa toplanacak" },
            { z: "BDDB", alert: null },
            { z: "DDDB", alert: "M1: müşteri oturdu, sipariş açılmadı" },
            { z: "DBDB", alert: null },
            { z: "DBTD", alert: "M4: müşteri oturdu, sipariş açılmadı" }
        ];
        var camIndex = 0;

        visibleLoop(cam, 2600, function () {
            camIndex = (camIndex + 1) % camScenes.length;
            var s = camScenes[camIndex];
            Array.prototype.forEach.call(zones, function (z, i) {
                var st = CAM_STATE[s.z[i]];
                var small = z.querySelector("small");
                if (small.textContent === st[1]) return;
                z.classList.remove("is-busy", "is-clear");
                if (st[0]) z.classList.add(st[0]);
                small.textContent = st[1];
                restartAnim(z, "is-detect");
            });
            // Uyarı kutusunun yeri hep ayrılı kalır; yalnızca görünürlüğü değişir (sayfa kaymaz)
            if (s.alert) {
                alertBox.classList.add("is-hidden");
                setTimeout(function () {
                    alertText.textContent = s.alert;
                    alertBox.classList.remove("is-hidden");
                }, 350);
            } else {
                alertBox.classList.add("is-hidden");
            }
        });
    }

    // ---------- Maliyet kartı: gramaj ya da fiyat değişince maliyet ve önerilen fiyat yeniden hesaplanır ----------
    // Hesap uygulamadaki ile aynı: malzeme + gider payı, %25 kâr, %10 KDV, 5 ₺'ye yukarı yuvarlama.
    var costCard = document.getElementById("lpCost");
    if (costCard) {
        var kasarLine = costCard.querySelector('[data-line="kasar"]');
        var sucukLine = costCard.querySelector('[data-line="sucuk"]');
        var fullEl = document.getElementById("lpCostFull");
        var priceEl = document.getElementById("lpCostPrice");
        var profitEl = document.getElementById("lpCostProfit");
        var noteEl = document.getElementById("lpCostNote");
        var noteText = noteEl.querySelector("span");
        var MENU_PRICE = 250, FIXED = 15 + 12, OVERHEAD = 40;

        var costScenes = [
            { kasarPrice: 450, sucukGr: 110, note: null },
            { kasarPrice: 450, sucukGr: 150, changed: sucukLine, note: "Sucuk 150 g oldu, fiyat yeniden hesaplandı" },
            { kasarPrice: 450, sucukGr: 110, note: null },
            { kasarPrice: 520, sucukGr: 110, changed: kasarLine, note: "Kaşar zamlandı, maliyet yeniden hesaplandı" }
        ];
        var costState = { full: 178, price: 245 };
        var costIndex = 0;

        function costOf(s) {
            var full = 100 / 1000 * s.kasarPrice + s.sucukGr / 1000 * 600 + FIXED + OVERHEAD;
            var gross = full * 1.25 * 1.10;
            return { full: full, price: Math.ceil(gross / 5) * 5, kasar: 100 / 1000 * s.kasarPrice, sucuk: s.sucukGr / 1000 * 600 };
        }

        visibleLoop(costCard, 3200, function () {
            costIndex = (costIndex + 1) % costScenes.length;
            var s = costScenes[costIndex];
            var c = costOf(s);

            [kasarLine, sucukLine].forEach(function (li) { li.classList.toggle("is-changed", li === s.changed); });
            kasarLine.querySelector("[data-unit]").textContent = s.kasarPrice;
            kasarLine.querySelector("[data-cost]").textContent = fmt(c.kasar);
            sucukLine.querySelector("[data-qty]").textContent = s.sucukGr + " g · 600 ₺/kg";
            sucukLine.querySelector("[data-cost]").textContent = fmt(c.sucuk);

            tween(costState.full, c.full, 700, function (v) { fullEl.textContent = fmt(v); });
            tween(costState.price, c.price, 700, function (v) { priceEl.textContent = fmt(v); });
            costState = { full: c.full, price: c.price };

            var profit = MENU_PRICE / 1.10 - c.full;
            profitEl.textContent = "porsiyon kârı +" + fmt(profit);
            profitEl.classList.toggle("is-low", profit < 35);

            if (s.note) {
                noteText.textContent = s.note;
                noteEl.classList.remove("is-hidden");
            } else {
                noteEl.classList.add("is-hidden");
            }
        });
    }

    // ---------- Kaydırdıkça dolan adım çizgisi ----------
    if (steps) {
        var track = steps.querySelector(".lp-steps-track");
        var stepItems = Array.prototype.filter.call(steps.children, function (li) { return li !== track; });
        var badges = stepItems.map(function (li) { return li.querySelector(".n"); });

        // Çizgi ilk ve son adımın numara kutularının ortasını birleştirir (yatay ya da alt alta dizilişte)
        function layoutTrack() {
            var base = steps.getBoundingClientRect();
            var a = badges[0].getBoundingClientRect(), b = badges[badges.length - 1].getBoundingClientRect();
            var ax = a.left + a.width / 2 - base.left, ay = a.top + a.height / 2 - base.top;
            var bx = b.left + b.width / 2 - base.left, by = b.top + b.height / 2 - base.top;
            // Alt alta dizilişte (telefon) çizgi metnin üstünden geçerdi: çizilmez, numaralar yine sırayla yanar
            var vertical = Math.abs(by - ay) > Math.abs(bx - ax);
            if (!vertical) {
                track.style.cssText = "left:" + ax + "px;top:" + (ay - 1) + "px;height:2px;width:" + (bx - ax) + "px";
            }
            track.classList.toggle("is-ready", !vertical);
            updateTrack();
        }

        function updateTrack() {
            var r = steps.getBoundingClientRect(), vh = window.innerHeight;
            // Bölüm ekranın alt kısmına girince dolmaya başlar, ortasına gelince tamamlanır
            var p = (vh * 0.85 - r.top) / (vh * 0.85 - vh * 0.35 + r.height * 0.3);
            p = Math.max(0, Math.min(1, p));
            track.style.setProperty("--p", p.toFixed(3));
            stepItems.forEach(function (li, i) {
                li.classList.toggle("is-lit", p > 0 && p >= i / Math.max(1, stepItems.length - 1) - 0.001);
            });
        }

        var trackRaf = null;
        window.addEventListener("scroll", function () {
            if (trackRaf) return;
            trackRaf = requestAnimationFrame(function () { trackRaf = null; updateTrack(); });
        }, { passive: true });
        window.addEventListener("resize", layoutTrack);
        // Kartlar belirirken aşağıdan kayarak gelir; yerlerine oturunca çizgi yeniden hizalanır
        stepItems.forEach(function (li) {
            li.addEventListener("transitionend", function (e) { if (e.target === li && e.propertyName === "transform") layoutTrack(); });
        });
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutTrack);
        layoutTrack();
    }

    // =====================================================================
    // Kaydırmaya bağlı sahneler. Hepsi tek bir kaydırma dinleyicisinden, kare başına bir kez güncellenir.
    // =====================================================================
    var scrollJobs = [];
    var jobsRaf = null;
    function runJobs() { jobsRaf = null; scrollJobs.forEach(function (fn) { fn(); }); }
    function requestJobs() { if (!jobsRaf) jobsRaf = requestAnimationFrame(runJobs); }
    window.addEventListener("scroll", requestJobs, { passive: true });
    window.addEventListener("resize", requestJobs);

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    // Yapışkan bölümün ilerlemesi: 0 = bölüm tepede, 1 = sahne bitti
    function pinProgress(el) {
        var r = el.getBoundingClientRect(), len = r.height - window.innerHeight;
        return len > 0 ? clamp01(-r.top / len) : 0;
    }
    function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

    // ---------- Üstte kaydırma ilerleme çizgisi ----------
    var progressBar = document.getElementById("lpProgress");
    if (progressBar) {
        scrollJobs.push(function () {
            var max = document.documentElement.scrollHeight - window.innerHeight;
            progressBar.style.transform = "scaleX(" + (max > 0 ? clamp01(window.scrollY / max) : 0).toFixed(4) + ")";
        });
    }

    // ---------- Açılış: kapak kalkınca başlık kaybolur, alttaki yazı belirir (3D kısım landing-3d.js'te) ----------
    var intro = document.getElementById("lpIntro");
    if (intro && getComputedStyle(intro).display !== "none") {
        scrollJobs.push(function () {
            var p = pinProgress(intro);
            intro.style.setProperty("--p", p.toFixed(4));
            intro.style.setProperty("--k", easeInOut(clamp01((p - 0.32) / 0.45)).toFixed(4));
            intro.classList.toggle("is-open", p > 0.62);
        });
    }

    // ---------- Bir siparişin yolculuğu ----------
    var journey = document.getElementById("lpJourney");
    if (journey) {
        var jSteps = journey.querySelectorAll(".lp-journey-steps li");
        var jScreens = journey.querySelectorAll(".lp-js-screen");
        var jChip = document.getElementById("lpJourneyChip");
        var jLine = journey.querySelector(".lp-journey-line span");
        var chipTexts = ["Sipariş alındı", "Mutfakta hazırlanıyor", "Hazır, garsona haber gitti", "Ödendi", "Gün sonu raporunda"];
        var jLast = -1;

        scrollJobs.push(function () {
            var p = pinProgress(journey), n = jScreens.length;
            var pos = Math.min(n - 0.0001, p * n), idx = Math.floor(pos), k = pos - idx;
            jLine.style.transform = "scaleY(" + p.toFixed(4) + ")";

            if (idx !== jLast) {
                jLast = idx;
                jSteps.forEach(function (li, i) {
                    li.classList.toggle("is-active", i === idx);
                    li.classList.toggle("is-done", i < idx);
                });
                jScreens.forEach(function (sc, i) {
                    sc.classList.toggle("is-active", i === idx);
                    sc.classList.toggle("is-past", i < idx);
                });
                jChip.textContent = chipTexts[idx];
                restartAnim(jChip.parentNode, "is-ping");
            }
            // Ekrandaki parçalar sahnenin kendi ilerlemesine göre sırayla belirir; geçmiş ekranlar tam kalır
            jScreens.forEach(function (sc, i) {
                var local = i < idx ? 1 : i > idx ? 0 : k;
                sc.querySelectorAll("[data-at]").forEach(function (el) {
                    el.classList.toggle("is-on", local >= parseFloat(el.getAttribute("data-at")));
                });
            });
        });
    }

    // ---------- Dönen cihaz üçlüsü: bölüm ekrandan geçerken döner, fareye de hafifçe uyar ----------
    var devices = document.getElementById("lpDevices");
    if (devices) {
        var devMouse = { x: 0, y: 0 };
        var applyDevices = function () {
            var r = devices.getBoundingClientRect(), vh = window.innerHeight;
            var q = clamp01((vh - r.top) / (vh + r.height));       // 0: alttan giriyor, 1: üstten çıkıyor
            devices.style.setProperty("--ry", ((0.5 - q) * 44 + devMouse.x * 10).toFixed(2) + "deg");
            devices.style.setProperty("--rx", (12 - q * 10 - devMouse.y * 6).toFixed(2) + "deg");
            devices.style.setProperty("--q", q.toFixed(3));
        };
        scrollJobs.push(applyDevices);
        if (finePointer) {
            devices.addEventListener("pointermove", function (e) {
                var r = devices.getBoundingClientRect();
                devMouse.x = (e.clientX - r.left) / r.width - 0.5;
                devMouse.y = (e.clientY - r.top) / r.height - 0.5;
                requestJobs();
            });
            devices.addEventListener("pointerleave", function () { devMouse.x = devMouse.y = 0; requestJobs(); });
        }
    }

    requestJobs();

    // ---------- Başlıklar kelime kelime aşağıdan yükselir ----------
    document.querySelectorAll("main h2").forEach(function (h) {
        if (h.children.length || !h.closest(".lp-reveal") || h.closest(".lp-intro")) return;
        var words = h.textContent.trim().split(/\s+/);
        h.setAttribute("aria-label", words.join(" "));
        h.textContent = "";
        words.forEach(function (w, i) {
            var outer = document.createElement("span"), inner = document.createElement("span");
            outer.className = "lp-w";
            outer.setAttribute("aria-hidden", "true");
            inner.textContent = w;
            inner.style.transitionDelay = (120 + i * 55) + "ms";
            outer.appendChild(inner);
            h.appendChild(outer);
            if (i < words.length - 1) h.appendChild(document.createTextNode(" "));
        });
        h.classList.add("lp-split");
    });

    // ---------- Yumuşak kaydırma (yalnız fareli ekranlarda; dokunmatikte telefonun kendi kaydırması kalır) ----------
    if (finePointer) {
        var lenisScript = document.createElement("script");
        lenisScript.src = "https://cdn.jsdelivr.net/npm/lenis@1.3.30/dist/lenis.min.js";
        lenisScript.integrity = "sha384-z+kih++H4MusvnV4RVSUxpzFn/GVoeNl+dnM4RUkmy8lIBvvB4E1q9sINYhS9Bcj";
        lenisScript.crossOrigin = "anonymous";
        lenisScript.async = true;
        lenisScript.onload = function () {
            if (!window.Lenis) return;
            window.lpLenis = new window.Lenis({ autoRaf: true, lerp: 0.1, anchors: { offset: -84 } });
        };
        document.head.appendChild(lenisScript);
    }
})();
