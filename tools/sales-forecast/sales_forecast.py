"""LezzetPOS ürün bazında ertesi gün satış tahmini (M4).

TÜBİTAK 2209-A önerisindeki M4 tanımına göre:
- Hedef: ürün bazında ertesi gün satılması beklenen porsiyon sayısı.
- Yöntemler: "geçen haftanın aynı günü" ve "hareketli ortalama" temel yöntemleri ile gradyan artırmalı ağaç (GBDT).
- Yalnız tahmin anında bilinen özellikler kullanılır (haftanın günü, geçmiş satışlar).
- Kronolojik ayrım: en son dönem test; model ve pencere seçimi yalnız geliştirme dönemindeki doğrulama
  bölümünde yapılır. Bütün yöntemler aynı ürün ve günlerde karşılaştırılır.
- Birincil ölçüt MAE. MAPE yalnız test döneminde sıfır satışı olmayan serilerde ek ölçüttür.
  Göreli iyileşme = 100 × (MAE_temel − MAE_model) / MAE_temel; temel MAE sıfırsa mutlak fark raporlanır.
- Ürünün satışta olmadığı / tükendiği günler (stok kaydı) ve işletmenin kapalı olduğu günler (hiç satış yok)
  işaretlenir; bu günlerin satışı gerçek talebi göstermediği için eğitimde ve değerlendirmede kullanılmaz.
- Geçmiş yetersizse yalnız basit yöntemler karşılaştırılır; satış yoksa başarım raporlanmaz.
- Tahmin yalnız öneridir; sistemdeki hiçbir kaydı (üretim, stok, fiyat) değiştirmez.

Kullanım:
  python sales_forecast.py                 # sunucudan geçmişi al, değerlendir, tahmini gönder
  python sales_forecast.py --dry-run       # gönderme, yalnız raporu yazdır ve logs/ altına kaydet
  python sales_forecast.py --csv satis.csv # başka bir sistemden alınmış geçmişle çevrimdışı değerlendirme
                                           # (sütunlar: tarih,urun,adet; tarih YYYY-MM-DD). Sunucuya gönderilmez.
"""

import argparse
import csv
import datetime as dt
import json
import math
import os
import sys
from collections import defaultdict

import numpy as np

METHODS = ["gecen_hafta", "hareketli_ort", "gbdt"]   # ForecastController.Methods ile aynı
METHOD_LABELS = {"gecen_hafta": "Geçen haftanın aynı günü", "hareketli_ort": "Hareketli ortalama", "gbdt": "Gradyan artırmalı ağaç"}
BASELINE = "gecen_hafta"

DEFAULTS = {
    "server_url": "https://localhost:44309",
    "verify_ssl": False,
    "username": "",
    "password": "",
    "history_days": 730,
    "day_closed_hour": 22,          # bu saatten sonra çalışırsa bugün tamamlanmış sayılır, tahmin yarın içindir
    "min_days_simple": 21,          # en az bu kadar açık gün: temel yöntemler değerlendirilir
    "min_days_model": 84,           # en az bu kadar açık gün: GBDT de eğitilir ve değerlendirilir
    "test_days": 28,                # en son bu kadar takvim günü test
    "validation_days": 28,          # testten önceki bu kadar gün doğrulama (seçim burada yapılır)
    "moving_average_windows": [7, 14, 28],
    "improvement_target_pct": 20,
    "log_dir": "logs",
    "random_seed": 42,
}


# ---------------------------------------------------------------- veri

