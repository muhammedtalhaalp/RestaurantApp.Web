"""LezzetPOS demo sipariş üreticisi.

Bir restoran için her güne rastgele 25-30 civarı masa ve paket siparişi yazar. Her sipariş uygulamadaki tam döngüyü
tamamlamış hâlde kaydedilir; böylece ciro, mutfak performansı, paket servis, kurye ve satış tahmini ekranları dolar:

- Masa: sipariş (POS) -> mutfakta hazırlanır -> servis edilir -> ödenir (nakit / kart / yemek kartı / parçalı) -> masa boşaltılır.
  Ara sıra aynı masaya ikinci tur ürün eklenir, ürün iadesi olur, acil sipariş ya da sipariş notu girilir.
- Paket: Telefon, Gel-Al, Yemeksepeti, Getir, Trendyol. Platform siparişleri çoğunlukla online ödenir (OnlineAmount,
  o anki komisyon oranı), telefon siparişleri kapıda nakit/kart, gel-al gişede. Kurye atanır, yola çıkar, teslim eder,
  gün sonunda kurye kasası kapatılır. Ara sıra iptal edilir.

Alanlar uygulamanın kendi akışının yazdığı değerlerle aynıdır (OrderController, KitchenController, TableController,
DeliveryWorkflow). Her demo sipariş DemoOrderMarks tablosuna da yazılır (Database/015); `--sil` hepsini geri alır.

Kullanım:
  python demo_orders.py                   # son 90 günü ve bugünün saati gelmiş siparişlerini doldur (eksik olanları)
  python demo_orders.py --gun 2026-12-01  # yalnız bir günü üret (o gün zaten üretildiyse atlar)
  python demo_orders.py --sil             # bu restoranın bütün demo siparişlerini sil
  python demo_orders.py --durum           # kaç gün / sipariş üretildiğini göster

Gün başına üretim tohumlu rastgeledir (aynı gün hep aynı planı üretir). Bugünün siparişleri canlı yazılır: açılış saati gelen
sipariş o anki hâliyle ("Hazırlanıyor", masa "Dolu") eklenir, sonraki çalışmalarda planına göre ilerletilir (ürünler hazır,
servis edildi, kurye yolda...) ve bitince son hâline getirilir (ödendi, masa boş). Canlı siparişler DemoOrderMarks.IsLive ile
işaretlenir (Database/022). Geçmiş günler doğrudan son hâliyle yazılır. Her gün tek işlemde yazılır.
"""

import argparse
import datetime as dt
import json
import math
import os
import random
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))

DEFAULTS = {
    "sql_server": ".\\SQLEXPRESS",
    "database": "RestaurantAppDB",
    "company_id": 1,
    "backfill_days": 90,
    "orders_per_day": [25, 30],
    "weekend_factor": 1.2,
    "open_hour": 11,
    "last_order_hour": 22,
    "delivery_share": 0.35,
    # Gün sonu: her gün sabit saat ayarlı restoranın günü, günün bütün demo siparişleri yazılınca kapatılır
    "auto_close": True,
    "auto_close_from": "2026-12-03",   # bundan önceki günler otomatik kapatılmaz
    "auto_close_lookback_days": 3,     # bilgisayar kapalı kaldıysa geriye dönük en fazla bu kadar gün
    # Öğleden sonra (14:30-18:30) ek siparişler; bu günden önceki günlerin planı değişmez
    "afternoon_from": "2026-12-09",
    "afternoon_orders": [4, 6],
    # 2026-12-20'de salon 16, bahçe 8 masa oldu. Masa listesi günün planını değiştirdiği için bu güne kadar olan
    # günler eski masalarla üretilir; yoksa yazılmış (ve kapatılmış) günlere fazladan sipariş eklenirdi.
    # Masa eklenip çıkarılırsa buraya bir satır eklenir: (son gün, o güne kadarki masalar).
    "tables_until": [["2026-12-20", [7, 9, 10, 11, 12, 13, 15, 16]]],
    # Günlük ciro tabanı (kullanıcı isteği, 2026-12-23): bu günden itibaren günün cirosu hedefin altında kalırsa
    # hedefe ulaşana kadar ek sipariş eklenir. Hedef her gün bu aralıktan seçilir (hafta sonu weekend_factor ile).
    "revenue_from": "2026-12-24",
    "revenue_target": [20000, 25000],
    "revenue_max_extra": 40,
}

