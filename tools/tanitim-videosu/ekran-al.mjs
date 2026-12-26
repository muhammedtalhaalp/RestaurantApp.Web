// Videodaki uygulama ekranlarını gerçek uygulamadan alır. Sayfalar çalışan sunucuda açılır, ama sayfaların çektiği
// veriler tarayıcıda kurgusal verilerle değiştirilir ve hiçbir POST sunucuya gitmez: ekranda gerçek isim, restoran
// verisi görünmez, veritabanına bir şey yazılmaz. Ürün listesi ve fotoğrafları sunucudan olduğu gibi gelir.
// Kullanım: node ekran-al.mjs <sunucu> <hesap.json> [--dikey]
//   hesap.json: {"admin":{"email":..,"sifre":..}} (gitignored; değerler yazdırılmaz)
import { chromium } from "playwright-core";
import fs from "node:fs";

const [B, accFile] = process.argv.slice(2);
const VERTICAL = process.argv.includes("--dikey");
const acc = JSON.parse(fs.readFileSync(accFile, "utf8")).admin;
const OUT = VERTICAL ? "ekranlar/dikey" : "ekranlar/yatay";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await browser.newContext(VERTICAL
  ? { viewport: { width: 830, height: 1180 }, deviceScaleFactor: 1.3 }      // tablet dikey → 1079×1534
  : { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2 });    // → 1920×1080
const page = await ctx.newPage();
await page.goto(B + "/Auth/Login");
const st = await page.evaluate(async ({ e, p }) => (await fetch("/Auth/ApiLogin", { method: "POST", body: new URLSearchParams({ Username: e, Password: p }) })).status, { e: acc.email, p: acc.sifre });
if (st !== 200) throw new Error("giriş olmadı: " + st);

// ---------- kurgusal veriler ----------
const now = new Date(), hm = m => { const d = new Date(now - m * 60000); return d; };
const iso = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
const hhmm = d => d.toTimeString().slice(0, 5);
const kOrder = (id, table, mins, items, extra = {}) => ({ orderId: id, orderType: "Masa", tableName: table, channel: null, channelLabel: null,
  isPriority: false, orderDate: hhmm(hm(mins)), orderFullDate: iso(hm(mins)), orderNote: null,
  items: items.map(([q, n], i) => ({ orderDetailId: id * 10 + i, quantity: q, productName: n })), ...extra });
const KITCHEN = [
  kOrder(1041, "Masa-4", 4, [[2, "Adana Kebap"], [1, "Mercimek Çorbası"], [1, "Ezogelin Çorbası"]]),
  kOrder(1042, "Bahçe-2", 9, [[1, "Kuru Fasülye"], [1, "Pilav"], [1, "Mercimek Çorbası"]], { orderNote: "Pilav az olsun" }),
  kOrder(1043, "Masa-9", 12, [[3, "Lahmacun"], [1, "Ezogelin Çorbası"]]),
  { ...kOrder(1044, "", 2, [[2, "Adana Kebap"], [1, "Künefe"]]), orderType: "PaketServis", channel: "Telefon", channelLabel: "Telefon", isPriority: true },
];
let kitchenState = KITCHEN;
const BILL = [
  { orderDetailId: 1, orderId: 1041, productId: 1, productName: "Adana Kebap", quantity: 2, paidQuantity: 0, unitPrice: 400, isComplimentary: false, isReturned: false, returnReason: "Servis Edildi" },
  { orderDetailId: 2, orderId: 1041, productId: 2, productName: "Mercimek Çorbası", quantity: 1, paidQuantity: 0, unitPrice: 120, isComplimentary: false, isReturned: false, returnReason: "Servis Edildi" },
  { orderDetailId: 3, orderId: 1041, productId: 3, productName: "Ezogelin Çorbası", quantity: 1, paidQuantity: 0, unitPrice: 150, isComplimentary: false, isReturned: false, returnReason: "Servis Edildi" },
];
const BILL_TOTAL = BILL.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
let posPhase = true;
const busy = { "Masa-2": 620, "Masa-4": BILL_TOTAL, "Masa-7": 1240, "Masa-9": 455, "Masa-12": 880, "Bahçe-2": 390, "Bahçe-5": 760 };
const H2 = ["08:00-10:00", "10:00-12:00", "12:00-14:00", "14:00-16:00", "16:00-18:00", "18:00-20:00", "20:00-22:00", "22:00-24:00"];
const FIN = { success: true, data: {
  todayRevenue: 23480, todayOrderCount: 64, avgOrderAmount: 366.88, topSellingProduct: "Adana Kebap", topSellingQuantity: 38,
  comparison: { label: "dünün bu saatine göre", revenue: 20950, orderCount: 58, avgOrderAmount: 361.2 },
  trend: { labels: Array.from({ length: 12 }, (_, i) => { const d = new Date(now - (11 - i) * 864e5); return d.getDate() + " " + ["Oca","Şub","Mar","Nis","May","Haz","Tem","Ağu","Eyl","Eki","Kas","Ara"][d.getMonth()]; }),
    revenue: [17940, 20605, 17460, 18930, 16170, 21625, 22050, 19705, 17580, 23235, 21090, 23480],
    orderCount: [52, 57, 50, 54, 47, 60, 61, 55, 51, 63, 58, 64],
    avgOrderAmount: [345, 361, 349, 350, 344, 360, 361, 358, 345, 369, 364, 367] },
  revenueChart: { labels: H2, data: [820, 2140, 5860, 2950, 2310, 6180, 3220, null] },
  topProductsChart: { labels: ["Adana Kebap", "Mercimek Çorbası", "Lahmacun", "Kuru Fasülye", "Künefe"], data: [38, 31, 27, 22, 18] },
  hourlyChart: { labels: Array.from({ length: 16 }, (_, i) => String(i + 8).padStart(2, "0") + ":00"),
    data: [1, 2, 3, 4, 9, 10, 5, 3, 2, 3, 6, 9, 6, 1, null, null] } } };
