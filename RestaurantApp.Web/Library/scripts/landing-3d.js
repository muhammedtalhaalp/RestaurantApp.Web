// Tanıtım sayfasının iki 3D sahnesi (Three.js, CDN'den, yalnızca gerektiğinde yüklenir):
//  1) Açılış: logodaki servis kapağı. Kaydırdıkça kapak kalkar, altından ışık ve buhar çıkar.
//  2) Salon krokisi: kamera 3D salonun üstünde süzülür; masalar dolar, hazır olur, kamera uyarı verir.
// Sahneler yalnızca ekrandayken ve sekme açıkken çizilir. "Hareketi azalt" seçiliyse ya da tarayıcı
// 3D çizemiyorsa hiç yüklenmez (Index.cshtml başındaki lp-motion / lp-webgl sınıfları).
const root = document.documentElement;
const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.187.0/+esm";

if (root.classList.contains("lp-motion") && root.classList.contains("lp-webgl")) start();

async function start() {
    let THREE;
    try {
        THREE = await import(THREE_URL);
    } catch (e) {
        root.classList.add("lp-no3d");
        return;
    }
    try { initCloche(THREE); } catch (e) { console.warn("Kapak sahnesi açılamadı", e); root.classList.add("lp-no-cloche"); }
    try { initSalon(THREE); } catch (e) { console.warn("Salon sahnesi açılamadı", e); root.classList.add("lp-no3d"); }
}

// ---------- Ortak yardımcılar ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const range = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// Yapışkan (sticky) bölümün kaydırma ilerlemesi: 0 = bölüm ekranın tepesinde, 1 = sahne bitti
function progressOf(section) {
    const r = section.getBoundingClientRect();
    const len = r.height - window.innerHeight;
    return len > 0 ? clamp(-r.top / len, 0, 1) : 0;
}

// Yalnızca bölüm ekrandayken ve sekme açıkken her karede çalışır. frame(saniye, kareler arası süre)
function runWhenVisible(el, frame) {
    let visible = false, raf = 0, last = 0;
    const tick = t => {
        raf = requestAnimationFrame(tick);
        const now = t / 1000, dt = last ? Math.min(0.1, now - last) : 0.016;
        last = now;
        frame(now, dt);
    };
    const update = () => {
        const on = visible && !document.hidden;
        if (on && !raf) raf = requestAnimationFrame(tick);
        if (!on && raf) { cancelAnimationFrame(raf); raf = 0; last = 0; }
    };
    new IntersectionObserver(e => { visible = e[0].isIntersecting; update(); }, { rootMargin: "100px 0px" }).observe(el);
    document.addEventListener("visibilitychange", update);
}

function makeRenderer(THREE, canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    return renderer;
}

// Tuvalin boyutu değiştiyse çizim boyutunu ve kamera oranını günceller
function fitCanvas(renderer, camera, canvas, state) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === state.w && h === state.h)) return false;
    state.w = w; state.h = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    return true;
}

// Yumuşak, ortası parlak yuvarlak doku (ışık halkası, buhar)
function glowTexture(THREE, inner = "rgba(255,255,255,1)", size = 128) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.35, "rgba(255,255,255,0.45)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// Metal yüzeylerin yansıtacağı stüdyo ışıkları (beyaz şerit + mor paneller); dosya indirmeden üretilir
function studioEnvironment(THREE, renderer) {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30), new THREE.MeshBasicMaterial({ color: 0x2a1a30, side: THREE.BackSide })));
    const panel = (hex, power, w, h, x, y, z) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(power), side: THREE.DoubleSide }));
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        s.add(m);
    };
    panel(0xffffff, 5, 12, 1.6, 0, 9, 3);
    panel(0xffffff, 2.2, 4, 4, 7, 5, 8);
    panel(0xd9a6e3, 2.6, 5, 9, -10, 2, 4);
    panel(0xb06ab3, 2.2, 5, 9, 10, 1, -4);
    panel(0x7b2d7e, 1.6, 16, 3, 0, -6, -6);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(s, 0.035).texture;
    pmrem.dispose();
    return env;
}