class History:
    """Takvim günleri × ürünler satış matrisi ve işaretler."""

    def __init__(self, dates, product_ids, names, sales, unavailable, closed, active_now, available_now):
        self.dates = dates                    # [date], son tamamlanmış güne kadar
        self.product_ids = product_ids        # [int]
        self.names = names                    # {id: ad}
        self.Y = sales                        # P × N float; ürünün ilk satışından önce NaN
        self.unavail = unavailable            # P × N bool: o gün satışta değildi / tükendi
        self.closed = closed                  # N bool: işletme kapalı (hiç satış yok)
        self.active_now = active_now          # {id: menüde aktif mi}
        self.available_now = available_now    # {id: şu an satışta mı}
        # Kullanılabilir günlerin önek toplamları: hareketli ortalama ve geçmiş ortalaması O(1)
        P, N = sales.shape
        self.U = (~np.isnan(sales)) & (~unavailable) & (~closed[None, :]) if N else np.zeros((P, 0), dtype=bool)
        V = np.where(self.U, np.nan_to_num(sales), 0.0)
        self.cs = np.concatenate([np.zeros((P, 1)), np.cumsum(V, axis=1)], axis=1)
        self.cc = np.concatenate([np.zeros((P, 1)), np.cumsum(self.U, axis=1)], axis=1)
        self.first_idx = [int(np.argmax(~np.isnan(sales[p]))) if N and not np.all(np.isnan(sales[p])) else None for p in range(P)]

    @property
    def n(self):
        return len(self.dates)

    def valid_target(self, p, i):
        """Bu gün/ürün değerlendirmede ve eğitimde kullanılabilir mi."""
        return (not self.closed[i]) and (not self.unavail[p, i]) and not math.isnan(self.Y[p, i])


def build_history(products, sales_rows, stock_events, last_day, history_days):
    """products: [{productId,name,isActive,isAvailable}], sales_rows: [(date, productId, qty)],
    stock_events: [(datetime, productId, isAvailable)]."""
    first_day = last_day - dt.timedelta(days=history_days - 1)
    sales_rows = [r for r in sales_rows if first_day <= r[0] <= last_day]
    if sales_rows:
        first_day = max(first_day, min(r[0] for r in sales_rows))
    dates = [first_day + dt.timedelta(days=k) for k in range((last_day - first_day).days + 1)] if sales_rows else []
    index = {d: k for k, d in enumerate(dates)}

    names = {p["productId"]: p["name"] for p in products}
    active_now = {p["productId"]: bool(p.get("isActive", True)) for p in products}
    available_now = {p["productId"]: bool(p.get("isAvailable", True)) for p in products}
    sold_ids = sorted({r[1] for r in sales_rows})
    product_ids = sorted(set(sold_ids) | {p["productId"] for p in products if active_now[p["productId"]]})
    pidx = {pid: k for k, pid in enumerate(product_ids)}

    P, N = len(product_ids), len(dates)
    Y = np.full((P, N), np.nan)
    first_sale = {}
    for d, pid, q in sales_rows:
        first_sale[pid] = min(first_sale.get(pid, d), d)
    for pid, d0 in first_sale.items():
        Y[pidx[pid], index[d0]:] = 0.0
    for d, pid, q in sales_rows:
        Y[pidx[pid], index[d]] += q

    # Stok: olaylar yeni durumu yazar. Günün başındaki durum ya da gün içindeki bir kapatma o günü işaretler.
    unavail = np.zeros((P, N), dtype=bool)
    by_product = defaultdict(list)
    for t, pid, avail in stock_events:
        if pid in pidx:
            by_product[pid].append((t, avail))
    for pid, events in by_product.items():
        events.sort()
        p = pidx[pid]
        state = not events[0][1]          # ilk olaydan önceki durum, olayın tersi
        e = 0
        for k, d in enumerate(dates):
            day_start = dt.datetime.combine(d, dt.time.min)
            day_end = day_start + dt.timedelta(days=1)
            while e < len(events) and events[e][0] < day_start:
                state = events[e][1]
                e += 1
            off = not state
            j = e
            while j < len(events) and events[j][0] < day_end:
                if not events[j][1]:
                    off = True
                j += 1
            unavail[p, k] = off

    closed = np.array([np.nansum(Y[:, k]) == 0 for k in range(N)], dtype=bool) if N else np.zeros(0, dtype=bool)
    return History(dates, product_ids, names, Y, unavail, closed, active_now, available_now)


# ---------------------------------------------------------------- yöntemler (i gününü yalnız i'den önceki verilerle tahmin eder)

def usable(h, p, i):
    return 0 <= i < h.n and bool(h.U[p, i])