const CHANNEL = { success: true, data: { rows: [
    { channel: "Masa", label: "Masa", orderCount: 48, gross: 17620, commissionRate: 0, commission: 0, net: 17620 },
    { channel: "Telefon", label: "Telefon", orderCount: 9, gross: 3210, commissionRate: 0, commission: 0, net: 3210 },
    { channel: "Yemeksepeti", label: "Yemeksepeti", orderCount: 7, gross: 2650, commissionRate: 0.2, commission: 530, net: 2120 }],
  totals: { orderCount: 64, gross: 23480, commission: 530, net: 22950, averageTicket: 366.88 },
  payments: { cash: 7840, card: 11380, mealCard: 1610, online: 2650, unpaid: 0 } } };

const json = body => ({ status: 200, contentType: "application/json; charset=utf-8", body: JSON.stringify(body) });
await page.route("**/*", async route => {
  const req = route.request(), url = new URL(req.url()), p = url.pathname;
  if (!url.href.startsWith(B)) return route.continue();
  if (p.startsWith("/signalr")) return route.abort();
  if (req.method() !== "GET") {                                     // hiçbir değişiklik sunucuya gitmez
    if (p === "/Order/CreateOrder") return route.fulfill(json({ success: true, message: "Sipariş mutfağa iletildi.", kitchenReceipt: "off", deliveryReceipt: "off" }));
    if (p.startsWith("/Kitchen/Mark")) return route.fulfill(json({ success: true, message: "Hazır", undoToken: "video", undoSeconds: 60, orderType: "Masa",
      tableName: "Masa-4", orderId: 1041, readyItemsSummary: "2 Adana Kebap, 1 Mercimek Çorbası, 1 Ezogelin Çorbası" }));
    return route.fulfill(json({ success: true }));
  }
  if (p === "/Kitchen/GetActiveOrders") return route.fulfill(json({ success: true, data: kitchenState }));
  if (p === "/Admin/GetFinancialData") return route.fulfill(json(FIN));
  if (p === "/Admin/GetChannelReport") return route.fulfill(json(CHANNEL));
  if (p === "/Admin/GetActiveOrderByTableId") return route.fulfill(json({ success: true, data: BILL, remainingTotal: BILL_TOTAL, discountTotal: 0 }));
  if (p === "/AiVision/GetViolations") return route.fulfill(json({ success: true, data: [], unresolvedTodayCount: 0 }));
  if (p === "/Admin/GetTables" || p === "/Order/GetTables") {
    const r = await route.fetch(); const d = await r.json();
    (d.data || []).forEach(t => { const a = posPhase && t.tableNumber === "Masa-4" ? 0 : busy[t.tableNumber]; t.status = a ? "Dolu" : "Bos"; t.currentAmount = a || 0; t.isPaid = false;
      if (a) { t.firstOrderTime = hhmm(hm(40)); t.lastDeliveryTime = hhmm(hm(12)); } });
    return route.fulfill(json(d));
  }
  return route.continue();
});

// Kurgusal kullanıcı adı; masaüstü bildirimleri, duyurular gizli
const tidy = () => page.evaluate(() => {
  document.querySelectorAll("#lblFullName").forEach(e => e.textContent = "Selin");
  document.querySelectorAll(".lz-trial-bar, .lz-notices, #lzNotices").forEach(e => e.remove());
  const s = document.createElement("style"); s.textContent = "*{caret-color:transparent!important} .swal2-container{transition:none!important}"; document.head.appendChild(s);
});
const TAPS = {};
const box = async (name, el) => { const b = await el.boundingBox(); const k = VERTICAL ? 1.3 : 1.2; TAPS[name] = [Math.round((b.x + b.width / 2) * k), Math.round((b.y + b.height / 2) * k)]; };
const shot = async name => { await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(name); };
const open = async url => { await page.goto(B + url, { waitUntil: "networkidle" }).catch(() => {}); await tidy(); await page.waitForTimeout(1200); };