// ======================================================================
// 1) AÇILIŞ: SERVİS KAPAĞI
// ======================================================================
function initCloche(THREE) {
    const section = document.getElementById("lpIntro");
    const canvas = document.getElementById("lpClocheCanvas");
    if (!section || !canvas || getComputedStyle(section).display === "none") return;

    const renderer = makeRenderer(THREE, canvas);
    const scene = new THREE.Scene();
    scene.environment = studioEnvironment(THREE, renderer);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

    const rig = new THREE.Group();          // fareyle hafifçe dönen bütün
    scene.add(rig);

    // Tabak
    const platePts = [[0, -0.08], [1.5, -0.08], [1.62, -0.02], [2.2, 0.1], [2.34, 0.13], [2.38, 0.1], [2.25, 0.03], [1.6, -0.1], [0, -0.1]]
        .map(p => new THREE.Vector2(p[0], p[1]));
    const plate = new THREE.Mesh(new THREE.LatheGeometry(platePts, 96),
        new THREE.MeshPhysicalMaterial({ color: 0x2a1530, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15 }));
    rig.add(plate);

    // Kapak (kubbe + kenar + sap + yaprak): hep birlikte kalkar
    // Kapağın kalkış yönü dünyaya göre sabit (hep geriye ve yukarı); dönen tabakla birlikte savrulmasın
    const lidHolder = new THREE.Group();
    scene.add(lidHolder);
    const lid = new THREE.Group();
    lidHolder.add(lid);
    const R = 1.62, H = 1.32, domePts = [new THREE.Vector2(R + 0.07, 0), new THREE.Vector2(R + 0.07, 0.07)];
    for (let i = 0; i <= 40; i++) {
        const t = (i / 40) * Math.PI / 2;
        domePts.push(new THREE.Vector2(Math.max(0.0001, R * Math.cos(t)), 0.07 + H * Math.sin(t)));
    }
    const metal = new THREE.MeshPhysicalMaterial({
        color: 0xf3eaf7, metalness: 1, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.1,
        side: THREE.DoubleSide, envMapIntensity: 1.9
    });
    lid.add(new THREE.Mesh(new THREE.LatheGeometry(domePts, 96), metal));
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.16, 24), metal);
    neck.position.y = 0.07 + H + 0.06;
    lid.add(neck);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.19, 32, 20), metal);
    knob.position.y = 0.07 + H + 0.24;
    knob.scale.y = 0.8;
    lid.add(knob);

    // Logodaki yaprak
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.26, 0.04, 0.34, 0.36);
    leafShape.quadraticCurveTo(0.04, 0.32, 0, 0);
    const leaf = new THREE.Mesh(
        new THREE.ExtrudeGeometry(leafShape, { depth: 0.025, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }),
        new THREE.MeshPhysicalMaterial({ color: 0xd9a6e3, emissive: 0xb06ab3, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.3, clearcoat: 1 }));
    leaf.position.set(0.05, 0.07 + H + 0.36, 0);
    leaf.rotation.set(0, -0.5, -0.35);
    lid.add(leaf);

    // Kapağın altından sızan ışık
    const glowTex = glowTexture(THREE);
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xf0c9f5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4 });
    const glow = new THREE.Sprite(glowMat);
    glow.position.y = 0.5;
    rig.add(glow);
    const underLight = new THREE.PointLight(0xe9b8f0, 0, 9, 1.6);
    underLight.position.y = 0.6;
    rig.add(underLight);

    // ---- Tabaktaki minik restoran: kapak kalkınca "servis edilen" şey restoranın kendisi ----
    const dio = new THREE.Group();
    rig.add(dio);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.46, 0.05, 72), new THREE.MeshStandardMaterial({ color: 0x1d1223, roughness: 0.6 }));
    base.position.y = -0.055;
    base.receiveShadow = true;
    dio.add(base);
    const diorama = buildDiorama(THREE, dio, glowTex);

    // Etiketler (HTML): minik restoranın parçalarının üstünde
    const tagBox = document.getElementById("lpIntroTags");
    const mkTag = (cls, html, obj, y, wideOnly) => {
        const el = document.createElement("div");
        el.className = "lp-salon-tag " + cls;
        el.innerHTML = html;                                // sabit, koddaki metin
        tagBox && tagBox.appendChild(el);
        return { el, obj, y, wideOnly };
    };
    const introTags = tagBox ? [
        mkTag("", "<i class='fa-solid fa-fire-burner'></i> Mutfak · 3 sipariş", diorama.kitchen, 0.5, true),
        mkTag("is-teal", "<i class='fa-solid fa-bell'></i> Masa 4 · Hazır", diorama.readyTable, 0.36),
        mkTag("", "<i class='fa-solid fa-cash-register'></i> Kasa · 18.450 ₺", diorama.kasa, 0.42, true)
    ] : [];
    const tagPos = new THREE.Vector3();

    // Buhar: yükselip büyüyen, sönen yumuşak bulutlar
    const steam = [];
    for (let i = 0; i < 16; i++) {
        const m = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 });
        const sp = new THREE.Sprite(m);
        sp.userData = { phase: i / 16, x: (Math.random() - 0.5) * 1.6, z: (Math.random() - 0.5) * 1.2, wob: 0.6 + Math.random() };
        rig.add(sp);
        steam.push(sp);
    }

    // Etrafta süzülen ışık tozu
    const dustCount = 140, dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 12;
        dustPos[i * 3 + 1] = Math.random() * 6 - 1;
        dustPos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
        size: 0.06, map: glowTex, color: 0xd9a6e3, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    scene.add(dust);

    scene.add(new THREE.HemisphereLight(0xf3e8f7, 0x1a0f1f, 0.6));
    const key = new THREE.DirectionalLight(0xfff1e2, 1.5);
    key.position.set(3, 7, 4);
    if (window.innerWidth > 900) {                       // gölgeler yalnız geniş ekranda (telefonu yormasın)
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 20 });
        key.shadow.bias = -0.0004;
        key.shadow.normalBias = 0.01;
    }
    scene.add(key);

    // Fare (yalnız fare olan ekranlarda)
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        window.addEventListener("pointermove", e => {
            mouse.tx = e.clientX / window.innerWidth - 0.5;
            mouse.ty = e.clientY / window.innerHeight - 0.5;
        }, { passive: true });
    }

    const size = {};
    let p = 0;
    const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

    runWhenVisible(section, (t, dt) => {
        fitCanvas(renderer, camera, canvas, size);
        p += (progressOf(section) - p) * (1 - Math.exp(-dt * 7));   // kaydırmaya yumuşak eylemsizlik (kare hızından bağımsız)
        mouse.x += (mouse.tx - mouse.x) * 0.05;
        mouse.y += (mouse.ty - mouse.y) * 0.05;

        const lift = ease(range(p, 0.06, 0.55));
        // Dar ekranda tabak sığsın diye geriden bakılır (yatay görüş açısına göre)
        const fitDist = 2.5 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);

        // Kapak: önce hafifçe nefes alır, sonra kalkıp yana yatar
        const idle = (1 - lift) * (Math.sin(t * 2.1) * 0.012 + Math.max(0, Math.sin(t * 0.9)) * 0.03);
        rig.rotation.y = t * 0.12 + mouse.x * 0.5;
        rig.rotation.x = mouse.y * 0.12;
        lidHolder.position.set(lift * 2.0, idle + lift * 2.3, -lift * 2.2);
        lidHolder.rotation.set(-lift * 0.75, 0, -lift * 0.5);
        lid.rotation.y = rig.rotation.y;

        // Kapak aralanırken altından ışık sızar; açıldıkça ışık söner, minik restoran görünür
        const light = (0.35 + 0.15 * Math.sin(t * 2.4)) * (1 - lift) + Math.sin(lift * Math.PI) * 0.9 + lift * 0.12;
        glowMat.opacity = Math.min(1, light);
        glow.scale.setScalar(2.2 + lift * 2.0);
        underLight.intensity = Math.sin(lift * Math.PI) * 10;

        const build = range(p, 0.18, 0.6);
        diorama.update(t, build);

        steam.forEach(sp => {
            const d = sp.userData, k = (t * 0.16 + d.phase) % 1;
            sp.position.set(d.x * (0.4 + k) + Math.sin(t * d.wob + d.phase * 9) * 0.25 * k, 0.3 + k * 3.4, d.z);
            sp.scale.setScalar(0.6 + k * 2.2);
            sp.material.opacity = Math.sin(lift * Math.PI) * 0.14 * Math.sin(k * Math.PI);
        });

        dust.rotation.y = t * 0.02;
        dust.position.y = Math.sin(t * 0.3) * 0.1;

        // Kamera: kapak kalktıkça yükselip tabağa yaklaşır, minik restorana yukarıdan bakar
        const dist = Math.max(8.6, fitDist);
        camPos.set(mouse.x * 0.4, 2.0 + lift * 1.9 - mouse.y * 0.3, dist - lift * dist * 0.53);
        camLook.set(0, 1.15 - lift * 0.68, 0);
        camera.position.copy(camPos);
        camera.lookAt(camLook);

        renderer.render(scene, camera);

        // Etiketler: restoran kurulunca belirir; tabağın arka yarısına dönen etiket gizlenir
        const showTags = build > 0.85;
        introTags.forEach(tg => {
            tg.obj.getWorldPosition(tagPos);
            const front = tagPos.z > -0.35;
            tagPos.y += tg.y;
            tagPos.project(camera);
            // Dar ekranda yalnızca "Masa 4 · Hazır": etiketler üst üste binmesin
            tg.el.classList.toggle("is-on", showTags && front && !(tg.wideOnly && size.w < 700));
            tg.el.style.transform = "translate(" + ((tagPos.x + 1) / 2 * size.w).toFixed(1) + "px," + ((1 - tagPos.y) / 2 * size.h).toFixed(1) + "px) translate(-50%,-100%)";
        });
        section.classList.add("is-3d");
    });
}

