# Komut (Prompt) Kayıtları

Yapay zekâya (Claude Code) verilen her geliştirme komutu burada tutulur. Amaç, hangi gereksinimden hangi
komutla hangi kodun üretildiğini ve nasıl doğrulandığını takip edebilmektir.

## Dosya adı
`YYYY-AA-GG-NN-konu.md` — örnek: `2026-12-06-01-proje-tanimi.md`

## Şablon

```markdown
# <Konu>

- **Tarih:** YYYY-AA-GG
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** AUTH-07, …
- **Bağlam:** 01-proje-tanimi.md, modules/… (önceki kayıtlar ve sunucudaki ilgili action'lar)
- **Amaç:** <tek cümle>
- **Kabul kriterleri:** <modules/ senaryo kodları (KP, GA, KU, AR, PE, BA) ve OT kodları>

## Promptlar
<yapay zekâya verilen metnin tamamı>

## Ek promptlar
<aynı gün işe ek olarak istenen değişiklikler, olduğu gibi (varsa); her birinin altında kısa sonuç>

## Çıktılar
- Oluşturulan / değişen dosyalar

## Kapsam dışı ve kararlar
- Bilerek yapılmayanlar ve verilen kararlar

## İnceleme
- 3–5 madde: denenen kabul kriterleri ve sonucu, bulunup düzeltilen sorunlar, `flutter analyze` / `flutter test`

## Commit
<commit başlığı>
```

Başlıklar hocanın örnek projesindeki şablona (Amaç, Bağlam, Promptlar, Kabul Kriterleri, Kapsam Dışı, Çıktılar)
uyar; İnceleme ve Commit, kaydın nasıl doğrulandığını ve hangi günün commit'ine girdiğini gösterir.

## Genel kurallar (bütün komutlarda geçerli)

Her komut, `../03-teknik-mimari.md` (bölüm 10) ve `../05-arayuz-kurallari.md`'deki şu kurallarla birlikte uygulanır:

```text
- Flutter / Dart, Android hedefli; arayüz dili Türkçe.
- Katmanlar: ekran → service → ApiClient. Ekran sunucuya doğrudan istek atmaz.
- Sunucuda var olan action yeniden yazılmaz; web'in kullandığı action'lar kullanılır, iş kuralı sunucuda kalır.
- Yetki her zaman sunucuda denetlenir; mobildeki gizleme ek kolaylıktır.
- Her veri ekranı yükleniyor / hata / boş durumlarını gösterir (widgets/feedback.dart).
- Renk AppColors'tan, para formatMoney'den, tarih formatDate'ten alınır.
- Gereksinim numarası olmadan özellik eklenmez; kod dokümandan ayrılırsa önce doküman güncellenir.
- Değişiklikten sonra flutter analyze temiz, flutter test geçer; yeni iş kuralına OT kodlu test yazılır.
- Her Dart dosyasının ilk satırında onu oluşturan komut kaydı yazar (// PDD kaydı: …).
```

## Geriye dönük kayıtlar
PDD sürecinden önce geliştirilen ekranlar (kurye, garson, giriş, profil, tasarım, ilk şifre) için o günlerde komut
kaydı tutulmamıştı. Bunlar 2026-12-24'te `geriye-donuk-` önekli beş kayıtta git geçmişinden derlendi:

| Kayıt | Kaynak commit | Komut metni |
|---|---|---|
| [geriye-donuk-2026-10-28-01](geriye-donuk-2026-10-28-01-kurye-uygulamasi.md) Kurye uygulaması | `8d6bb97` | Yok; commit'ten özet |
| [geriye-donuk-2026-10-31-01](geriye-donuk-2026-10-31-01-garson-ekranlari.md) Garson ekranları | `74d4b99` | Yok; commit'ten özet |
| [geriye-donuk-2026-10-31-02](geriye-donuk-2026-10-31-02-koyu-tasarim-ve-simge.md) Koyu tasarım ve simge | `73a6223`, `1bd6afc` | Yok; commit'ten özet |
| [geriye-donuk-2026-11-17-01](geriye-donuk-2026-11-17-01-ortak-logo.md) Ortak logo | `75bec22` | Konuşma kaydından, olduğu gibi |
| [geriye-donuk-2026-12-03-01](geriye-donuk-2026-12-03-01-ilk-giris-sifre.md) İlk girişte şifre | `b868c28` | Yok; o günkü kısa mesaj yalnız atıftı, commit'ten özet |

Ekim kayıtlarının konuşması saklanmadığı, 3 Aralık'ın mesajı da işi anlatmadığı için komut metni yoktur; o kayıtlardaki özet verilen komutun birebir
kopyası **değildir** ve bu her kayıtta yazar.

## İzlenebilirlik: komut → kod → test

Her kod dosyasının (`lib/`, `test/`) ilk satırında onu oluşturan komut kaydı yazar; sonradan değiştiren kayıtlar
ikinci satırdadır:

```dart
// PDD kaydı: 2026-12-21-01 (docs/prompts)
// Değiştiren kayıtlar: 2026-12-23-01
```

PDD sürecinden önce yazılan dosyalarda ilk satır ilgili geriye dönük kaydı gösterir
(`// PDD kaydı: geriye-donuk-2026-10-28-01 (docs/prompts, geriye dönük)`). Notlar git geçmişinden çıkarıldı:
dosyayı ilk ekleyen commit ve sonra değiştiren commit'ler, o günün komut kaydıyla eşleştirildi. Yeni bir komutla
dosya değişince o günün kaydı ikinci satıra eklenir.