CHANNELS = [("Telefon", 0.25), ("GelAl", 0.15), ("Yemeksepeti", 0.25), ("Getir", 0.2), ("Trendyol", 0.15)]
CHANNEL_LABEL = {"Telefon": "Telefon", "GelAl": "Gel-Al", "Yemeksepeti": "Yemeksepeti", "Getir": "Getir", "Trendyol": "Trendyol Yemek"}
PLATFORMS = {"Yemeksepeti": "YS", "Getir": "GT", "Trendyol": "TY"}
FIRST = ["Ahmet", "Mehmet", "Ayşe", "Fatma", "Emre", "Zeynep", "Can", "Elif", "Burak", "Selin", "Murat", "Deniz", "Ece", "Kerem", "Merve", "Onur"]
LAST = ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Arslan", "Doğan", "Koç", "Aydın", "Öztürk", "Kurt", "Polat"]
STREETS = ["Atatürk Cad.", "Cumhuriyet Mah. Gül Sok.", "Yeni Mah. Lale Sok.", "İstasyon Cad.", "Bahçelievler Mah. Çınar Sok.", "Merkez Mah. Okul Sok."]
NOTES = ["Az acılı olsun", "Soğansız", "Yanına ekstra ekmek", "Çocuk için küçük porsiyon", "Sos ayrı gelsin", "Buzsuz içecek"]
RETURN_REASONS = ["Müşteri vazgeçti", "Yanlış ürün girildi", "Ürün soğuk geldi"]
CANCEL_REASONS = ["Müşteri iptal etti", "Adres bulunamadı", "Platform iptali"]


# ---------------------------------------------------------------- sqlcmd

def sql(cfg, text, fetch=False):
    with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False, encoding="utf-8") as f:
        f.write("SET NOCOUNT ON; SET XACT_ABORT ON;\n" + text)
        path = f.name
    try:
        args = ["sqlcmd", "-S", cfg["sql_server"], "-E", "-I", "-d", cfg["database"], "-b", "-f", "65001", "-i", path]
        if fetch:
            args += ["-h", "-1", "-W", "-s", "\t"]
        r = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode:
            raise RuntimeError("SQL hatası:\n" + (r.stdout + r.stderr)[-2000:])
        if not fetch:
            return None
        return [line.split("\t") for line in r.stdout.splitlines() if line.strip()]
    finally:
        os.remove(path)


def q(s):
    """SQL metin sabiti."""
    return "NULL" if s is None else "N'" + str(s).replace("'", "''") + "'"


def ts(t):
    return "NULL" if t is None else "'" + t.strftime("%Y-%m-%dT%H:%M:%S") + "'"


def money(v):
    return "NULL" if v is None else f"{v:.2f}"


# ---------------------------------------------------------------- restoran bilgileri

def load_company(cfg):
    cid = int(cfg["company_id"])
    if not sql(cfg, f"SELECT Id FROM dbo.Companies WHERE Id = {cid}", fetch=True):
        raise SystemExit(f"Şirket {cid} bulunamadı.")
    if sql(cfg, "SELECT CASE WHEN OBJECT_ID(N'dbo.DemoOrderMarks') IS NULL THEN 0 ELSE 1 END", fetch=True)[0][0].strip() != "1":
        raise SystemExit("DemoOrderMarks tablosu yok. Önce Database/015_DemoOrderMarks.sql betiğini çalıştırın.")
    if sql(cfg, "SELECT CASE WHEN COL_LENGTH(N'dbo.DemoOrderMarks', N'IsLive') IS NULL THEN 0 ELSE 1 END", fetch=True)[0][0].strip() != "1":
        raise SystemExit("DemoOrderMarks.IsLive sütunu yok. Önce Database/022_DemoOrderMarks_IsLive.sql betiğini çalıştırın.")
    products = [(int(r[0]), float(r[1])) for r in sql(cfg,
        f"SELECT p.ProductId, p.Price FROM dbo.AppProducts p JOIN dbo.AppCategories c ON c.CategoryId = p.CategoryId "
        f"WHERE p.CompanyId = {cid} AND p.IsActive = 1 AND c.IsActive = 1 AND p.Price > 0 ORDER BY p.ProductId", fetch=True)]
    tables = [int(r[0]) for r in sql(cfg, f"SELECT TableId FROM dbo.AppTables WHERE CompanyId = {cid} AND IsActive = 1 ORDER BY TableId", fetch=True)]
    users = {}
    for r in sql(cfg, f"SELECT UserId, Role FROM dbo.AppUsers WHERE CompanyId = {cid} AND IsActive = 1", fetch=True):
        users.setdefault(r[1].strip(), []).append(int(r[0]))
    rates = {r[0].strip(): float(r[1]) for r in sql(cfg, f"SELECT Channel, CommissionRate FROM dbo.ChannelSettings WHERE CompanyId = {cid}", fetch=True)}
    if not products:
        raise SystemExit("Aktif kategoride fiyatı olan aktif ürün yok; önce menüyü doldurun.")
    servers = users.get("Garson", []) + users.get("Kasiyer", []) or users.get("Admin", [])
    cashiers = users.get("Kasiyer", []) + users.get("Admin", []) or servers
    return {"id": cid, "products": products, "tables": tables, "servers": servers, "cashiers": cashiers,
            "couriers": users.get("Kurye", []), "rates": rates}


def product_weights(company):
    """Her ürüne sabit bir popülerlik (şirket ve ürün koduna bağlı, her gün aynı)."""
    w = {}
    for pid, price in company["products"]:
        r = random.Random(f"pop-{company['id']}-{pid}")
        w[pid] = r.lognormvariate(0, 0.8) / (1 + price / 400)
    return w