// ======================================================================
// 2) SALON KROKİSİ
// ======================================================================
function initSalon(THREE) {
    const section = document.getElementById("salon");
    const canvas = document.getElementById("lpSalonCanvas");
    const tagBox = document.getElementById("lpSalonTags");
    if (!section || !canvas || getComputedStyle(section).display === "none") return;

    const caps = section.querySelectorAll(".lp-salon-cap");
    const dots = section.querySelectorAll(".lp-salon-dots i");
    const renderer = makeRenderer(THREE, canvas);
    const wide = window.innerWidth > 900;
    if (wide) {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0e0911, 30, 70);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

    // Işık
    scene.add(new THREE.HemisphereLight(0xe8dcef, 0x1a0f1f, 1.1));
    const sun = new THREE.DirectionalLight(0xfff4fb, 1.5);
    sun.position.set(-8, 18, 10);
    sun.castShadow = wide;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 });
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const W = 26, D = 15;                                  // salonun ölçüsü (krokideki gibi)
    const mat = (color, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0.05 }, extra || {}));

    // Zemin + ızgara
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0x1e1324, { roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const gridPts = [];
    for (let x = -W / 2; x <= W / 2; x++) gridPts.push(x, 0.01, -D / 2, x, 0.01, D / 2);
    for (let z = -D / 2; z <= D / 2; z++) gridPts.push(-W / 2, 0.01, z, W / 2, 0.01, z);
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridPts, 3));
    scene.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0x5a3d63, transparent: true, opacity: 0.28 })));

    // Kroki yazısı: tuvale çizilip zemine yatırılır
    function floorLabel(text, x, z, w, y) {
        const c = document.createElement("canvas");
        c.width = 512; c.height = 128;
        const g = c.getContext("2d");
        g.fillStyle = "rgba(240,201,245,0.85)";
        g.font = "700 64px 'Plus Jakarta Sans', 'Segoe UI', sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(text, 256, 68);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, y || 0.02, z);
        scene.add(m);
        return m;
    }

    // Duvarlar (kapı boşluğu ön duvarda) ve üst kenarlarındaki ince ışık
    const built = [];                                       // sahne başında yükselerek beliren parçalar
    const wallMat = mat(0x2c1c33), edgeMat = new THREE.MeshBasicMaterial({ color: 0xb06ab3 });
    function wall(x1, z1, x2, z2) {
        const len = Math.hypot(x2 - x1, z2 - z1), g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(len, 1, 0.22), wallMat);
        body.position.y = 0.5;
        body.castShadow = body.receiveShadow = true;
        const edge = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.24), edgeMat);
        edge.position.y = 1.01;
        g.add(body, edge);
        g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
        g.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        scene.add(g);
        built.push(g);
    }
    const hw = W / 2, hd = D / 2;
    wall(-hw, -hd, hw, -hd);
    wall(-hw, -hd, -hw, hd);
    wall(hw, -hd, hw, hd);
    wall(-hw, hd, 3.5, hd);
    wall(7, hd, hw, hd);
    wall(6, -hd, 6, -2.6);                                  // mutfak bölmesi
    wall(6, -2.6, 8.5, -2.6);
    wall(11, -2.6, hw, -2.6);

    // Mutfak tezgâhları, bar, kasa, bitkiler
    function block(w, h, d, x, z, color) {
        const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, { roughness: 0.5 }));
        m.position.y = h / 2;
        m.castShadow = m.receiveShadow = true;
        g.add(m);
        g.position.set(x, 0, z);
        scene.add(g);
        built.push(g);
    }
    block(5.6, 0.95, 1, 9.5, -6.7, 0x3a2742);
    block(1, 0.95, 3, 12.2, -4.6, 0x3a2742);
    block(1.4, 1.05, 1.4, 7, -6.5, 0x4a3354);              // ocak
    floorLabel("MUTFAK", 9.2, -4.4, 4.4);
    block(0.9, 1.1, 5, 9.2, 2.4, 0x3b2343);                 // bar tezgâhı
    floorLabel("BAR", 11.2, 2.4, 2.6);
    block(1.8, 1, 0.9, 10.8, 6.3, 0x4a2a52);                // kasa
    floorLabel("KASA", 10.8, 5.1, 2.6);
    [[-12, -6.5], [-12, 6.4], [5.2, 6.4], [5.2, -6.6]].forEach(([x, z]) => {
        const g = new THREE.Group();
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.5, 16), mat(0x3a2742));
        pot.position.y = 0.25;
        const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), mat(0x2e6b57, { flatShading: true }));
        leaves.position.y = 0.95;
        leaves.castShadow = true;
        g.add(pot, leaves);
        g.position.set(x, 0, z);
        scene.add(g);
        built.push(g);
    });

    // Masalar
    const COLORS = {
        bos: new THREE.Color(0x6b5873),
        dolu: new THREE.Color(0xb06ab3),
        hazir: new THREE.Color(0x2dd4bf),
        topla: new THREE.Color(0xf5b14c)
    };
    const glowTex = glowTexture(THREE);
    const ringGeo = new THREE.RingGeometry(0.92, 1.0, 48);
    const TABLES = [
        { n: "M1", x: -9.5, z: -4, c: 1 }, { n: "M2", x: -5.5, z: -4 }, { n: "M3", x: -1.5, z: -4, c: 1 }, { n: "M4", x: 2.5, z: -4 },
        { n: "M5", x: -9.5, z: 0.6 }, { n: "M6", x: -5.5, z: 0.6, c: 1 }, { n: "M7", x: -1.5, z: 0.6 }, { n: "M8", x: 2.5, z: 0.6, c: 1 },
        { n: "B1", x: -8.5, z: 4.9 }, { n: "B2", x: -3.5, z: 4.9 }
    ];
    const chairMat = mat(0x3d2a45), legMat = mat(0x2a1a30);
    TABLES.forEach((t, i) => {
        const g = new THREE.Group();
        const topMat = mat(COLORS.bos.clone(), { roughness: 0.4, emissive: COLORS.bos.clone(), emissiveIntensity: 0.05 });
        const top = new THREE.Mesh(t.c ? new THREE.CylinderGeometry(0.85, 0.85, 0.09, 40) : new THREE.BoxGeometry(1.6, 0.09, 1.6), topMat);
        top.position.y = 0.78;
        top.castShadow = top.receiveShadow = true;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.74, 12), legMat);
        leg.position.y = 0.37;
        g.add(top, leg);
        for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2 + (t.c ? Math.PI / 4 : 0), ch = new THREE.Group();
            const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.5), chairMat);
            seat.position.y = 0.46;
            const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.07), chairMat);
            back.position.set(0, 0.72, 0.23);
            seat.castShadow = back.castShadow = true;
            ch.add(seat, back);
            ch.position.set(Math.sin(a) * 1.25, 0, Math.cos(a) * 1.25);
            ch.rotation.y = a;
            g.add(ch);
        }
        // Altındaki renkli ışık lekesi ve uyarı halkası
        const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: COLORS.bos.clone(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), glowMat);
        glow.rotation.x = -Math.PI / 2;
        glow.position.y = 0.03;
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xf5b14c, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        g.add(glow, ring);
        g.position.set(t.x, 0, t.z);
        scene.add(g);
        const label = floorLabel(t.n, 0, 0, 1.3, 0.84);    // masanın üstünde adı
        scene.remove(label);
        g.add(label);
        Object.assign(t, { g, topMat, glowMat, ring, ringMat, color: COLORS.bos.clone(), i });
    });
    const byName = n => TABLES.find(t => t.n === n);

    // Tavan köşesindeki kamera ve gördüğü alan
    const camDev = new THREE.Group();
    const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.7), mat(0xf1e8f5, { roughness: 0.3 }));
    camDev.add(camBody);
    const coneMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(9, 16, 4, 1, true), coneMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.z = 8;
    camDev.add(cone);
    camDev.position.set(-12.4, 3.2, -6.9);
    camDev.lookAt(-3, 0, 1.5);
    scene.add(camDev);

    // Hikâye: kaydırma ilerlemesine göre her masanın durumu
    const FILL = { M1: 0.27, M3: 0.3, M4: 0.33, M6: 0.36, M7: 0.39, B2: 0.42, M8: 0.45 };
    function stateOf(t, s) {
        if (t.n === "M1" && s > 0.86) return "topla";
        if ((t.n === "M3" && s > 0.55) || (t.n === "M7" && s > 0.61)) return "hazir";
        if (FILL[t.n] !== undefined && s > FILL[t.n]) return "dolu";
        return "bos";
    }

    // Masanın üstünde duran yazılar (HTML; 3D konum ekrana çevrilir)
    function tag(cls) {
        const el = document.createElement("div");
        el.className = "lp-salon-tag " + (cls || "");
        tagBox.appendChild(el);
        return el;
    }
    const TAGS = [
        { t: byName("M3"), el: tag(), y: 1.6, text: s => s > 0.55 ? ["is-teal", "<i class='fa-solid fa-bell'></i> M3 · Hazır, garsona bildirildi"] : s > 0.3 ? ["", "M3 · 925 ₺"] : null },
        { t: byName("M6"), el: tag(), y: 1.6, text: s => s > 0.36 && s < 0.74 ? ["", "M6 · 760 ₺"] : null },
        { t: byName("M5"), el: tag(), y: 1.6, text: s => s > 0.8 ? ["is-amber", "<i class='fa-solid fa-video'></i> M5 · Müşteri oturdu, sipariş yok"] : null },
        { t: byName("M1"), el: tag(), y: 1.6, text: s => s > 0.86 ? ["is-amber", "<i class='fa-solid fa-video'></i> M1 · Masa toplanacak"] : null }
    ];
    const projected = new THREE.Vector3();

    // Kamera yolu: tepeden kroki görünümü → alçalarak salonun içinden geçiş → kamera köşesinden genel bakış
    const camKeys = [
        [new THREE.Vector3(0, 27, 0.6), new THREE.Vector3(0, 0, 0)],
        [new THREE.Vector3(-3, 16, 13), new THREE.Vector3(-2, 0, -0.5)],
        [new THREE.Vector3(-13, 6.5, 8.5), new THREE.Vector3(-3, 0, -2)],
        [new THREE.Vector3(1, 5.2, 7.5), new THREE.Vector3(1.5, 0, -3)],
        [new THREE.Vector3(3, 11, 11), new THREE.Vector3(-5.5, 0, -1.6)]
    ];
    const posCurve = new THREE.CatmullRomCurve3(camKeys.map(k => k[0]), false, "centripetal");
    const lookCurve = new THREE.CatmullRomCurve3(camKeys.map(k => k[1]), false, "centripetal");
    const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

    const size = {};
    let s = 0, lastCap = -1;

    runWhenVisible(section, (t, dt) => {
        fitCanvas(renderer, camera, canvas, size);
        s += (progressOf(section) - s) * (1 - Math.exp(-dt * 6));

        // Duvarlar ve eşyalar ilk kaydırmada yükselir, masalar sırayla belirir
        const rise = ease(range(s, 0.0, 0.1));
        built.forEach(b => { b.scale.y = Math.max(0.001, rise); });
        TABLES.forEach(tb => {
            const k = ease(range(s, 0.04 + tb.i * 0.014, 0.12 + tb.i * 0.014));
            tb.g.scale.setScalar(Math.max(0.001, k));

            const st = stateOf(tb, s), target = COLORS[st];
            tb.color.lerp(target, 0.12);
            tb.topMat.color.copy(tb.color);
            tb.topMat.emissive.copy(tb.color);
            tb.topMat.emissiveIntensity = st === "bos" ? 0.05 : 0.45;
            tb.glowMat.color.copy(tb.color);
            tb.glowMat.opacity += ((st === "bos" ? 0 : 0.75) - tb.glowMat.opacity) * 0.1;

            // Kamera uyarısı: nabız gibi büyüyen turuncu halka
            const alert = (tb.n === "M5" && s > 0.8) || (tb.n === "M1" && s > 0.86) || (tb.n === "M3" && s > 0.55 && s < 0.7) || (tb.n === "M7" && s > 0.61 && s < 0.74);
            const pulse = (t * 0.8 + tb.i * 0.13) % 1;
            tb.ringMat.color.set(tb.n === "M3" || tb.n === "M7" ? 0x2dd4bf : 0xf5b14c);
            tb.ringMat.opacity = alert ? (1 - pulse) * 0.9 : 0;
            tb.ring.scale.setScalar(1.3 + pulse * 1.6);
        });

        coneMat.opacity = 0.07 * ease(range(s, 0.74, 0.82));
        camDev.scale.setScalar(Math.max(0.001, ease(range(s, 0.72, 0.8))));

        // Kamera; dar ekranda biraz daha geriden
        posCurve.getPoint(s, camPos);
        lookCurve.getPoint(s, camLook);
        if (camera.aspect < 1) camPos.sub(camLook).multiplyScalar(1 + (1 - camera.aspect) * 0.9).add(camLook);
        camera.position.copy(camPos);
        camera.lookAt(camLook);

        renderer.render(scene, camera);

        // Yazılar
        const w = size.w, h = size.h;
        TAGS.forEach(tg => {
            const r = tg.text(s);
            if (!r) { tg.el.classList.remove("is-on"); return; }
            if (tg.el.dataset.text !== r[1]) {
                tg.el.dataset.text = r[1];
                tg.el.innerHTML = r[1];                       // sabit, kodun içindeki metin
                tg.el.className = "lp-salon-tag " + r[0];
            }
            projected.set(tg.t.x, tg.y, tg.t.z).project(camera);
            const visible = projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1;
            tg.el.classList.toggle("is-on", visible);
            // Yazı ekranın kenarından taşmasın
            const half = tg.el.offsetWidth / 2 + 8;
            const x = clamp((projected.x + 1) / 2 * w, half, Math.max(half, w - half));
            tg.el.style.transform = "translate(" + x.toFixed(1) + "px," + ((1 - projected.y) / 2 * h).toFixed(1) + "px) translate(-50%,-100%)";
        });

        // Altyazılar
        const cap = Math.min(caps.length - 1, Math.floor(s * caps.length + 0.08));
        if (cap !== lastCap) {
            lastCap = cap;
            caps.forEach((c, i) => c.classList.toggle("is-on", i === cap));
            dots.forEach((d, i) => d.classList.toggle("is-on", i <= cap));
        }
    });
}