def predict_last_week(h, p, i):
    j = i - 7
    return h.Y[p, j] if usable(h, p, j) else np.nan


def predict_moving_average(h, p, i, window):
    a = max(0, i - window)
    cnt = h.cc[p, i] - h.cc[p, a]
    return float((h.cs[p, i] - h.cs[p, a]) / cnt) if cnt > 0 else np.nan


def weekday(h, i):
    d = h.dates[0] + dt.timedelta(days=i)   # i == n (yarın) için de çalışır
    return d.weekday()


def features(h, p, i):
    def lag(k):
        return h.Y[p, i - k] if usable(h, p, i - k) else np.nan
    cnt = h.cc[p, i]
    first = h.first_idx[p]
    return [
        weekday(h, i),
        lag(1), lag(7), lag(14),
        predict_moving_average(h, p, i, 7),
        predict_moving_average(h, p, i, 28),
        float(h.cs[p, i] / cnt) if cnt > 0 else np.nan,
        float(h.unavail[p, i - 1]) if i - 1 >= 0 else np.nan,
        float(i - first) if first is not None and first < i else np.nan,
        p,
    ]


CATEGORICAL = [0, 9]   # haftanın günü, ürün


def gbdt_rows(h, days):
    X, y = [], []
    for i in days:
        for p in range(len(h.product_ids)):
            if h.valid_target(p, i):
                X.append(features(h, p, i))
                y.append(h.Y[p, i])
    return np.array(X, dtype=float), np.array(y, dtype=float)


def make_gbdt(params, n_products, seed):
    from sklearn.ensemble import HistGradientBoostingRegressor
    cat = [True] * 1 + [False] * 8 + [n_products < 250]
    return HistGradientBoostingRegressor(categorical_features=cat, random_state=seed, **params)


# Yalnız ortalamayı tahmin eden kayıplar (poisson, kare hata). "absolute_error" medyanı tahmin eder: az satılan ürünlerde
# medyan ortalamanın altında kaldığı için ürün bazında MAE'yi düşürür ama günlük toplamı her gün eksik tahmin eder
# (yapay veride toplam sapma temel yöntemlerin iki katı çıktı). Hazırlık için toplam önemli olduğundan aday değildir.
GBDT_GRID = [
    {"loss": "poisson", "learning_rate": 0.05, "max_leaf_nodes": 15, "max_iter": 300, "min_samples_leaf": 20},
    {"loss": "poisson", "learning_rate": 0.1, "max_leaf_nodes": 31, "max_iter": 200, "min_samples_leaf": 20},
    {"loss": "poisson", "learning_rate": 0.05, "max_leaf_nodes": 7, "max_iter": 400, "min_samples_leaf": 40},
    {"loss": "squared_error", "learning_rate": 0.05, "max_leaf_nodes": 15, "max_iter": 300, "min_samples_leaf": 20},
]


def predictions(h, days, method, settings, model=None):
    """{(p, i): tahmin} — NaN olanlar dahil değil."""
    out = {}
    if method == "gbdt":
        pts = [(p, i) for i in days for p in range(len(h.product_ids))]
        if not pts:
            return out
        X = np.array([features(h, p, i) for p, i in pts], dtype=float)
        pred = np.clip(model.predict(X), 0, None)
        for (p, i), v in zip(pts, pred):
            out[(p, i)] = float(v)
        return out
    for i in days:
        for p in range(len(h.product_ids)):
            v = predict_last_week(h, p, i) if method == "gecen_hafta" else predict_moving_average(h, p, i, settings["window"])
            if not math.isnan(v):
                out[(p, i)] = float(v)
    return out


# ---------------------------------------------------------------- değerlendirme

def common_points(h, days, preds_by_method):
    pts = [(p, i) for i in days for p in range(len(h.product_ids)) if h.valid_target(p, i)]
    return [pt for pt in pts if all(pt in preds for preds in preds_by_method.values())]


def mae(h, pts, preds):
    return float(np.mean([abs(preds[pt] - h.Y[pt]) for pt in pts])) if pts else None