# ---------------------------------------------------------------- gün üretimi

def order_times(rng, day, n, cfg):
    """Öğle (12-14) ve akşam (19-21) yoğunluklu sipariş saatleri."""
    out = []
    start, last = cfg["open_hour"], cfg["last_order_hour"]
    while len(out) < n:
        peak = rng.random()
        if peak < 0.38:
            h = rng.gauss(13.0, 0.9)
        elif peak < 0.85:
            h = rng.gauss(20.0, 1.1)
        else:
            h = rng.uniform(start, last + 0.9)
        if start <= h < last + 1:
            out.append(dt.datetime.combine(day, dt.time()) + dt.timedelta(hours=h))
    return sorted(t.replace(second=rng.randint(0, 59), microsecond=0) for t in out)


def pick_items(rng, company, weights, k_max=5):
    pids = [p for p, _ in company["products"]]
    price = dict(company["products"])
    n = min(len(pids), max(1, min(k_max, int(rng.expovariate(0.55)) + 1)))
    chosen = set()
    while len(chosen) < n:
        chosen.add(rng.choices(pids, weights=[weights[p] for p in pids])[0])
    return [(pid, rng.choices([1, 2, 3], weights=[70, 24, 6])[0], price[pid]) for pid in chosen]


def prep_minutes(rng, t):
    busy = 1.2 if (12 <= t.hour < 14 or 19 <= t.hour < 21) else 1.0
    return max(4.0, min(40.0, rng.lognormvariate(math.log(7 * busy), 0.3)))


def tables_on(cfg, company, day):
    """O gün kullanılan masalar (bkz. tables_until); liste yalnız demo şirket içindir."""
    if company["id"] == DEFAULTS["company_id"]:
        for last_day, tables in sorted(cfg.get("tables_until") or []):
            if day <= dt.date.fromisoformat(last_day):
                return tables
    return company["tables"]


def build_day(cfg, company, weights, day):
    company = dict(company, tables=tables_on(cfg, company, day))
    rng = random.Random(f"demo-{company['id']}-{day.isoformat()}")
    lo, hi = cfg["orders_per_day"]
    n = rng.randint(lo, hi)
    if day.weekday() >= 5:
        n = int(round(n * cfg["weekend_factor"]))
    times = order_times(rng, day, n, cfg)
    table_free = {t: dt.datetime.min for t in company["tables"]}
    orders = []
    closing = dt.datetime.combine(day, dt.time()) + dt.timedelta(hours=cfg["last_order_hour"] + 1)
    for t0 in times:
        delivery = rng.random() < cfg["delivery_share"] or not company["tables"]
        table = None
        if not delivery:
            free = [tb for tb, until in table_free.items() if until <= t0]
            if free:
                table = rng.choice(free)
            else:
                # Bütün masalar doluysa müşteri ilk boşalan masaya oturur; kapanışa kalırsa paket sipariş olur
                table = min(table_free, key=table_free.get)
                t0 = table_free[table] + dt.timedelta(minutes=rng.uniform(1, 6))
                if t0 >= closing:
                    delivery = True
        orders.append(make_delivery(rng, cfg, company, weights, t0) if delivery else make_table(rng, company, weights, t0.replace(microsecond=0), table, table_free))
    orders += afternoon_orders(cfg, company, weights, day, orders)
    orders += revenue_orders(cfg, company, weights, day, orders)
    return orders


def order_value(o):
    """Siparişin ciroya giren tutarı (iptaller ve iade edilen ürünler hariç)."""
    if o["status"] == "İptal":
        return 0.0
    return sum(l["qty"] * l["price"] for l in o["lines"] if not l["returned"])


def revenue_orders(cfg, company, weights, day, orders):
    """Günün cirosu hedefin altındaysa hedefe ulaşana kadar sipariş ekler (bkz. revenue_from). afternoon_orders gibi
    planın sonuna eklenir ve ayrı tohum kullanır; önceden yazılmış siparişlerin sırası değişmez."""
    since = cfg.get("revenue_from")
    if not since or day < dt.date.fromisoformat(since):
        return []
    rng = random.Random(f"demo-ciro-{company['id']}-{day.isoformat()}")
    lo, hi = cfg.get("revenue_target", [20000, 25000])
    target = rng.uniform(lo, hi) * (cfg["weekend_factor"] if day.weekday() >= 5 else 1.0)
    total = sum(order_value(o) for o in orders)
    busy = [(o["table"], o["created"], o["completed"] + dt.timedelta(minutes=8)) for o in orders if o["type"] == "Masa"]
    out = []
    while total < target and len(out) < cfg.get("revenue_max_extra", 40):
        t0 = order_times(rng, day, 1, cfg)[0]
        until = t0 + dt.timedelta(hours=2)
        free = [tb for tb in company["tables"] if not any(b[0] == tb and b[1] < until and b[2] > t0 for b in busy)]
        if free and rng.random() >= cfg["delivery_share"]:
            table = rng.choice(free)
            o = make_table(rng, company, weights, t0, table, {})
            busy.append((table, o["created"], o["completed"] + dt.timedelta(minutes=8)))
        else:
            o = make_delivery(rng, cfg, company, weights, t0)
        out.append(o)
        total += order_value(o)
    return out


