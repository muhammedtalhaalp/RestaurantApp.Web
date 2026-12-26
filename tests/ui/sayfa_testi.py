"""Sayfa testi: her rolün her sayfası gerçek tarayıcıda hatasız açılıyor mu?

Sunucu açıkken çalıştırılır (Visual Studio / IIS Express):
    python tests/ui/sayfa_testi.py                        # varsayılan http://localhost:50693
    python tests/ui/sayfa_testi.py http://localhost:50777

Gerekenler: pip install playwright requests  (tarayıcı indirilmez, bilgisayardaki Chrome kullanılır;
başka yerdeyse CHROME_PATH ortam değişkeniyle verilir) ve sqlcmd.

Ne yapar:
  1. tests/api/yetki_testi.py gibi: Admin hesabıyla (tools/sales-forecast/config.json) şirketi bulur, diğer
     roller için geçici hesap açar (doğrudan veritabanına, bilinen şifreyle).
  2. Her rolle SAYFALAR'daki sayfaları Chrome'da açar ve şunları hata sayar: girişe ya da "yetkiniz yok"
     sayfasına yönlenme, yakalanmamış JavaScript hatası, konsol hatası, sitenin kendi isteklerinden
     400 ve üstü dönenler.
  3. Sayfaların gönderdiği POST'lar sunucuya gitmez ({success:true} döner): hiçbir kayıt değişmez.
  4. Geçici hesapları siler (hata olsa da).

Yeni bir sayfa eklendiğinde SAYFALAR'a, rolü değişince ilgili satıra eklenir.
"""
import os, sys, uuid

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "api"))
sys.argv = sys.argv[:2]  # yetki_testi adresi aynı argümandan okur
import yetki_testi as yt  # noqa: E402  (sql, pbkdf2, login, ROLLER, ROOT, BASE)

A, G, K, MS, M, KU = yt.ROLLER
CHROME = os.environ.get("CHROME_PATH", r"C:\Program Files\Google\Chrome\Application\chrome.exe")

ORTAK = ["/Auth/ProfileSettings", "/Support/Index"]
SAYFALAR = {
    A: ["/Admin/Index", "/Order/POS", "/Order/OrderTracking", "/Admin/Dashboard", "/Cost/Index", "/Admin/StaffManagement",
        "/Admin/TableManagement", "/Admin/FloorPlanManagement", "/Kitchen/Recipes", "/Admin/QrMenu", "/Receipt/Index",
        "/Delivery/Index", "/Admin/FinancialReports", "/DailyReport/Index", "/Forecast/Index", "/Admin/KitchenReport",
        "/Kitchen/Performance", "/Kitchen/Index", "/Table/TableControl"],
    G: ["/Order/Index", "/Order/POS", "/Order/OrderTracking", "/Delivery/Index", "/Table/TableControl"],
    K: ["/Order/Index", "/Order/POS", "/Order/OrderTracking", "/Delivery/Index", "/Table/TableControl", "/DailyReport/Index", "/Receipt/Index"],
    MS: ["/Kitchen/Index", "/Kitchen/Performance", "/Kitchen/Recipes", "/Receipt/Index"],
    M: ["/Kitchen/Index", "/Kitchen/Performance", "/Kitchen/Recipes", "/Receipt/Index"],
    KU: ["/Courier/Index"],
}
HERKESE_ACIK = ["/", "/Auth/Login", "/Menu/Index?companyId={company}"]

# Dış hizmetlerin geçici sorunları sayfanın hatası sayılmaz. "unload" uyarısı SignalR 2.4.3'ün kendi
# kodundan gelir (Chrome unload olayını kaldırıyor); bağlantı yine çalışır.
YOKSAY = ("favicon", "fonts.googleapis", "fonts.gstatic", "Failed to load resource: net::ERR_ABORTED",
          "Permissions policy violation: unload")
# POST olduğu halde hiçbir şey yazmayan istekler sunucuya gider (yanıtı sayfayı çizer)
YAZMAYAN_POST = ("/Auth/ApiLogin", "/Receipt/Sample")


