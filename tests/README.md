# Testler

| Klasör | Ne denetler | Nasıl çalışır | GitHub'da |
|---|---|---|---|
| `RestaurantApp.Tests/` | Para ve iş kuralları: sipariş değeri (`OrderAmounts`), paket servis adımları (`DeliveryWorkflow`), komisyon, şifre özeti, giriş deneme sınırı, dosya imzası, reçete açıklaması, alerjenler | `dotnet test tests/RestaurantApp.Tests` | Her push'ta |
| `js/` | Maliyet Hesaplama formülleri (`CostCalc`) ve reçeteden malzeme okuma (`RecipeImport`) | `node --test "tests/js/*.test.mjs"` | Her push'ta |
| `api/` | Sunucu yetkileri: rol × uç nokta (403/401), şirket ayrımı, personel düzenleme kuralları | Sunucu açıkken `python tests/api/yetki_testi.py` | Hayır (veritabanı ve sunucu gerekir) |
| `ui/` | Her rolün her sayfası Chrome'da açılıyor mu: JS/konsol hatası, 400+ yanıt, girişe ya da "yetkiniz yok"a yönlenme. POST'lar sunucuya gitmez | Sunucu açıkken `python tests/ui/sayfa_testi.py` (`pip install playwright requests`, bilgisayardaki Chrome kullanılır) | Hayır (veritabanı ve sunucu gerekir) |

GitHub Actions dosyası: `.github/workflows/ci.yml`. Her push'tan sonra GitHub'daki depo sayfasında **Actions** sekmesinde sonucu görürsünüz; kırmızı çarpı bir şeyin bozulduğunu gösterir.

## Yeni test ne zaman yazılır
- Para hesabını değiştiren her kod (ödeme, ikram, indirim, iade, komisyon): `RestaurantApp.Tests`'e bir test.
- Yeni bir yetki (yeni action ya da rol değişikliği): `api/yetki_testi.py`'ye bir satır.
- Yeni bir sayfa ya da sayfanın rolü değişti: `ui/sayfa_testi.py`'deki `SAYFALAR`'a ekle.
- Birim testindeki yardımcı web'e (System.Web) bağlı değilse `RestaurantApp.Tests.csproj`'a `<Compile Include=...>` ile eklenir.