def evaluate(h, pts, preds_by_method):
    result = {"points": len(pts), "mae": {}, "mape": {}, "mapeSeries": 0, "perProduct": []}
    for m, preds in preds_by_method.items():
        result["mae"][m] = round(mae(h, pts, preds), 4) if pts else None
    # MAPE: yalnız bu dönemde sıfır satışı olmayan seriler
    by_p = defaultdict(list)
    for p, i in pts:
        by_p[p].append((p, i))
    mape_pts = [pt for p, lst in by_p.items() if all(h.Y[x] > 0 for x in lst) for pt in lst]
    result["mapeSeries"] = len({p for p, _ in mape_pts})
    for m, preds in preds_by_method.items():
        result["mape"][m] = round(float(np.mean([abs(preds[pt] - h.Y[pt]) / h.Y[pt] * 100 for pt in mape_pts])), 2) if mape_pts else None
    # Günlük toplam: o gün bütün ürünlerin toplam satışı ile toplam tahmin (sayfadaki "tahmin ne kadar güvenilir" için)
    by_day = defaultdict(list)
    for p, i in pts:
        by_day[i].append((p, i))
    if by_day:
        result["dailyTotal"] = {
            "days": len(by_day),
            "meanActual": round(float(np.mean([sum(h.Y[x] for x in lst) for lst in by_day.values()])), 2),
            "mae": {m: round(float(np.mean([abs(sum(preds[x] for x in lst) - sum(h.Y[x] for x in lst)) for lst in by_day.values()])), 3)
                    for m, preds in preds_by_method.items()},
        }
    for p, lst in sorted(by_p.items(), key=lambda kv: -sum(h.Y[x] for x in kv[1])):
        pid = h.product_ids[p]
        result["perProduct"].append({
            "productId": pid, "name": h.names.get(pid, str(pid)), "points": len(lst),
            "actualTotal": int(sum(h.Y[x] for x in lst)),
            "mae": {m: round(mae(h, lst, preds), 3) for m, preds in preds_by_method.items()},
        })
    return result


def improvement(base, model):
    if base is None or model is None:
        return None
    if base > 0:
        return {"pct": round(100 * (base - model) / base, 2)}
    return {"absDiff": round(base - model, 4)}


