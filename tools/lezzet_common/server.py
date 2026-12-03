"""LezzetPOS sunucusuna bağlanan ortak istemci.

/Auth/ApiLogin ile giriş yapar, her isteğe `Authorization: Bearer <token>` ve `X-Client-App` ekler
(sunucu bu başlığı görünce yönlendirme yerine JSON 401/403 döner). Token süresi dolmuşsa bir kez
yeniden giriş yapıp isteği tekrarlar. Yanıtın `success` alanı false ise RuntimeError verir.
"""

import requests

LOGIN_PATH = "/Auth/ApiLogin"


class LezzetPosClient:
    def __init__(self, base_url, username, password, verify_ssl=True, client_app="lezzet-arac",
                 forbidden_message="Bu hesabın bu işlem için yetkisi yok.", timeout=15, quiet=False):
        self.base_url = base_url.rstrip("/")
        self.username = username
        self.password = password
        self.client_app = client_app
        self.forbidden_message = forbidden_message
        self.timeout = timeout
        self.quiet = quiet
        self.session = requests.Session()
        self.session.verify = verify_ssl
        self.token = None
        if not verify_ssl:
            # IIS Express'in geliştirme sertifikası kendinden imzalıdır
            import urllib3
            urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

    @classmethod
    def from_config(cls, config, client_app, forbidden_message, **kwargs):
        """config.json'daki server_url, username, password, verify_ssl alanlarından istemci kurar."""
        return cls(config["server_url"], config["username"], config["password"],
                   config.get("verify_ssl", True), client_app, forbidden_message, **kwargs)

    def login(self):
        response = self.session.post(f"{self.base_url}{LOGIN_PATH}",
                                     data={"Username": self.username, "Password": self.password},
                                     timeout=self.timeout)
        response.raise_for_status()
        result = response.json()
        if not result.get("success"):
            raise RuntimeError(f"LezzetPOS girişi başarısız: {result.get('message')}")
        self.token = result["token"]
        if not self.quiet:
            print(f"LezzetPOS'a giriş yapıldı ({result.get('fullName')}, rol: {result.get('role')}).")
        return result

    def request(self, method, path, timeout=None, headers=None, **kwargs):
        """İsteği gönderir ve sunucunun JSON yanıtını (success true) döndürür."""
        if self.token is None:
            self.login()
        for attempt in range(2):
            response = self.session.request(
                method, f"{self.base_url}{path}",
                headers={"Authorization": f"Bearer {self.token}", "X-Client-App": self.client_app, **(headers or {})},
                timeout=timeout or self.timeout, allow_redirects=False, **kwargs)

            # Eski sunucu sürümleri 401/403 yerine Login / AccessDenied sayfasına yönlendirir
            location = response.headers.get("Location", "")
            redirected = response.status_code in (301, 302)
            if response.status_code == 403 or (redirected and "AccessDenied" in location):
                raise RuntimeError(self.forbidden_message)
            if response.status_code == 401 or redirected:
                if attempt == 0:
                    if not self.quiet:
                        print("Oturum süresi dolmuş, yeniden giriş yapılıyor...")
                    self.login()
                    continue
                raise RuntimeError("Yeniden giriş yapıldı ama sunucu isteği yine reddetti.")

            response.raise_for_status()
            result = response.json()
            if not result.get("success"):
                raise RuntimeError(result.get("message") or "Sunucu isteği reddetti.")
            return result
        raise RuntimeError("Yeniden giriş yapıldı ama sunucu isteği yine reddetti.")

    def get(self, path, **kwargs):
        return self.request("GET", path, **kwargs)

    def post(self, path, **kwargs):
        return self.request("POST", path, **kwargs)