// ======================================================================
// Tabaktaki minik restoran (açılış sahnesi). Gerçek ölçülerle (metre) kurulur, tabağa sığsın diye küçültülür.
// ======================================================================
const DIO_SCALE = 0.16;                       // 1 m = 0,16 birim: 1,75 m'lik insan tabakta ~0,28 birim

// Ahşap parke dokusu (dosya indirmeden tuvale çizilir)
function woodTexture(THREE) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d"), rows = 14, h = 512 / rows;
    for (let r = 0; r < rows; r++) {
        let x = -((r * 137) % 300);
        while (x < 512) {
            const w = 170 + Math.random() * 190;
            g.fillStyle = "hsl(" + (22 + Math.random() * 6) + ", 34%, " + (21 + Math.random() * 9) + "%)";
            g.fillRect(x, r * h, w, h);
            for (let k = 0; k < 7; k++) {
                const yy = r * h + Math.random() * h;
                g.strokeStyle = "rgba(0,0,0," + (0.05 + Math.random() * 0.08) + ")";
                g.lineWidth = 1;
                g.beginPath();
                g.moveTo(x, yy);
                g.bezierCurveTo(x + w * 0.3, yy + 2, x + w * 0.6, yy - 2, x + w, yy + 1);
                g.stroke();
            }
            g.fillStyle = "rgba(0,0,0,0.45)";
            g.fillRect(x, r * h, 2, h);
            x += w;
        }
        g.fillStyle = "rgba(0,0,0,0.5)";
        g.fillRect(0, r * h, 512, 1.5);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    t.anisotropy = 8;
    return t;
}

