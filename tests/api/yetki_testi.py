"""Yetki testi: her rol hangi uç noktaya girebiliyor?

Sunucu açıkken çalıştırılır (Visual Studio / IIS Express):
    python tests/api/yetki_testi.py                       # varsayılan http://localhost:50693
    python tests/api/yetki_testi.py http://localhost:50777

Ne yapar:
  1. tools/sales-forecast/config.json'daki Admin hesabıyla giriş yapar (bu dosya git'te yoktur).
  2. Admin'in şirketinde her rol için geçici bir hesap açar (doğrudan veritabanına, bilinen şifreyle).
  3. Aşağıdaki BEKLENEN tablosundaki her uç noktayı her rolle çağırır: izinliyse 200, değilse 403 beklenir.
  4. Başka şirketin kaydının görünmediğini ve tokensiz isteğin 401 aldığını dener.
  5. Geçici hesapları siler (hata olsa da).
Yalnız okuma yapan uç noktalar kullanılır; hiçbir sipariş, ürün ya da ayar değişmez.

Yeni bir uç nokta ya da rol değişikliği eklendiğinde BEKLENEN'e bir satır eklenir.
"""
import base64, hashlib, json, os, subprocess, sys, uuid

import requests

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:50693").rstrip("/")
HDR = {"X-Client-App": "yetki-testi"}

ROLLER = ["Admin", "Garson", "Kasiyer", "Mutfak Şefi", "Mutfak", "Kurye"]
A, G, K, MS, M, KU = ROLLER

# uç nokta -> izinli roller (geri kalan roller 403 almalı)
BEKLENEN = {
    "/Admin/GetStaffList":                       {A},
    "/Admin/GetFinancialData":                   {A},
    "/Admin/GetChannelReport?period=today":      {A},
    "/Admin/GetKitchenReportByDate?reportDate=2026-01-01": {A},
    "/Admin/GetQrCode":                          {A},
    "/Admin/GetAllergens":                       {A},
    "/Admin/GetTables":                          {A, G, K},
    "/Admin/GetPendingDeliveryOrders":           {A, G, K},
    "/Category/GetCategories":                   {A, G, K},
    "/Order/GetTables":                          {A, G, K, MS, M},
    "/Kitchen/GetActiveOrders":                  {A, MS, M},
    "/Kitchen/GetKitchenPerformanceData?filter=today": {A, MS, M},
    "/AiVision/GetViolations?range=today":       {A, MS, M},
    "/TableCamera/GetTables":                    {A, K, G, M},
    "/Delivery/GetBoard":                        {A, G, K},
    "/Delivery/GetChannelSettings":              {A},
    "/FloorPlan/GetPublishedPlan":               {A, G, K},
    "/FloorPlan/GetFloorPlan":                   {A},
    "/DailyReport/GetReport":                    {A, K},
    "/DailyReport/GetMonth?month=2026-12":       {A, K},
    "/Cost/GetData":                             {A},
    "/Receipt/GetSettings":                      {A, G, K, MS, M},
    "/Receipt/JobStatus?jobId=0":                {A, G, K, MS, M},
    "/Receipt/GetPrinters":                      {A, K, MS, M},
    "/Forecast/GetLatest":                       {A},
    "/Courier/GetMyOrders":                      {KU},
    "/Courier/GetMyHistory":                     {KU},
    "/Notification/GetMine":                     {G, KU},
    "/Notification/GetUnreadCount":              {G, KU},
    "/Support/GetTickets":                       set(ROLLER),
    "/Support/GetStatus":                        set(ROLLER),
}


def sql(q):
    r = subprocess.run(["sqlcmd", "-S", r".\SQLEXPRESS", "-E", "-I", "-d", "RestaurantAppDB", "-h", "-1", "-W", "-b",
                        "-Q", "SET NOCOUNT ON; " + q], capture_output=True)
    out = r.stdout.decode("cp857", errors="replace").strip()
    if r.returncode != 0:
        raise RuntimeError("sqlcmd: " + out)
    return out


def pbkdf2(password, iterations=100000):
    # Helpers/PasswordHasher ile aynı biçim: PBKDF2$iter$tuz$özet (SHA-256, 32 bayt)
    salt = os.urandom(16)
    h = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations, 32)
    return f"PBKDF2${iterations}${base64.b64encode(salt).decode()}${base64.b64encode(h).decode()}"


def login(user, password):
    r = requests.post(BASE + "/Auth/ApiLogin", data={"Username": user, "Password": password}, headers=HDR, timeout=30)
    body = r.json()
    if not body.get("success"):
        raise RuntimeError(f"{user} giriş yapamadı: {body.get('message')}")
    return {**HDR, "Authorization": "Bearer " + body["token"]}


sonuc = {"gecti": 0, "kaldi": 0}


def kontrol(ad, kosul, ayrinti=""):
    sonuc["gecti" if kosul else "kaldi"] += 1
    if not kosul:
        print(f"  KALDI  {ad}  {ayrinti}")