def afternoon_orders(cfg, company, weights, day, orders):
    """Öğle ile akşam arasına (14:30-18:30) birkaç sipariş ekler; yoksa ekran saatlerce boş kalır. Ana planın sonuna
    eklenir ve ayrı tohum kullanır, böylece önceden yazılmış siparişlerin sırası (DemoOrderMarks.Slot) değişmez."""
    since = cfg.get("afternoon_from")
    if not since or day < dt.date.fromisoformat(since):
        return []
    rng = random.Random(f"demo-ogleden-sonra-{company['id']}-{day.isoformat()}")
    lo, hi = cfg.get("afternoon_orders", [4, 6])
    base = dt.datetime.combine(day, dt.time())
    times = sorted(base + dt.timedelta(hours=rng.uniform(14.5, 18.5), seconds=rng.randint(0, 59)) for _ in range(rng.randint(lo, hi)))
    busy = [(o["table"], o["created"], o["completed"] + dt.timedelta(minutes=8)) for o in orders if o["type"] == "Masa"]
    out = []
    for t0 in times:
        t0 = t0.replace(microsecond=0)
        until = t0 + dt.timedelta(hours=2)
        free = [tb for tb in company["tables"] if not any(b[0] == tb and b[1] < until and b[2] > t0 for b in busy)]
        if free and rng.random() >= cfg["delivery_share"]:
            table = rng.choice(free)
            o = make_table(rng, company, weights, t0, table, {})
            busy.append((table, o["created"], o["completed"] + dt.timedelta(minutes=8)))
        else:
            o = make_delivery(rng, cfg, company, weights, t0)
        out.append(o)
    return out


def make_table(rng, company, weights, t0, table, table_free):
    rounds = [(t0, pick_items(rng, company, weights))]
    # İkinci tur (CreateOrder açık siparişe ekler). Mutfak performansı siparişin açılışından son servise kadar ölçtüğü
    # için seyrek ve kısa aralıklı tutulur.
    if rng.random() < 0.1:
        rounds.append((t0 + dt.timedelta(minutes=rng.uniform(10, 20)), pick_items(rng, company, weights, 2)))
    lines, served, ready_all = [], t0, t0
    for t, items in rounds:
        ready = t + dt.timedelta(minutes=prep_minutes(rng, t))
        ready_all = max(ready_all, ready)
        served = max(served, ready + dt.timedelta(minutes=rng.uniform(0.5, 2.5)))
        for pid, qty, price in items:
            returned = rng.random() < 0.02
            lines.append({"pid": pid, "qty": qty, "price": price, "created": t, "returned": returned,
                          "reason": rng.choice(RETURN_REASONS) if returned else "Servis Edildi",
                          "ready_at": ready, "served_at": served})   # canlı yazım için (rng kullanmaz)
    value = sum(l["qty"] * l["price"] for l in lines if not l["returned"])
    pay_t = served + dt.timedelta(minutes=rng.uniform(20, 65))
    done_t = pay_t + dt.timedelta(minutes=rng.uniform(1, 6))
    table_free[table] = done_t + dt.timedelta(minutes=rng.uniform(2, 8))

    r = rng.random()
    cash = card = meal = 0.0
    if r < 0.33:
        cash, ptype = value, "Nakit"
    elif r < 0.83:
        card, ptype = value, "Kredi Kartı"
    elif r < 0.93:
        meal, ptype = value, "Yemek Kartı"
    else:
        cash = round(value * rng.uniform(0.3, 0.7), 0)
        card, ptype = value - cash, "Parçalı Ödeme"
    for l in lines:
        l["paid"] = 0 if l["returned"] else l["qty"]
    return {
        "user": rng.choice(company["servers"]), "table": table, "type": "Masa", "status": "Tamamlandı", "created": t0,
        "ready": ready_all, "delivered": served, "completed": done_t, "total": 0.0, "cash": cash, "card": card, "meal": meal, "online": None,
        "ptype": ptype, "priority": rng.random() < 0.05, "note": rng.choice(NOTES) if rng.random() < 0.1 else None, "lines": lines,
    }