Senaryo kodları `../modules/*.md` (telefonda denenen), OT kodları `../07-test-ve-kalite.md` (otomatik) içindedir.

| Kayıt | Gereksinimler | Oluşturulan dosyalar (`lib/`) | Değiştirilen başlıca dosyalar | Doğrulama |
|---|---|---|---|---|
| geriye-donuk-2026-10-28-01 | AUTH-01, 02, 05, PROF-01, 02, DLV-01…04 | `core/*`, `main`, `courier_models`, `courier_service`, `push_service`, `login_screen`, `deliveries_screen`, `profile_screen`, `order_card`, `channel_badge`, `complete_delivery_sheet` | — | KP-01…KP-07, KU-01…KU-05; OT-06…OT-17, OT-25 |
| geriye-donuk-2026-10-31-01 | AUTH-10, TBL, ORD, NTF-02 | `waiter_models`, `waiter_service`, `home_for_role`, `waiter/*` | `session`, `api_client`, `push_service` | GA-01…GA-07; OT-18…OT-24, OT-31 |
| geriye-donuk-2026-10-31-02 | NFR (arayüz) | `widgets/gradient_button` | `theme`, giriş, kurye ve garson ekranları | Telefonda bakış |
| geriye-donuk-2026-11-17-01 | NFR (arayüz) | — (logo dosyaları) | `login_screen` | Telefonda bakış |
| geriye-donuk-2026-12-03-01 | AUTH-04 | `set_password_screen` | `session`, `login_screen` | KP-04; OT-15 |
| 2026-12-06-01 | tümü (ilk tanım) | — (doküman: 01, 02) | — | Doküman incelemesi |
| 2026-12-08-01 | NFR, NTF-03 | — (doküman: 03, 04) | — | Canlı veritabanı şemasıyla karşılaştırma |
| 2026-12-08-02 | AUTH, FIN, EOD, FCST, KIT, STF, DLV, NTF | — (01, 02 güncellendi) | — | Doküman incelemesi |
| 2026-12-09-01 | NFR, FIN-06, FIN-07, AUTH-10 | — (doküman: 05) | — | Koddan okunarak yazıldı |
| 2026-12-09-02 | NFR, AUTH-02, AUTH-10 | `widgets/feedback.dart` | garson ekranları, `deliveries_screen`, `profile_screen`, `format`, `theme` | `flutter analyze`; OT-10, OT-33 |
| 2026-12-14-01 | AUTH, PROF, STF, NTF, DLV-05 | — (doküman: 06, modules/) | — | Yetki testi (sunucu) |
| 2026-12-15-01 | AUTH-02, AUTH-07, AUTH-08, AUTH-10 | `register_screen`, `forgot_password_screen`, `admin/admin_home_screen`, `widgets/auth_form` | `core/session`, `login_screen`, `home_for_role` | KP-08…KP-12; OT-12…OT-15, OT-28…OT-30 |
| 2026-12-16-01 | FIN-01…07 | `models/report_models`, `services/report_service`, `admin/revenue_screen`, `widgets/report_widgets` | `admin_home_screen`, `format` | AR-01, AR-02, AR-07; OT-01, OT-04 |
| 2026-12-17-01 | EOD-01…04, FIN-06 | `admin/day_end_screen`, `admin/month_days_sheet` | `report_models`, `report_service` | AR-03, AR-04 |
| 2026-12-17-02 | NFR (arayüz) | `widgets/hero_card` | admin ve garson ekranları, `theme`, `feedback` | `flutter analyze`, telefonda bakış |
| 2026-12-17-03 | STF-01…05 | `models/staff_models`, `services/staff_service`, `admin/staff/staff_list_screen`, `staff_form_screen` | `admin_home_screen` | PE-01…PE-07; OT-05 |
| 2026-12-19-01 | KIT-01…03 | `admin/kitchen_performance_screen`, `kitchen_report_screen`, `kitchen_order_sheet` | `report_models`, `report_service` | AR-08…AR-10; OT-04 |
| 2026-12-20-01 | FCST-01…05 | `admin/forecast_screen` | `report_models`, `report_service`, `format` | AR-05, AR-06, AR-11…AR-13; OT-04 |
| 2026-12-21-01 | NTF-03, NTF-04 | `models/notification_models`, `services/notification_service`, `notifications/notifications_screen`, `notification_bell` | `push_service`, garson ve kurye ana ekranları | BA-01…BA-11; OT-27 |
| 2026-12-21-02 | DLV-05, PROF-03 | `delivery_history_screen`, `settings_screen`, `widgets/server_address_dialog` | `courier_models`, `courier_service`, `push_service`, `login_screen` | KU-06…KU-08, BA-06, BA-07; OT-17, OT-25, OT-26 |
| 2026-12-23-01 | bütün gereksinimler | `widgets/user_avatar` | `push_service`, `waiter_home_screen`, `deliveries_screen`, `profile_screen` | 22 ekran telefonda; KP-13…KP-16, BA-12; OT-34 |
| 2026-12-24-01 | NFR, kalite kapısı | `test/*` (34 otomatik test), `docs/07-test-ve-kalite.md` | `core/api_client` (test istemcisi), `models/waiter_models` (`Cart`), `waiter/menu_screen`, CI | `flutter test` 34/34, `flutter analyze` 0 sorun |
| 2026-12-24-02 | teslim şartları | `README`, `docs/ekran-goruntuleri/*`, geriye dönük 5 kayıt | `order_card` (yazı tipi), `docs/04` (34 tablo) | `flutter test`, `flutter analyze` |