def split_days(h, settings):
    """Kronolojik: [eğitim][doğrulama][test] takvim günleri. Veri azsa oranlı küçülür."""
    n = h.n
    test = min(settings["test_days"], max(7, n // 5))
    val = min(settings["validation_days"], max(7, n // 5))
    if n - test - val < 14:
        return None
    train_end = n - test - val
    return list(range(0, train_end)), list(range(train_end, n - test)), list(range(n - test, n))


def open_days(h, days):
    return [i for i in days if not h.closed[i]]


# ---------------------------------------------------------------- ana akış

def run(h, cfg, forecast_date, stock_log_since=None):
    seed = cfg["random_seed"]
    notes = []
    active_days = int((~h.closed).sum()) if h.n else 0
    total = int(np.nansum(h.Y)) if h.n else 0
    report = {
        "version": 1,
        "generatedAt": dt.datetime.now().isoformat(timespec="seconds"),
        "forecastDate": forecast_date.isoformat(),
        "historyStart": h.dates[0].isoformat() if h.n else None,
        "historyEnd": h.dates[-1].isoformat() if h.n else None,
        "calendarDays": h.n,
        "activeDays": active_days,
        "closedDays": int(h.closed.sum()) if h.n else 0,
        "totalPortions": total,
        "productCount": len([p for p in range(len(h.product_ids)) if h.n and not np.all(np.isnan(h.Y[p]))]),
        "stockOutProductDays": int(h.unavail.sum()) if h.n else 0,
        "stockLogSince": stock_log_since,
        "thresholds": {"minDaysSimple": cfg["min_days_simple"], "minDaysModel": cfg["min_days_model"]},
        "split": None, "selection": None, "validation": None, "test": None, "improvement": None,
        "targetPct": cfg["improvement_target_pct"], "targetMet": None,
        "methodLabels": METHOD_LABELS,
        "notes": notes,
    }

    if total == 0:
        level = "yok"
        notes.append("Satış kaydı yok; tahmin başarımı hesaplanmadı.")
    elif active_days < cfg["min_days_simple"]:
        level = "yok"
        notes.append(f"Satış olan gün sayısı ({active_days}) yöntem karşılaştırması için yetersiz (en az {cfg['min_days_simple']}); başarım raporlanmadı.")
    elif active_days < cfg["min_days_model"]:
        level = "basit"
        notes.append(f"Geçmiş sınırlı ({active_days} açık gün); yalnız temel yöntemler karşılaştırıldı. GBDT için en az {cfg['min_days_model']} açık gün gerekir.")
    else:
        level = "tam"
    if level != "tam":
        notes.append("Geçmiş kısa olduğundan mevsimsel etkilerin öğrenildiği söylenemez.")
    if stock_log_since is None:
        notes.append("Stok kaydı henüz yok; ürünün tükendiği günler ayırt edilemedi.")
    # Tahmin edilen gün son haftalarda genelde kapalıysa uyar (o günün tahmini anlamsız olabilir)
    same_days = [h.n - 7 * k for k in range(1, 5) if h.n - 7 * k >= 0]
    if same_days and sum(bool(h.closed[i]) for i in same_days) >= max(1, len(same_days) - 1):
        gun = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"][forecast_date.weekday()]
        notes.append(f"Tahmin edilen gün ({gun}) son haftalarda genelde kapalıydı; işletme açıksa tahmini dikkatle kullanın.")

    methods = ["gecen_hafta", "hareketli_ort"] + (["gbdt"] if level == "tam" else [])
    recommended = None
    window = cfg["moving_average_windows"][0]
    gbdt_params = None

    split = split_days(h, cfg) if level != "yok" else None
    if level != "yok" and split is None:
        level = "yok"
        notes.append("Eğitim, doğrulama ve test dönemlerine ayırmaya yetecek gün yok; başarım raporlanmadı.")
        methods = ["gecen_hafta", "hareketli_ort"]

    if split:
        train, val, test = split
        report["split"] = {
            "trainStart": h.dates[train[0]].isoformat(), "trainEnd": h.dates[train[-1]].isoformat(),
            "valStart": h.dates[val[0]].isoformat(), "valEnd": h.dates[val[-1]].isoformat(),
            "testStart": h.dates[test[0]].isoformat(), "testEnd": h.dates[test[-1]].isoformat(),
        }

        # 1) Seçim yalnız doğrulama döneminde: hareketli ortalama penceresi, GBDT ayarları, önerilen yöntem
        val_days = open_days(h, val)
        ma_scores = {}
        for w in cfg["moving_average_windows"]:
            pr = predictions(h, val_days, "hareketli_ort", {"window": w})
            pts = common_points(h, val_days, {"x": pr, "b": predictions(h, val_days, BASELINE, {})})
            ma_scores[w] = mae(h, pts, pr)
        scored = {w: s for w, s in ma_scores.items() if s is not None}
        if scored:
            window = min(scored, key=scored.get)

        val_preds = {
            "gecen_hafta": predictions(h, val_days, "gecen_hafta", {}),
            "hareketli_ort": predictions(h, val_days, "hareketli_ort", {"window": window}),
        }
        gbdt_scores = []
        if "gbdt" in methods:
            Xtr, ytr = gbdt_rows(h, open_days(h, train))
            best = None
            for params in GBDT_GRID:
                model = make_gbdt(params, len(h.product_ids), seed).fit(Xtr, ytr)
                pr = predictions(h, val_days, "gbdt", {}, model)
                pts = common_points(h, val_days, {**val_preds, "gbdt": pr})
                score = mae(h, pts, pr)
                gbdt_scores.append({"params": params, "mae": None if score is None else round(score, 4)})
                if score is not None and (best is None or score < best[0]):
                    best = (score, params, pr)
            if best:
                gbdt_params = best[1]
                val_preds["gbdt"] = best[2]
            else:
                methods.remove("gbdt")

        val_pts = common_points(h, val_days, val_preds)
        report["validation"] = evaluate(h, val_pts, val_preds)
        report["validation"].pop("perProduct", None)
        vm = {m: v for m, v in report["validation"]["mae"].items() if v is not None}
        recommended = min(vm, key=lambda m: (vm[m], METHODS.index(m))) if vm else BASELINE
        report["selection"] = {
            "movingAverageWindow": window,
            "movingAverageScores": {str(k): (None if v is None else round(v, 4)) for k, v in ma_scores.items()},
            "gbdtParams": gbdt_params,
            "gbdtScores": gbdt_scores,
            "recommendedBy": "doğrulama dönemi MAE",
        }

        # 2) Test: seçilen ayarlarla, model eğitim+doğrulama dönemiyle yeniden eğitilir; test bir kez ölçülür
        test_days = open_days(h, test)
        test_preds = {
            "gecen_hafta": predictions(h, test_days, "gecen_hafta", {}),
            "hareketli_ort": predictions(h, test_days, "hareketli_ort", {"window": window}),
        }
        if "gbdt" in methods:
            X, y = gbdt_rows(h, open_days(h, train + val))
            model = make_gbdt(gbdt_params, len(h.product_ids), seed).fit(X, y)
            test_preds["gbdt"] = predictions(h, test_days, "gbdt", {}, model)
        test_pts = common_points(h, test_days, test_preds)
        report["test"] = evaluate(h, test_pts, test_preds)
        if not test_pts:
            notes.append("Test döneminde bütün yöntemlerin tahmin üretebildiği ürün-gün yok; başarım raporlanmadı.")
            report["test"] = None
        else:
            base = report["test"]["mae"][BASELINE]
            report["improvement"] = {m: improvement(base, report["test"]["mae"][m]) for m in test_preds if m != BASELINE}
            if "gbdt" in test_preds and report["improvement"]["gbdt"] and "pct" in report["improvement"]["gbdt"]:
                report["targetMet"] = report["improvement"]["gbdt"]["pct"] >= cfg["improvement_target_pct"]
    else:
        recommended = BASELINE if h.n >= 7 else None

    # 3) Yarın için tahmin: bütün geçmişle
    forecast = []
    i = h.n
    model = None
    if "gbdt" in methods and gbdt_params:
        X, y = gbdt_rows(h, open_days(h, list(range(h.n))))
        model = make_gbdt(gbdt_params, len(h.product_ids), seed).fit(X, y)
    for p, pid in enumerate(h.product_ids):
        if not h.active_now.get(pid, True):
            continue
        if h.n == 0 or np.all(np.isnan(h.Y[p])):
            continue            # hiç satışı olmayan ürün için tahmin yapılmaz
        values = {
            "gecen_hafta": predict_last_week(h, p, i),
            "hareketli_ort": predict_moving_average(h, p, i, window),
        }
        if model is not None:
            values["gbdt"] = float(max(0.0, model.predict(np.array([features(h, p, i)], dtype=float))[0]))
        for m, v in values.items():
            if v is not None and not math.isnan(v):
                forecast.append({"ProductId": pid, "Method": m, "Predicted": round(float(v), 2)})

    if recommended and not any(f["Method"] == recommended for f in forecast):
        recommended = None
    report["dataLevel"] = level
    report["recommendedMethod"] = recommended
    return level, recommended, report, forecast


# ---------------------------------------------------------------- sunucu

class LezzetApi:
    def __init__(self, base_url, username, password, verify_ssl=True):
        import requests
        self.base_url = base_url.rstrip("/")
        self.username, self.password = username, password
        self.session = requests.Session()
        self.session.verify = verify_ssl
        self.token = None

    def login(self):
        r = self.session.post(f"{self.base_url}/Auth/ApiLogin", data={"Username": self.username, "Password": self.password}, timeout=20)
        r.raise_for_status()
        res = r.json()
        if not res.get("success"):
            raise RuntimeError(f"LezzetPOS girişi başarısız: {res.get('message')}")
        self.token = res["token"]

    def _request(self, method, path, **kwargs):
        if self.token is None:
            self.login()
        for attempt in range(2):
            r = self.session.request(method, f"{self.base_url}{path}", timeout=60, allow_redirects=False,
                                     headers={"Authorization": f"Bearer {self.token}", "X-Client-App": "lezzet-satis-tahmini",
                                              **kwargs.pop("headers", {})}, **kwargs)
            if r.status_code == 403:
                raise RuntimeError("Bu hesabın satış tahmini yetkisi yok (Admin rolü gerekir).")
            if r.status_code == 401 and attempt == 0:
                self.login()
                continue
            r.raise_for_status()
            res = r.json()
            if not res.get("success"):
                raise RuntimeError(res.get("message") or "Sunucu isteği reddetti.")
            return res
        raise RuntimeError("Yeniden giriş yapıldı ama sunucu isteği yine reddetti.")

    def latest_forecast_date(self):
        data = self._request("GET", "/Forecast/GetLatest")["data"]
        return dt.date.fromisoformat(data["forecastDate"]) if data else None

    def history(self, days):
        return self._request("GET", f"/Forecast/GetSalesHistory?days={int(days)}")["data"]

    def report(self, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        return self._request("POST", "/Forecast/ReportForecasts", data=body,
                             headers={"Content-Type": "application/json; charset=utf-8"})


def last_complete_day(now, closed_hour):
    return now.date() if now.hour >= closed_hour else now.date() - dt.timedelta(days=1)


def from_server(api, cfg):
    data = api.history(cfg["history_days"])
    now = dt.datetime.fromisoformat(data["now"])
    last_day = last_complete_day(now, cfg["day_closed_hour"])
    sales = [(dt.date.fromisoformat(s["date"]), s["productId"], s["quantity"]) for s in data["sales"]]
    sales = [s for s in sales if s[0] <= last_day]   # tamamlanmamış bugünün satışı kullanılmaz
    events = [(dt.datetime.fromisoformat(e["time"]), e["productId"], e["isAvailable"]) for e in data["stockEvents"]]
    h = build_history(data["products"], sales, events, last_day, cfg["history_days"])
    return h, last_day + dt.timedelta(days=1), data.get("stockLogSince")


def from_csv(path, cfg):
    rows, names = [], {}
    with open(path, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            name = r["urun"].strip()
            pid = names.setdefault(name, len(names) + 1)
            rows.append((dt.date.fromisoformat(r["tarih"].strip()), pid, float(r["adet"])))
    if not rows:
        raise SystemExit("CSV boş.")
    last_day = max(r[0] for r in rows)
    agg = defaultdict(float)
    for d, pid, q in rows:
        agg[(d, pid)] += q
    products = [{"productId": pid, "name": n, "isActive": True, "isAvailable": True} for n, pid in names.items()]
    h = build_history(products, [(d, p, q) for (d, p), q in agg.items()], [], last_day, cfg["history_days"])
    return h, last_day + dt.timedelta(days=1), None


def print_report(report, forecast, names):
    lab = METHOD_LABELS
    print(f"\nGeçmiş: {report['historyStart']} – {report['historyEnd']} | açık gün {report['activeDays']}, kapalı gün {report['closedDays']}, "
          f"{report['totalPortions']} porsiyon, {report['productCount']} ürün")
    print(f"Veri düzeyi: {report['dataLevel']} | önerilen yöntem: {lab.get(report['recommendedMethod'], '-')}")
    for n in report["notes"]:
        print("  not:", n)
    if report["split"]:
        s = report["split"]
        print(f"Dönemler: eğitim {s['trainStart']}–{s['trainEnd']}, doğrulama {s['valStart']}–{s['valEnd']}, test {s['testStart']}–{s['testEnd']}")
        print(f"Hareketli ortalama penceresi (doğrulamada seçildi): {report['selection']['movingAverageWindow']} gün")
    if report["test"]:
        t = report["test"]
        print(f"\nTEST ({t['points']} ürün-gün)            MAE      MAPE")
        for m, v in t["mae"].items():
            mp = t["mape"].get(m)
            print(f"  {lab[m]:<30} {v:>7.3f}  {('%6.1f%%' % mp) if mp is not None else '     -'}")
        for m, imp in (report["improvement"] or {}).items():
            if imp:
                txt = f"%{imp['pct']}" if "pct" in imp else f"mutlak fark {imp['absDiff']}"
                print(f"  {lab[m]} / geçen hafta: {txt}")
        if report["targetMet"] is not None:
            print(f"  %{report['targetPct']} iyileşme hedefi: {'sağlandı' if report['targetMet'] else 'sağlanmadı'}")
    print(f"\n{report['forecastDate']} tahmini ({len({f['ProductId'] for f in forecast})} ürün):")
    rec = report["recommendedMethod"]
    rows = sorted({f["ProductId"] for f in forecast}, key=lambda pid: -max([f["Predicted"] for f in forecast if f["ProductId"] == pid and f["Method"] == rec] or [0]))
    for pid in rows[:15]:
        vals = {f["Method"]: f["Predicted"] for f in forecast if f["ProductId"] == pid}
        print(f"  {names.get(pid, pid)[:28]:<28} " + "  ".join(f"{m}={vals[m]:.1f}" for m in METHODS if m in vals))


def load_config(path):
    cfg = dict(DEFAULTS)
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            cfg.update(json.load(f))
    return cfg


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description="LezzetPOS ürün bazında ertesi gün satış tahmini (M4)")
    ap.add_argument("--config", default=os.path.join(here, "config.json"))
    ap.add_argument("--dry-run", action="store_true", help="sunucuya gönderme")
    ap.add_argument("--csv", help="başka sistemden satış geçmişi (tarih,urun,adet); çevrimdışı, gönderilmez")
    ap.add_argument("--gerekirse", action="store_true",
                    help="yalnız sayfadaki tahmin eskiyse çalış; site kapalıysa sessizce geç (zamanlanmış görev için)")
    args = ap.parse_args()
    cfg = load_config(args.config)

    if args.csv:
        h, forecast_date, stock_since = from_csv(args.csv, cfg)
        api = None
    else:
        if not cfg["username"] or not cfg["password"]:
            raise SystemExit("config.json içinde Admin hesabının username ve password alanlarını doldurun (config.example.json'a bakın).")
        if not cfg["verify_ssl"]:
            import urllib3
            urllib3.disable_warnings()
        api = LezzetApi(cfg["server_url"], cfg["username"], cfg["password"], cfg["verify_ssl"])
        if args.gerekirse:
            import requests
            due = last_complete_day(dt.datetime.now(), cfg["day_closed_hour"]) + dt.timedelta(days=1)
            try:
                latest = api.latest_forecast_date()
            except requests.exceptions.RequestException:
                print("Satış tahmini: site açık değil, sonraki çalışmada yeniden denenecek.")
                return 0
            if latest is not None and latest >= due:
                print(f"Satış tahmini: {latest} tahmini zaten hazır.")
                return 0
            print(f"Satış tahmini: {due} için hesaplanıyor.")
        h, forecast_date, stock_since = from_server(api, cfg)

    level, recommended, report, forecast = run(h, cfg, forecast_date, stock_since)
    print_report(report, forecast, h.names)

    log_dir = os.path.join(here, cfg["log_dir"])
    os.makedirs(log_dir, exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y-%m-%d_%H%M")
    with open(os.path.join(log_dir, f"rapor-{stamp}.json"), "w", encoding="utf-8") as f:
        json.dump({"report": report, "forecast": forecast}, f, ensure_ascii=False, indent=1)

    if api and not args.dry_run:
        report.pop("methodLabels", None)
        res = api.report({
            "ForecastDate": forecast_date.isoformat(),
            "HistoryDays": report["activeDays"],
            "DataLevel": level,
            "RecommendedMethod": recommended,
            "ReportJson": json.dumps(report, ensure_ascii=False),
            "Items": forecast,
        })
        print(f"\nSunucuya gönderildi ({res.get('count')} tahmin satırı).")
    elif api:
        print("\n--dry-run: sunucuya gönderilmedi.")


if __name__ == "__main__":
    sys.exit(main())