def make_delivery(rng, cfg, company, weights, t0):
    channel = rng.choices([c for c, _ in CHANNELS], weights=[w for _, w in CHANNELS])[0]
    platform = channel in PLATFORMS
    pickup = channel == "GelAl"
    items = pick_items(rng, company, weights, 4)
    ready = t0 + dt.timedelta(minutes=prep_minutes(rng, t0))
    lines = [{"pid": pid, "qty": qty, "price": price, "created": t0, "returned": False, "reason": "Servis Edildi", "ready_at": ready, "served_at": None}
             for pid, qty, price in items]
    value = sum(l["qty"] * l["price"] for l in lines)

    if platform:
        plan = "Online" if rng.random() < 0.8 else "KapidaKart"
    elif pickup:
        plan = rng.choice(["KapidaNakit", "KapidaKart"])
    else:
        plan = rng.choices(["KapidaNakit", "KapidaKart"], weights=[55, 45])[0]

    o = {
        "user": rng.choice(company["cashiers"]), "table": None, "type": "PaketServis", "created": t0, "channel": channel,
        "plan": plan, "rate": company["rates"].get(channel, 0.0) if platform else None,
        "external": f"{PLATFORMS[channel]}-{rng.randint(1000000, 9999999)}" if platform else None,
        "customer": f"{rng.choice(FIRST)} {rng.choice(LAST)}", "phone": f"0500 000 {rng.randint(10, 99)} {rng.randint(10, 99)}",
        "address": None if pickup else f"{rng.choice(STREETS)} No:{rng.randint(1, 60)} D:{rng.randint(1, 12)}",
        "priority": rng.random() < 0.03, "note": rng.choice(NOTES) if rng.random() < 0.15 else None,
        "courier": None, "assigned": None, "out": None, "settled": None, "change": None,
        "cash": None, "card": None, "meal": None, "online": None, "lines": lines,
    }
    for l in lines:
        l["paid"] = 0

    if rng.random() < 0.03:   # iptal
        o.update(status="İptal", cancel=rng.choice(CANCEL_REASONS), ready=None, delivered=None, completed=t0 + dt.timedelta(minutes=rng.uniform(3, 15)),
                 total=value, ptype=None)
        for l in lines:
            l["reason"] = None
        return o

    o["cancel"] = None
    o["ready"] = ready
    if plan == "Online":
        o.update(online=value, total=0.0, ptype="Online - " + CHANNEL_LABEL[channel])
    if pickup:
        done = ready + dt.timedelta(minutes=rng.uniform(3, 20))
    else:
        if company["couriers"]:
            o["courier"] = rng.choice(company["couriers"])
            o["assigned"] = ready - dt.timedelta(minutes=rng.uniform(1, 6))
        o["out"] = ready + dt.timedelta(minutes=rng.uniform(1, 4))
        done = o["out"] + dt.timedelta(minutes=rng.uniform(10, 30))
    if plan != "Online":
        method = "Nakit" if plan == "KapidaNakit" else "Kart"
        if method == "Nakit":
            o["cash"] = value
            if rng.random() < 0.3:
                o["change"] = float(math.ceil(value / 100.0) * 100)
        else:
            o["card"] = value
        o.update(total=0.0, ptype=("Gişede " if pickup else "Kapıda ") + method)
    for l in lines:
        l["paid"] = l["qty"] if plan != "Online" else 0
    o.update(status="Tamamlandı", delivered=done, completed=done)
    if o["courier"]:
        o["settled"] = dt.datetime.combine(done.date(), dt.time(23, 40))
    return o


def order_cols(o, cid):
    return {
        "UserId": str(o["user"]), "TableId": "NULL" if o["table"] is None else str(o["table"]),
        "OrderType": q(o["type"]), "Status": q(o["status"]), "TotalAmount": money(o["total"]),
        "DeliveryAddress": q(o.get("address")), "CreatedDate": ts(o["created"]), "OrderNote": q(o["note"]),
        "DeliveredDate": ts(o["delivered"]), "CompletedDate": ts(o["completed"]),
        "CashAmount": money(o["cash"]) if o["cash"] else "NULL",
        "CreditCardAmount": money(o["card"]) if o["card"] else "NULL",
        "MealCardAmount": money(o["meal"]) if o["meal"] else "NULL",
        "PaymentType": q(o["ptype"]), "IsPriority": "1" if o["priority"] else "0", "CompanyId": str(cid),
        "OrderChannel": q(o.get("channel")), "CustomerName": q(o.get("customer")), "CustomerPhone": q(o.get("phone")),
        "ExternalOrderNo": q(o.get("external")), "DeliveryPaymentPlan": q(o.get("plan")),
        "OnlineAmount": money(o["online"]) if o.get("online") else "NULL", "ChangeFor": money(o.get("change")),
        "OutForDeliveryDate": ts(o.get("out")), "CancelReason": q(o.get("cancel")),
        "CourierId": "NULL" if not o.get("courier") else str(o["courier"]), "CourierAssignedDate": ts(o.get("assigned")),
        "CourierSettledDate": ts(o.get("settled")), "CommissionRate": money(o.get("rate")), "ReadyDate": ts(o.get("ready")),
    }


def lines_sql(o, order_ref):
    return [
        "INSERT INTO dbo.AppOrderDetails (OrderId, ProductId, Quantity, UnitPrice, IsReturned, ReturnReason, PaidQuantity, CreatedDate, KitchenPrintedQuantity) "
        f"VALUES ({order_ref}, {l['pid']}, {l['qty']}, {l['price']:.2f}, {1 if l['returned'] else 0}, {q(l['reason'])}, {l['paid']}, {ts(l['created'])}, {l['qty']});"
        for l in o["lines"]]