// 1) POS: Masa 4 seçilir, ürünler sepete eklenir, mutfağa gönderilir
await page.addInitScript(() => { localStorage.setItem("FullName", "Selin"); localStorage.setItem("posTableView", "cards"); });
await open("/Order/POS");
await shot("pos-0-masa");
await page.evaluate(() => { const t = [...document.querySelectorAll("[onclick*=selectPosTable], .pos-table, .table-select-card")].find(e => /Masa-4\b/.test(e.textContent)); t && t.click(); });
await page.waitForTimeout(900); await shot("pos-1-bos");
const want = await page.evaluate(names => names.map(n => { const e = [...document.querySelectorAll("#product-list .pos-product")].find(x => x.textContent.includes(n)); return e && e.dataset.id; }),
  ["Adana Kebap", "Mercimek Çorbası", "Ezogelin Çorbası"]);
if (want.some(x => !x)) throw new Error("ürün bulunamadı: " + want);
for (const [i, id] of [want[0], want[0], want[1], want[2]].entries()) {
  const el = await page.$(`#product-list .pos-product[data-id="${id}"]`); await el.scrollIntoViewIfNeeded();
  await box(`pos-tap-${i + 1}`, el);
  await el.click(); await page.waitForTimeout(500); await shot(`pos-${i + 2}-sepet`);
}
const send = await page.$("#btnSendOrder, #btnCreateOrder, .pos-send, button:has-text('Mutfağa')");
if (send) {
  const sb = await send.boundingBox(), vp = page.viewportSize();
  if (sb.y + sb.height <= vp.height) await box("pos-send", send);   // dikeyde düğme ekranın altında kalır, dokunuş çizilmez
  await send.click(); await page.waitForTimeout(300);
  await page.evaluate(() => scrollTo(0, 0)); await shot("pos-6-gonderildi");
}

posPhase = false;

// 2) Mutfak: kartlar, Masa 4'ün yemekleri tek tek işaretlenir, "Hepsi hazır"
await open("/Kitchen/Index");
await shot("mutfak-0");
for (let i = 0; i < 3; i++) {
  const el = await page.$(`#order-card-1041 .kt-item[data-id="${10410 + i}"]`);
  await box(`mutfak-tap-${i + 1}`, el);
  await el.click(); await page.waitForTimeout(300); await shot(`mutfak-${i + 1}`);
}
kitchenState = KITCHEN.filter(o => o.orderId !== 1041);
const ks = await page.$("#order-card-1041 .kt-send");
await box("mutfak-send", ks);
await ks.click(); await page.waitForTimeout(1500); await shot("mutfak-4-hazir");

// 3) Masa Yönetimi: Masa 4 adisyonu, ödeme, para üstü
await open("/Admin/TableManagement");
await shot("masa-0");
const card = await page.$(`.table-card[data-number="Masa-4"]`);
await card.scrollIntoViewIfNeeded(); await box("masa-tap", card);
await card.click(); await page.waitForTimeout(1500); await shot("masa-1-adisyon");
await box("masa-odeme", await page.$("#btnOpenAdminPaymentModal")); await page.click("#btnOpenAdminPaymentModal"); await page.waitForTimeout(1200);
await page.evaluate(() => bootstrap.Tab.getOrCreateInstance(document.getElementById("tabAdminPayByAmount")).show());
await page.waitForTimeout(800); await shot("masa-2-odeme");
await page.evaluate(() => { const c = document.getElementById("numAdminCashPay"); c.value = document.getElementById("txtAdminCustomPayAmount").value; c.dispatchEvent(new Event("input", { bubbles: true })); });
await page.waitForTimeout(600); await shot("masa-3-nakit");
const note = await page.$(".ba-note[data-v='1200']");
if (note) { await box("masa-note", note); await note.click(); await page.waitForTimeout(600); await shot("masa-4-paraustu"); }

// 4) Ciro ve Grafikler
await open("/Admin/FinancialReports");
await page.waitForTimeout(1500); await shot("ciro-0");
// aşağı kaydırma: kısa adımlar, videoda sırayla oynatılır
for (let i = 1; i <= 10; i++) { await page.mouse.wheel(0, 75); await page.waitForTimeout(180); await page.screenshot({ path: `${OUT}/ciro-k${i}.png` }); }
console.log("ciro-k1..10");
fs.writeFileSync(`${OUT}/dokunuslar.js`, `window.DOKUNUS = ${JSON.stringify(TAPS)};\n`);

await browser.close();