// Basit ama insan oranlarında figür: kalça, gövde, baş, eklemli kollar ve bacaklar
function makePerson(THREE, o) {
    const M = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r || 0.75 });
    const skin = M(o.skin, 0.6), shirt = M(o.shirt), pants = M(o.pants || 0x2b2d3a), shoe = M(0x18120f, 0.5), hairM = M(o.hair || 0x2a1a12, 0.9);
    const cap = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 12), mat);
    const root = new THREE.Group();

    const hip = new THREE.Group();
    hip.position.y = 0.92;
    root.add(hip);
    const pelvis = cap(0.14, 0.1, pants);
    pelvis.rotation.z = Math.PI / 2;
    pelvis.scale.set(1, 1, 0.8);
    hip.add(pelvis);

    const legs = [-1, 1].map(s => {
        const thigh = new THREE.Group();
        thigh.position.x = s * 0.09;
        hip.add(thigh);
        const tm = cap(0.075, 0.3, pants);
        tm.position.y = -0.22;
        thigh.add(tm);
        const knee = new THREE.Group();
        knee.position.y = -0.44;
        thigh.add(knee);
        const sm = cap(0.06, 0.3, pants);
        sm.position.y = -0.2;
        knee.add(sm);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.25), shoe);
        foot.position.set(0, -0.45, 0.05);
        knee.add(foot);
        return { thigh, knee, s };
    });

    const spine = new THREE.Group();
    spine.position.y = 0.97;
    root.add(spine);
    const torso = cap(0.17, 0.28, shirt);
    torso.position.y = 0.27;
    torso.scale.set(1.05, 1, 0.68);
    spine.add(torso);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 10), skin);
    neck.position.y = 0.6;
    spine.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), skin);
    head.position.y = 0.74;
    head.scale.set(0.92, 1.08, 1);
    spine.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 12, 0, Math.PI * 2, 0, Math.PI * (o.longHair ? 0.62 : 0.5)), hairM);
    hair.position.set(0, 0.765, -0.012);
    hair.rotation.x = -0.25;
    spine.add(hair);
    if (o.chefHat) {
        const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.2, 16), M(0xf7f5f2, 0.9));
        hat.position.y = 0.92;
        spine.add(hat);
    }
    if (o.apron) {
        const apron = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.02), M(o.apron, 0.9));
        apron.position.set(0, -0.12, 0.125);
        spine.add(apron);
    }

    const arms = [-1, 1].map(s => {
        const sh = new THREE.Group();
        sh.position.set(s * 0.215, 0.47, 0);
        spine.add(sh);
        const um = cap(0.05, 0.22, shirt);
        um.position.y = -0.15;
        sh.add(um);
        const el = new THREE.Group();
        el.position.y = -0.3;
        sh.add(el);
        const fm = cap(0.044, 0.2, o.shortSleeve ? skin : shirt);
        fm.position.y = -0.13;
        el.add(fm);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), skin);
        hand.position.y = -0.28;
        el.add(hand);
        return { sh, el, hand, s };
    });

    root.traverse(m => { if (m.isMesh) m.castShadow = true; });
    return {
        root, hip, spine, legs, arms,
        // Yürüme: bacaklar ve karşı kollar sallanır, gövde hafifçe iner kalkar
        walk(ph, amt) {
            legs.forEach(l => {
                const off = l.s > 0 ? Math.PI : 0;
                l.thigh.rotation.x = -Math.sin(ph + off) * 0.5 * amt;
                l.knee.rotation.x = (0.1 + 0.75 * Math.max(0, Math.sin(ph + off - 1.3))) * amt;
            });
            arms.forEach(a => {
                if (a.fixed) return;
                const off = a.s > 0 ? Math.PI : 0;
                a.sh.rotation.x = Math.sin(ph + off) * 0.42 * amt;
                a.el.rotation.x = -0.25 - 0.2 * amt;
            });
            hip.position.y = 0.92 + Math.abs(Math.cos(ph)) * 0.025 * amt;
            spine.position.y = hip.position.y + 0.05;
        },
        sit() {
            hip.position.y = 0.47;
            spine.position.y = 0.52;
            spine.rotation.x = 0.08;
            legs.forEach(l => { l.thigh.rotation.x = -Math.PI / 2; l.knee.rotation.x = Math.PI / 2; });
            arms.forEach(a => { a.sh.rotation.x = -0.55; a.el.rotation.x = -0.95; a.sh.rotation.z = -a.s * 0.08; });
        }
    };
}