def insert_sql(cid, day, slot, o, live):
    cols = order_cols(o, cid)
    out = [f"INSERT INTO dbo.AppOrders ({', '.join(cols)}) VALUES ({', '.join(cols.values())}); SET @o = SCOPE_IDENTITY();"]
    out += lines_sql(o, "@o")
    out.append(f"INSERT INTO dbo.DemoOrderMarks (OrderId, CompanyId, OrderDay, Slot, IsLive) VALUES (@o, {cid}, '{day.isoformat()}', {slot}, {1 if live else 0});")
    if live and o["table"] is not None:   # OrderController.CreateOrder masayı doldurur
        out.append(f"UPDATE dbo.AppTables SET Status = N'Dolu' WHERE TableId = {o['table']} AND CompanyId = {cid};")
    return out


def update_sql(cid, order_id, o, live):
    """Canlı siparişi planındaki yeni hâline getirir (OrderId korunur, satırlar yeniden yazılır).
    Sipariş bu arada uygulamadan kapatıldı ya da iptal edildiyse (ör. POS'tan ödeme alındı) dokunulmaz, yalnız işareti kalkar."""
    cols = order_cols(o, cid)
    out = [f"IF EXISTS (SELECT 1 FROM dbo.AppOrders WHERE OrderId = {order_id} AND CompanyId = {cid} AND Status NOT IN (N'Tamamlandı', N'İptal'))",
           "BEGIN",
           f"UPDATE dbo.AppOrders SET {', '.join(k + ' = ' + v for k, v in cols.items())} WHERE OrderId = {order_id} AND CompanyId = {cid};",
           f"DELETE FROM dbo.AppOrderDetails WHERE OrderId = {order_id};"]
    out += lines_sql(o, str(order_id))
    out.append(f"UPDATE dbo.DemoOrderMarks SET IsLive = {1 if live else 0} WHERE OrderId = {order_id};")
    if not live and o["table"] is not None:
        # TableController ödeme alınınca masayı boşaltır; masada başka açık sipariş kaldıysa dolu kalır
        out.append(f"UPDATE dbo.AppTables SET Status = N'Bos' WHERE TableId = {o['table']} AND CompanyId = {cid} "
                   f"AND NOT EXISTS (SELECT 1 FROM dbo.AppOrders x WHERE x.TableId = {o['table']} AND x.CompanyId = {cid} "
                   f"AND x.OrderId <> {order_id} AND x.Status NOT IN (N'Tamamlandı', N'İptal'));")
    out += ["END", f"ELSE UPDATE dbo.DemoOrderMarks SET IsLive = 0 WHERE OrderId = {order_id};"]
    return out


def live_state(o, now):
    """Henüz bitmemiş siparişin `now` anındaki hâli: uygulamanın o ana kadar yazacağı değerler.
    Masa: Hazırlanıyor -> (bütün ürünler hazır) Hazır -> Servis Edildi; ödeme gelene kadar tutar TotalAmount'ta bekler.
    Paket: Hazırlanıyor -> Hazır -> (kurye çıktı) Yolda. İade ve iptal ancak bitişte görünür."""
    s = dict(o)
    lines = []
    for l in o["lines"]:
        if l["created"] > now:
            continue   # ikinci tur henüz eklenmedi
        if l.get("served_at") and l["served_at"] <= now:
            reason = "Servis Edildi"
        elif l.get("ready_at") and l["ready_at"] <= now:
            reason = "Hazır"
        else:
            reason = None
        lines.append(dict(l, returned=False, paid=0, reason=reason))
    s["lines"] = lines
    value = sum(l["qty"] * l["price"] for l in lines)
    reasons = {l["reason"] for l in lines}
    all_ready = None not in reasons
    served_times = [l["served_at"] for l in lines if l["reason"] == "Servis Edildi"]

    s.update(completed=None, cash=None, card=None, meal=None, settled=None, change=None, cancel=None,
             ready=max(l["ready_at"] for l in lines) if all_ready and lines else None)
    if o["type"] == "Masa":
        s.update(status="Servis Edildi" if reasons == {"Servis Edildi"} else "Hazır" if all_ready else "Hazırlanıyor",
                 delivered=max(served_times) if served_times else None, total=value, ptype=None)
    else:
        out_at = o.get("out") if o.get("out") and o["out"] <= now else None
        assigned = o.get("assigned") if o.get("assigned") and o["assigned"] <= now else None
        online = o.get("online")
        s.update(status="Yolda" if out_at else "Hazır" if all_ready else "Hazırlanıyor", out=out_at,
                 courier=o.get("courier") if assigned else None, assigned=assigned, delivered=None,
                 total=0.0 if online else value, online=online, ptype=o["ptype"] if online else None)
    return s