def main():
    cfg = json.load(open(os.path.join(ROOT, "tools", "sales-forecast", "config.json"), encoding="utf-8"))
    admin = login(cfg["username"], cfg["password"])
    company = int(sql("SELECT CompanyId FROM AppUsers WHERE Username=N'{0}' OR Email=N'{0}'".format(cfg["username"].replace("'", "''"))))
    company_name = sql(f"SELECT TOP 1 CompanyName FROM AppUsers WHERE CompanyId={company}")

    etiket = uuid.uuid4().hex[:8]
    sifre = "Yt!" + uuid.uuid4().hex[:10]
    hesaplar = {}
    try:
        for rol in ROLLER[1:]:
            email = f"yetki-testi-{etiket}-{ROLLER.index(rol)}@example.com"
            sql("INSERT INTO AppUsers (CompanyName, FullName, Username, Email, PasswordHash, Role, IsActive, CreatedDate, CompanyId, MustChangePassword) "
                f"VALUES (N'{company_name.replace(chr(39), chr(39) * 2)}', N'Yetki Testi', N'{email}', N'{email}', N'{pbkdf2(sifre)}', N'{rol}', 1, GETDATE(), {company}, 0)")
            hesaplar[rol] = email
        tokenlar = {A: admin, **{rol: login(email, sifre) for rol, email in hesaplar.items()}}

        print(f"Sunucu: {BASE}  ·  {len(BEKLENEN)} uç nokta × {len(ROLLER)} rol")
        for yol, izinli in BEKLENEN.items():
            for rol in ROLLER:
                r = requests.get(BASE + yol, headers=tokenlar[rol], timeout=60, allow_redirects=False)
                bekle = 200 if rol in izinli else 403
                kontrol(f"{rol:12} {yol}", r.status_code == bekle, f"beklenen {bekle}, gelen {r.status_code}")

        # Sistem yönetim paneli ayrı oturum ister: işletme girişi, Admin dahil hiçbir rolde, işe yaramaz
        for rol in ROLLER:
            for yol in ("/Panel/GetLogs", "/Panel/GetCompanies", "/Panel/GetCompany?id=1", "/Panel/GetPayments", "/Panel/GetTickets", "/Panel/GetTicket?id=1",
                        "/Panel/GetAnnouncements"):
                r = requests.get(BASE + yol, headers={**tokenlar[rol], "X-Requested-With": "XMLHttpRequest"}, timeout=30, allow_redirects=False)
                kontrol(f"{rol:12} {yol} 401", r.status_code == 401, r.status_code)

        # Tokensiz istek 401 (yönlendirme değil, çünkü X-Client-App var)
        r = requests.get(BASE + "/Admin/GetStaffList", headers=HDR, timeout=30, allow_redirects=False)
        kontrol("tokensiz istek 401", r.status_code == 401, r.status_code)

        # Bozuk token 401
        r = requests.get(BASE + "/Admin/GetStaffList", headers={**HDR, "Authorization": "Bearer abc.def.ghi"}, timeout=30, allow_redirects=False)
        kontrol("bozuk token 401", r.status_code == 401, r.status_code)

        # Şirket ayrımı: başka şirketin masası "bulunamadı" sayılmalı
        baska = sql(f"SELECT TOP 1 TableId FROM AppTables WHERE CompanyId<>{company}")
        if baska:
            r = requests.get(BASE + f"/Admin/GetActiveOrderByTableId?tableId={baska}", headers=admin, timeout=30).json()
            kontrol("başka şirketin masası görünmez", not r.get("success") or not r.get("data"), str(r)[:120])
        else:
            print("  (başka şirket yok, şirket ayrımı denenmedi)")

        # Pasif hesabın eski token'ı reddedilir (UserStatus, en geç 30 sn önbellek; Forget ile hemen)
        sql(f"UPDATE AppUsers SET IsActive=0 WHERE Email=N'{hesaplar[G]}'")
        r = requests.post(BASE + "/Auth/ApiLogin", data={"Username": hesaplar[G], "Password": sifre}, headers=HDR, timeout=30).json()
        kontrol("pasif hesap giriş yapamaz", not r.get("success"), r.get("message"))
    finally:
        if hesaplar:
            emails = ",".join(f"N'{e}'" for e in hesaplar.values())
            sql(f"DELETE FROM ActivityLogs WHERE UserId IN (SELECT UserId FROM AppUsers WHERE Email IN ({emails})); "
                f"DELETE FROM UserDevices WHERE UserId IN (SELECT UserId FROM AppUsers WHERE Email IN ({emails})); "
                f"DELETE FROM AppUsers WHERE Email IN ({emails})")

    print(f"\nGeçti: {sonuc['gecti']}   Kaldı: {sonuc['kaldi']}")
    sys.exit(1 if sonuc["kaldi"] else 0)


if __name__ == "__main__":
    main()