def sayfa_ac(context, yol, hatalar):
    page = context.new_page()
    olaylar = []
    page.on("pageerror", lambda e: olaylar.append(f"JS hatası: {e}"))
    page.on("console", lambda m: m.type == "error" and not any(y in m.text for y in YOKSAY) and olaylar.append(f"konsol: {m.text[:160]}"))
    page.on("response", lambda r: r.url.startswith(yt.BASE) and r.status >= 400 and not any(y in r.url for y in YOKSAY)
            and olaylar.append(f"{r.status} {r.url[len(yt.BASE):][:100]}"))
    try:
        page.goto(yt.BASE + yol, wait_until="networkidle", timeout=45000)
    except Exception as e:  # networkidle canlı bağlantılı sayfalarda gecikebilir; yüklenmişse devam
        if "Timeout" not in str(e):
            olaylar.append(f"açılmadı: {str(e)[:120]}")
    page.wait_for_timeout(1500)
    son = page.url[len(yt.BASE):]
    if "/Auth/Login" in son and "/Auth/Login" not in yol:
        olaylar.append("girişe yönlendi")
    if "AccessDenied" in son or "/Error" in son or "/Subscription/Expired" in son:
        olaylar.append("yönlendi: " + son)
    page.close()
    for o in olaylar:
        hatalar.append(f"{yol}: {o}")
    return not olaylar


def baglam(browser):
    context = browser.new_context(viewport={"width": 1440, "height": 900})

    def yonlendir(route):
        req = route.request
        if req.method != "GET" and req.url.startswith(yt.BASE) and not any(y in req.url for y in YAZMAYAN_POST):
            return route.fulfill(status=200, content_type="application/json", body='{"success":true}')
        return route.continue_()

    context.route("**/*", yonlendir)
    return context


def main():
    import json
    cfg = json.load(open(os.path.join(yt.ROOT, "tools", "sales-forecast", "config.json"), encoding="utf-8"))
    company = int(yt.sql("SELECT CompanyId FROM AppUsers WHERE Username=N'{0}' OR Email=N'{0}'".format(cfg["username"].replace("'", "''"))))
    company_name = yt.sql(f"SELECT TOP 1 CompanyName FROM AppUsers WHERE CompanyId={company}")

    etiket = uuid.uuid4().hex[:8]
    sifre = "St!" + uuid.uuid4().hex[:10]
    hesaplar = {A: (cfg["username"], cfg["password"])}
    gecti = kaldi = 0
    hatalar = []
    try:
        for rol in yt.ROLLER[1:]:
            email = f"sayfa-testi-{etiket}-{yt.ROLLER.index(rol)}@example.com"
            yt.sql("INSERT INTO AppUsers (CompanyName, FullName, Username, Email, PasswordHash, Role, IsActive, CreatedDate, CompanyId, MustChangePassword) "
                   f"VALUES (N'{company_name.replace(chr(39), chr(39) * 2)}', N'Sayfa Testi', N'{email}', N'{email}', N'{yt.pbkdf2(sifre)}', N'{rol}', 1, GETDATE(), {company}, 0)")
            hesaplar[rol] = (email, sifre)

        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=CHROME, headless=True)

            context = baglam(browser)
            for yol in HERKESE_ACIK:
                ok = sayfa_ac(context, yol.format(company=company), hatalar)
                gecti, kaldi = gecti + ok, kaldi + (not ok)
            context.close()

            for rol in yt.ROLLER:
                context = baglam(browser)
                user, pw = hesaplar[rol]
                r = context.request.post(yt.BASE + "/Auth/ApiLogin", form={"Username": user, "Password": pw})
                if not r.json().get("success"):
                    raise RuntimeError(f"{rol} giriş yapamadı")
                sayfalar = SAYFALAR[rol] + ORTAK
                print(f"{rol}: {len(sayfalar)} sayfa")
                for yol in sayfalar:
                    ok = sayfa_ac(context, yol, hatalar)
                    gecti, kaldi = gecti + ok, kaldi + (not ok)
                context.close()
            browser.close()
    finally:
        geciciler = [e for rol, (e, _) in hesaplar.items() if rol != A]
        if geciciler:
            emails = ",".join(f"N'{e}'" for e in geciciler)
            yt.sql(f"DELETE FROM ActivityLogs WHERE UserId IN (SELECT UserId FROM AppUsers WHERE Email IN ({emails})); "
                   f"DELETE FROM UserDevices WHERE UserId IN (SELECT UserId FROM AppUsers WHERE Email IN ({emails})); "
                   f"DELETE FROM Notifications WHERE UserId IN (SELECT UserId FROM AppUsers WHERE Email IN ({emails})); "
                   f"DELETE FROM AppUsers WHERE Email IN ({emails})")

    for h in hatalar:
        print("  KALDI  " + h)
    print(f"\nSayfa: {gecti + kaldi}   Hatasız: {gecti}   Hatalı: {kaldi}")
    sys.exit(1 if kaldi else 0)


if __name__ == "__main__":
    main()