# ---------------------------------------------------------------- komutlar

def existing_marks(cfg, cid, first_day):
    """gün -> {sıra: (OrderId, canlı mı)}"""
    out = {}
    rows = sql(cfg, f"SELECT OrderDay, Slot, OrderId, CAST(IsLive AS INT) FROM dbo.DemoOrderMarks WHERE CompanyId = {cid} AND OrderDay >= '{first_day.isoformat()}'", fetch=True)
    for r in rows:
        out.setdefault(dt.date.fromisoformat(r[0].strip()), {})[int(r[1])] = (int(r[2]), r[3].strip() == "1")
    return out


def generate(cfg, days, now):
    """Her günün planı tohumlu üretilir. Bitmiş siparişler son hâliyle yazılır; açılış saati gelmiş ama bitmemiş siparişler
    o anki hâliyle yazılır ve sonraki çalışmalarda ilerletilir. Böylece gün içinde ekranlar canlı bir restoran gibi dolar."""
    company = load_company(cfg)
    cid = company["id"]
    weights = product_weights(company)
    have = existing_marks(cfg, cid, min(days))
    totals = {"yeni": 0, "biten": 0, "canli": 0}
    finished = {}   # gün -> o günün son demo siparişinin tamamlandığı an (gün sonu kapanışı bunu bekler)
    for day in days:
        plan = build_day(cfg, company, weights, day)
        finished[day] = max((o["completed"] for o in plan), default=dt.datetime.combine(day, dt.time()))
        marks = have.get(day, {})
        stmts, new_done, closed, live_new, live_upd = [], 0, 0, 0, 0
        for k, o in enumerate(plan):
            mark = marks.get(k)
            if o["completed"] <= now:
                if mark is None:
                    stmts += insert_sql(cid, day, k, o, live=False); new_done += 1
                elif mark[1]:
                    stmts += update_sql(cid, mark[0], o, live=False); closed += 1
            elif o["created"] <= now:
                state = live_state(o, now)
                if mark is None:
                    stmts += insert_sql(cid, day, k, state, live=True); live_new += 1
                elif mark[1]:
                    stmts += update_sql(cid, mark[0], state, live=True); live_upd += 1
        if not stmts:
            continue
        sql(cfg, "\n".join(["BEGIN TRANSACTION;", "DECLARE @o INT;"] + stmts + ["COMMIT;"]))
        totals["yeni"] += new_done + live_new
        totals["biten"] += new_done + closed
        totals["canli"] += live_new + live_upd
        parts = []
        if new_done:
            parts.append(f"{new_done} biten sipariş yazıldı")
        if closed:
            parts.append(f"{closed} açık sipariş kapandı")
        if live_new:
            parts.append(f"{live_new} yeni sipariş açıldı")
        if live_upd:
            parts.append(f"{live_upd} açık sipariş ilerletildi")
        pending = sum(1 for o in plan if o["created"] > now)
        print(f"{day.isoformat()}: " + ", ".join(parts) + (f"; {pending} sipariş saati gelince açılacak" if pending else ""))
    if not any(totals.values()):
        print("Eklenecek yeni sipariş yok.")
    return finished


def main():
    ap = argparse.ArgumentParser(description="LezzetPOS demo sipariş üreticisi")
    ap.add_argument("--config", default=os.path.join(HERE, "config.json"))
    ap.add_argument("--gun", help="yalnız bu günü üret (YYYY-MM-DD)")
    ap.add_argument("--sil", action="store_true", help="bu restoranın bütün demo siparişlerini sil")
    ap.add_argument("--durum", action="store_true", help="üretilen gün ve sipariş sayısını göster")
    args = ap.parse_args()

    cfg = dict(DEFAULTS)
    if os.path.exists(args.config):
        with open(args.config, encoding="utf-8") as f:
            cfg.update(json.load(f))
    cid = int(cfg["company_id"])

    if args.sil:
        n = sql(cfg, f"SELECT COUNT(*) FROM dbo.DemoOrderMarks WHERE CompanyId = {cid}", fetch=True)[0][0]
        sql(cfg, f"""BEGIN TRANSACTION;
DECLARE @ids TABLE (OrderId INT PRIMARY KEY);
INSERT INTO @ids SELECT m.OrderId FROM dbo.DemoOrderMarks m JOIN dbo.AppOrders o ON o.OrderId = m.OrderId WHERE m.CompanyId = {cid} AND o.CompanyId = {cid};
DELETE FROM dbo.AppOrderDetails WHERE OrderId IN (SELECT OrderId FROM @ids);
DELETE FROM dbo.AppOrders WHERE OrderId IN (SELECT OrderId FROM @ids);
COMMIT;""")
        print(f"{n.strip()} demo sipariş silindi.")
        return
    if args.durum:
        r = sql(cfg, f"SELECT COUNT(DISTINCT OrderDay), COUNT(*), MIN(OrderDay), MAX(OrderDay) FROM dbo.DemoOrderMarks WHERE CompanyId = {cid}", fetch=True)[0]
        print(f"Şirket {cid}: {r[0]} gün, {r[1]} demo sipariş ({r[2]} – {r[3]})")
        return

    now = dt.datetime.now()
    if args.gun:
        days = [dt.date.fromisoformat(args.gun)]
    else:
        end = now.date()
        start = end - dt.timedelta(days=int(cfg["backfill_days"]))
        days = [start + dt.timedelta(days=k) for k in range((end - start).days + 1)]
    finished = generate(cfg, days, now)
    if not args.gun:
        update_forecast()
        if cfg.get("auto_close"):
            auto_close(cfg, finished, now)