function buildDiorama(THREE, dio, glowTex) {
    const world = new THREE.Group();
    world.scale.setScalar(DIO_SCALE);
    world.position.y = -0.03;
    dio.add(world);
    const M = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.7, metalness: 0 }, o || {}));
    const shadow = obj => { obj.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return obj; };
    const parts = [];
    const addPart = (obj, delay) => { obj.userData.delay = delay; world.add(obj); parts.push(obj); return obj; };

    // Zemin: ahşap parke ve ince mor kenar
    const floor = new THREE.Mesh(new THREE.CircleGeometry(8.8, 72), M(0xffffff, { map: woodTexture(THREE), roughness: 0.55 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.01;
    floor.receiveShadow = true;
    world.add(floor);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(8.85, 0.07, 8, 120), new THREE.MeshBasicMaterial({ color: 0xb06ab3 }));
    rim.rotation.x = Math.PI / 2;
    world.add(rim);

    // Mutfak: karo zemin, arka duvar, çelik tezgâh, ocak (yanan gözler), davlumbaz, servis tezgâhı
    const kitchen = new THREE.Group();
    const steel = M(0xc9c9d2, { metalness: 0.85, roughness: 0.3 }), dark = M(0x2a2430, { roughness: 0.6 });
    const tiles = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.02, 2.8), M(0x3b3840, { roughness: 0.4 }));
    tiles.position.set(0, 0.02, -0.4);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.15, 0.18), M(0x4a3a50));   // yarım duvar: tabak dönerken mutfağı kapatmasın
    wall.position.set(0, 0.58, -1.9);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 0.7), dark);
    counter.position.set(0, 0.45, -1.4);
    const top = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.05, 0.75), steel);
    top.position.set(0, 0.92, -1.4);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 0.8), steel);
    hood.position.set(-1.6, 2.0, -1.4);
    kitchen.add(tiles, wall, counter, top, hood);
    const burners = [];
    [[-2.0, -1.55], [-1.3, -1.55], [-2.0, -1.2], [-1.3, -1.2]].forEach(([x, z]) => {
        const b = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 20), new THREE.MeshBasicMaterial({ color: 0xff7a2a }));
        b.rotation.x = Math.PI / 2;
        b.position.set(x, 0.96, z);
        kitchen.add(b);
        burners.push(b);
    });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.2, 16), steel);
    pot.position.set(-2.0, 1.05, -1.55);
    kitchen.add(pot);
    const pass = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 0.5), M(0x3a2742));
    pass.position.set(0.8, 0.52, 0.7);
    const passTop = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.05, 0.6), steel);
    passTop.position.set(0.8, 1.06, 0.7);
    const passLight = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.04, 0.06), new THREE.MeshBasicMaterial({ color: 0xffd9a8 }));
    passLight.position.set(0.8, 1.7, 0.7);
    kitchen.add(pass, passTop, passLight);
    [0.2, 0.8, 1.4].forEach(x => {
        const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.03, 18), M(0xf4f1ee, { roughness: 0.3 }));
        pl.position.set(x, 1.1, 0.7);
        kitchen.add(pl);
    });
    const chef = makePerson(THREE, { skin: 0xe0ac69, shirt: 0xf2f0ec, pants: 0x2b2d3a, apron: 0xf7f5f2, chefHat: true });
    chef.root.position.set(-1.1, 0.02, -0.7);
    chef.root.rotation.y = Math.PI * 0.85;
    chef.arms.forEach(a => { a.sh.rotation.x = -0.6; a.el.rotation.x = -0.7; });
    kitchen.add(chef.root);
    kitchen.position.set(0, 0, -5.3);
    addPart(shadow(kitchen), 0);

    // Kasa: ahşap tezgâh, ekran, kasiyer
    const kasa = new THREE.Group();
    const kasaBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.05, 1.8), M(0x5a3a2a, { roughness: 0.5 }));
    kasaBody.position.y = 0.52;
    const kasaTop = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 1.9), M(0x2a2228, { roughness: 0.3 }));
    kasaTop.position.y = 1.07;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.46), new THREE.MeshBasicMaterial({ color: 0xd9a6e3 }));
    screen.position.set(-0.05, 1.32, 0.2);
    screen.rotation.z = 0.25;
    kasa.add(kasaBody, kasaTop, screen);
    const cashier = makePerson(THREE, { skin: 0xc68642, shirt: 0x7b2d7e, hair: 0x1b120c, longHair: true });
    cashier.root.position.set(0.75, 0.02, 0.1);
    cashier.root.rotation.y = -Math.PI / 2;
    cashier.arms.forEach(a => { a.sh.rotation.x = -0.35; a.el.rotation.x = -0.5; });
    kasa.add(cashier.root);
    kasa.position.set(6.3, 0, 0.6);
    addPart(shadow(kasa), 0.05);

    // Bitkiler
    [[-7, -4.4], [7, 4.2], [-6.6, 5]].forEach(([x, z], i) => {
        const g = new THREE.Group();
        const potM = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.55, 16), M(0x3a2c2a));
        potM.position.y = 0.28;
        g.add(potM);
        for (let k = 0; k < 5; k++) {
            const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34 + Math.random() * 0.12, 1), M(0x2f6b45 + k * 0x020400, { roughness: 0.8, flatShading: true }));
            leaf.position.set((Math.random() - 0.5) * 0.4, 0.8 + k * 0.17, (Math.random() - 0.5) * 0.4);
            g.add(leaf);
        }
        g.position.set(x, 0, z);
        addPart(shadow(g), 0.08 + i * 0.03);
    });

    // Masalar, sandalyeler, oturan müşteriler, tabaklar
    const wood = M(0x6b4430, { roughness: 0.45 }), chairWood = M(0x4a2e22, { roughness: 0.6 }), metalLeg = M(0x222026, { metalness: 0.6, roughness: 0.4 });
    const plateM = M(0xf4f1ee, { roughness: 0.3 }), glassM = new THREE.MeshStandardMaterial({ color: 0xd8eef5, roughness: 0.05, transparent: true, opacity: 0.5 });
    const STATE = { bos: new THREE.Color(0x8a7a92), dolu: new THREE.Color(0xc77dd0), hazir: new THREE.Color(0x2dd4bf) };
    const guests = [
        { skin: 0xf1c27d, shirt: 0x3e6a8a, hair: 0x3b2314 }, { skin: 0xe0ac69, shirt: 0xb0503c, hair: 0x14100c, longHair: true },
        { skin: 0x8d5524, shirt: 0xe8dcc8, hair: 0x0e0a08 }, { skin: 0xf3d2b3, shirt: 0x4b7a4b, hair: 0x7a4a26, longHair: true },
        { skin: 0xc68642, shirt: 0x2c2c38, hair: 0x1b120c }, { skin: 0xe8b98f, shirt: 0xd9a441, hair: 0x5a3a20 },
        { skin: 0xf1c27d, shirt: 0x7a5aa0, hair: 0x2a1a12, longHair: true }
    ];
    function chair() {
        const c = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.44), chairWood);
        seat.position.y = 0.45;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.04), chairWood);
        back.position.set(0, 0.7, -0.2);
        c.add(seat, back);
        [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].forEach(([x, z]) => {
            const l = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), chairWood);
            l.position.set(x, 0.225, z);
            c.add(l);
        });
        return c;
    }
    const TABLES = [[-4.8, -1.6, 1, "dolu"], [-2.0, 1.6, 0, "bos"], [-5.2, 3.2, 1, "dolu"], [0.2, -1.4, 1, "hazir"], [0.8, 4.4, 0, "dolu"], [3.3, 2.0, 1, "bos"], [3.9, -3.0, 0, "dolu"]];
    let gi = 0;
    const tables = TABLES.map(([x, z, round, st], i) => {
        const g = new THREE.Group();
        const topM = new THREE.Mesh(round ? new THREE.CylinderGeometry(0.5, 0.5, 0.05, 32) : new THREE.BoxGeometry(0.9, 0.05, 0.9), wood);
        topM.position.y = 0.74;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), metalLeg);
        stem.position.y = 0.36;
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.03, 20), metalLeg);
        foot.position.y = 0.02;
        g.add(topM, stem, foot);
        // Masanın durumu: yerde yumuşak renkli halka
        const ringMat = new THREE.MeshBasicMaterial({ map: glowTex, color: STATE[st].clone(), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
        const ring = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        g.add(ring);
        const seated = new THREE.Group();          // müşteriler + tabaklar: masa doluyken görünür
        const nChairs = round ? 3 : 4;
        for (let k = 0; k < nChairs; k++) {
            const a = (k / nChairs) * Math.PI * 2 + i * 0.7;
            const cx = Math.sin(a) * 0.78, cz = Math.cos(a) * 0.78;
            const face = Math.atan2(-cx, -cz);       // masaya dönük
            const c = chair();
            c.position.set(cx, 0, cz);
            c.rotation.y = face;
            g.add(c);
            if (k < 2) {
                const guest = makePerson(THREE, guests[gi++ % guests.length]);
                guest.sit();
                guest.root.position.set(cx * 0.97, 0, cz * 0.97);
                guest.root.rotation.y = face;
                seated.add(guest.root);
                const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.02, 18), plateM);
                plate.position.set(cx * 0.45, 0.775, cz * 0.45);
                const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 12), glassM);
                glass.position.set(cx * 0.45 + Math.cos(a) * 0.16, 0.83, cz * 0.45 - Math.sin(a) * 0.16);
                seated.add(plate, glass);
            }
        }
        g.add(seated);
        g.position.set(x, 0, z);
        addPart(shadow(g), 0.12 + i * 0.05);
        ring.castShadow = false;
        return { g, ringMat, seated, st, color: STATE[st].clone(), i };
    });

    // Garson: önlüklü, sağ elinde tepsi; mutfaktan masalara gidip gelir
    const waiter = makePerson(THREE, { skin: 0xe8b98f, shirt: 0xf3eef4, pants: 0x1e1b24, apron: 0x2a1530, hair: 0x2a1a12, shortSleeve: false });
    const tray = new THREE.Group();
    const trayDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 24), M(0x2a2228, { metalness: 0.5, roughness: 0.3 }));
    const trayPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.02, 16), plateM);
    trayPlate.position.y = 0.02;
    tray.add(trayDisc, trayPlate);
    tray.position.set(0, -0.3, 0.06);
    const right = waiter.arms[1];
    right.fixed = true;
    right.sh.rotation.x = -0.35;
    right.sh.rotation.z = 0.15;
    right.el.rotation.x = -1.35;
    right.el.add(tray);
    tray.rotation.x = 1.35 + 0.35;              // tepsi yere paralel kalsın
    shadow(waiter.root);
    waiter.root.position.set(0.8, 0, -3.9);
    addPart(waiter.root, 0.4);

    // Siparişler: dolu masalardan mutfağa yay çizerek uçan küçük ışıklar
    const orderDots = [0, 1, 2].map(i => {
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xf0c9f5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
        m.scale.setScalar(0.7);
        world.add(m);
        return { m, phase: i / 3 };
    });
    const from = new THREE.Vector3(), to = new THREE.Vector3(0.8, 1.6, -4.6), mid = new THREE.Vector3(), bez = new THREE.Vector3();

    // Restoranın sıcak ışığı
    const warm = new THREE.PointLight(0xffd2a1, 0, 4, 1.4);
    warm.position.set(0, 1.3, 0);
    dio.add(warm);

    const NEXT = { dolu: "hazir", hazir: "bos", bos: "dolu" };
    const PASS = new THREE.Vector3(0.8, 0, -4.1);
    let target = null, tripStart = -1;
    const waiterAt = new THREE.Vector3(), aim = new THREE.Vector3();

    function update(t, build) {
        parts.forEach(o => {
            const k = Math.max(0.001, ease(range(build, o.userData.delay, o.userData.delay + 0.35)));
            o.scale.setScalar(o === waiter.root ? k : k);
        });
        warm.intensity = build * 5;
        burners.forEach((b, i) => b.material.color.setHSL(0.06, 1, 0.5 + 0.08 * Math.sin(t * 13 + i * 2)));

        // Masalar birkaç saniyede bir durum değiştirir; Masa 4 hep "hazır" kalır (etiketi var)
        tables.forEach(tb => {
            const cycle = Math.floor((t + tb.i * 1.9) / 6);
            if (tb.cycle === undefined) tb.cycle = cycle;
            if (cycle !== tb.cycle && tb.i !== 3) { tb.cycle = cycle; tb.st = NEXT[tb.st]; }
            tb.color.lerp(STATE[tb.st], 0.06);
            tb.ringMat.color.copy(tb.color);
            tb.ringMat.opacity += ((tb.st === "bos" ? 0.18 : 0.75) - tb.ringMat.opacity) * 0.06;
            const show = tb.st === "bos" ? 0 : 1;
            const sc = tb.seated.scale.x + (Math.max(0.001, show) - tb.seated.scale.x) * 0.08;
            tb.seated.scale.setScalar(sc);
            tb.seated.visible = sc > 0.02;
        });

        // Garson: servis tezgâhından bir masaya yürür, bekler, döner (her tur 7 sn)
        const TRIP = 7, k = tripStart < 0 ? 1 : (t - tripStart) / TRIP;
        if (k >= 1) {
            const busy = tables.filter(tb => tb.st !== "bos");
            target = busy.length ? busy[Math.floor(t * 7) % busy.length] : tables[3];
            tripStart = t;
        }
        const kk = clamp((t - tripStart) / TRIP, 0, 1);
        const stand = target.g.position.clone().sub(PASS).setLength(target.g.position.distanceTo(PASS) - 1.25).add(PASS);
        let walking = true, f;
        if (kk < 0.42) f = ease(kk / 0.42);
        else if (kk < 0.55) { f = 1; walking = false; }
        else if (kk < 0.97) f = 1 - ease((kk - 0.55) / 0.42);
        else { f = 0; walking = false; }
        waiterAt.copy(PASS).lerp(stand, f);
        const dirOut = kk < 0.55;
        aim.copy(dirOut ? stand : PASS).sub(waiterAt);
        if (walking && aim.lengthSq() > 0.001) waiter.root.rotation.y = Math.atan2(aim.x, aim.z);
        else if (!walking && kk < 0.97) waiter.root.rotation.y = Math.atan2(target.g.position.x - waiterAt.x, target.g.position.z - waiterAt.z);
        waiter.root.position.set(waiterAt.x, 0, waiterAt.z);
        waiter.walk(t * 7.5, walking ? 1 : 0);

        orderDots.forEach((d, i) => {
            const kd = (t * 0.3 + d.phase) % 1;
            const src = tables[(i * 2 + Math.floor(t * 0.3 + d.phase)) % tables.length].g.position;
            from.set(src.x, 1.2, src.z);
            mid.copy(from).add(to).multiplyScalar(0.5);
            mid.y = 4.2;
            bez.copy(from).multiplyScalar((1 - kd) * (1 - kd)).addScaledVector(mid, 2 * kd * (1 - kd)).addScaledVector(to, kd * kd);
            d.m.position.copy(bez);
            d.m.material.opacity = build * 0.8 * Math.sin(kd * Math.PI);
        });
    }

    return { update, kitchen, kasa, waiter: waiter.root, readyTable: tables[3].g };
}