def update_forecast():
    """Satış Tahmini sayfası kendiliğinden güncel kalsın: sayfadaki tahmin eskiyse tahmin programını çalıştırır.
    Site kapalıysa ya da tahmin programı kurulu değilse sessizce geçer; sonraki çalışmada yeniden dener."""
    folder = os.path.join(HERE, "..", "sales-forecast")
    py = os.path.join(folder, ".venv", "Scripts", "python.exe")
    if not (os.path.exists(py) and os.path.exists(os.path.join(folder, "config.json"))):
        return
    try:
        r = subprocess.run([py, "sales_forecast.py", "--gerekirse"], cwd=folder, capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=900,
                           env={**os.environ, "PYTHONIOENCODING": "utf-8"})
        out = (r.stdout or "").strip()
        if r.returncode != 0:
            print("Satış tahmini hata verdi:", ((r.stderr or "").strip().splitlines() or ["?"])[-1])
        elif out:
            lines = out.splitlines()
            print(lines[0] if len(lines) == 1 else lines[0] + " " + lines[-1])
    except Exception as e:
        print("Satış tahmini çalıştırılamadı:", e)


def auto_close(cfg, finished, now):
    """Gün sonunu kendiliğinden kapatır (kullanıcının isteği: restoran her gün 23:00'te kapanır).
    Gün Sonu ayarı "her gün sabit saatte" olan işletmede, süresi dolmuş ve henüz kapatılmamış günleri,
    o günün bütün demo siparişleri yazıldıktan sonra kapatır. Gerçek sayım olmadığı için sayılan nakit =
    beklenen nakit yazılır ve nota bunun otomatik olduğu eklenir. Sunucu (site) üzerinden yapılır; site kapalıysa
    sessizce geçer, sonraki çalışmada tekrar dener. Giriş bilgisi satış tahmini aracının config.json'ındaki
    yönetici hesabıdır."""
    folder = os.path.join(HERE, "..", "sales-forecast")
    path = os.path.join(folder, "config.json")
    if not os.path.exists(path):
        return
    sys.path.insert(0, os.path.join(HERE, ".."))
    from lezzet_common.server import LezzetPosClient
    import requests
    with open(path, encoding="utf-8") as f:
        acc = json.load(f)
    api = LezzetPosClient(acc["server_url"], acc["username"], acc["password"], acc.get("verify_ssl", True),
                          "lezzet-demo-gun-sonu", "Gün sonu için yönetici hesabı gerekir.", quiet=True)
    try:
        report = api.get("/DailyReport/GetReport")["data"]
    except requests.exceptions.RequestException:
        print("Gün sonu: site açık değil, sonraki çalışmada yeniden denenecek.")
        return
    except Exception as e:
        print("Gün sonu kontrol edilemedi:", e)
        return
    if report["settings"]["mode"] != "sabit":
        return   # elle modda gün, kasa sayıldığında kapanır; otomatik kapatılmaz

    today = dt.date.fromisoformat(report["today"])
    first = max(dt.date.fromisoformat(cfg["auto_close_from"]), today - dt.timedelta(days=int(cfg["auto_close_lookback_days"])))
    day = first
    while day <= today:
        try:
            r = api.get(f"/DailyReport/GetReport?date={day.isoformat()}")["data"]
            ended = not r["period"]["isOpen"]
            all_written = finished.get(day, dt.datetime.min) <= now
            if r["closing"] is None and ended and all_written:
                expected = r["cashDrawer"]["expectedWithoutOpening"]
                res = api.post("/DailyReport/CloseDay", data={
                    "date": day.isoformat(), "openingCash": "0", "countedCash": str(expected),
                    "note": f"Otomatik kapanış ({report['settings']['time']}): demo restoran, kasa sayılmadı; sayılan = beklenen."})
                print(f"Gün sonu {day.isoformat()} kapatıldı: satış {r['summary']['grossSales']:.2f} TL, kasada {expected:.2f} TL. {res.get('message', '')}")
            elif r["closing"] is None and ended and not all_written:
                print(f"Gün sonu {day.isoformat()}: son demo siparişler yazılınca kapatılacak.")
        except Exception as e:
            print(f"Gün sonu {day.isoformat()} kapatılamadı:", e)
        day += dt.timedelta(days=1)


if __name__ == "__main__":
    sys.exit(main())
