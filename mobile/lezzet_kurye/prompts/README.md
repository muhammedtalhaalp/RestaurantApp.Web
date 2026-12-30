# Prompt Driven Development (PDD) – LezzetPOS Mobil

Bu klasör mobil uygulamanın **tek doğruluk kaynağıdır**. Uygulamadaki her özellik, burada numaralandırılmış bir
prompt kümesinden türetilmiştir. Kod değişecekse önce ilgili prompt güncellenir, ardından kod prompttan yeniden
üretilir ya da düzenlenir.

## Yöntem

1. **Özelliği tanımla** → Amaç, bağlam ve kapsam dışı maddeler yazılır.
2. **Prompt kümesini yaz** → Her küme sırayla çalıştırılacak 1..n adet net prompt içerir. Her prompt tek bir
   sorumluluğa odaklanır (servis, model, ekran, test…).
3. **Kabul kriterlerini yaz** → Ölçülebilir, test edilebilir maddeler.
4. **Üret** → Promptlar yapay zekâ asistanına sırasıyla verilir.
5. **Doğrula** → `flutter analyze` + `flutter test`; kabul kriterleri tek tek kontrol edilir, sunucu gerektirenler
   gerçek telefonda denenir (`docs/modules`).
6. **İzlenebilirlik** → Aşağıdaki tabloda prompt ↔ dosya ↔ test eşleşmesi tutulur; her Dart dosyasının ilk
   satırında onu üreten prompt kodu yazar (ör. `// P-5.5 – Menü ve sepet`).

## Prompt şablonu

Her dosya aynı başlıkları kullanır:

| Başlık | İçerik |
|---|---|
| **Amaç** | Özelliğin tek cümlelik hedefi |
| **Bağlam** | Önceki promptlardan ve sunucudan gelen bağımlılıklar |
| **Promptlar** | Asistana verilecek, kopyala-yapıştır hazır metinler (P‑x.y) |
| **Kabul Kriterleri** | Doğrulanabilir maddeler (AC‑x.y); test ve telefon senaryosu kodlarıyla |
| **Kapsam Dışı** | Bilinçli olarak yapılmayanlar |
| **Çıktılar** | Üretilen dosyalar |

## Genel kurallar (tüm promptlara eklenen sistem bağlamı)

```text
Sen deneyimli bir Flutter geliştiricisisin. Proje: "LezzetPOS" restoran yönetim sisteminin
Admin, Garson ve Kurye rolleri için Android uygulaması.
- Dart 3 / Flutter 3.x, Material 3, koyu tema; arayüz dili Türkçe, kod adları İngilizce.
- Sunucu hazır: ASP.NET MVC 5, JWT. Mobil yalnız web sayfalarının kullandığı uç noktaları
  çağırır; iş kuralı, toplam ve yetki sunucudadır, mobilde tekrar yazılmaz.
- Her istekte Authorization: Bearer <token> ve X-Client-App: lezzet-kurye gönderilir;
  POST gövdesi form-encoded, yalnız /Order/CreateOrder JSON.
- Katmanlar: core → models → services → screens / widgets. Ekranlar iş kuralı içermez.
- Renkler yalnız AppColors'tan, para formatMoney, tarih formatDateTime/formatDate;
  geri bildirim lib/widgets/feedback.dart'tan (docs/05-arayuz-kurallari.md).
- Her ekranda yükleniyor, hata + "Tekrar Dene", boş ve eski veri uyarısı durumları olur.
- Şifre, token ve kişisel bilgi loglanmaz; gizli dosyalar depoya girmez.
- Testler sunucusuz çalışır (test/fake_server.dart); flutter analyze 0 sorun olmalı.
- Yalnız istenen dosyaları üret, mevcut davranışı bozma.
```

## Özellik sırası ve izlenebilirlik

| # | Prompt kümesi | Üretilen dosyalar | Testler |
|---|---|---|---|
| 01 | [Mimari ve kurulum](01_mimari_ve_kurulum.md) | `lib/main.dart`, `lib/core/*`, `lib/screens/home_for_role.dart` | `api_client_test`, `session_test`, `format_test` |
| 02 | [Veri modelleri](02_veri_modelleri.md) | `lib/models/*` | `waiter_test`, `courier_notification_test` |
| 03 | [Ortak arayüz bileşenleri](03_ortak_arayuz.md) | `lib/widgets/feedback.dart`, `gradient_button.dart`, `hero_card.dart` | `screens_test` |
| 04 | [Kimlik ve profil](04_kimlik_ve_profil.md) | `login_screen`, `set_password_screen`, `register_screen`, `forgot_password_screen`, `profile_screen`, `widgets/auth_form`, `widgets/user_avatar` | `session_test`, `screens_test` |
| 05 | [Garson](05_garson.md) | `lib/services/waiter_service.dart`, `lib/screens/waiter/*` | `waiter_test`, `screens_test` |
| 06 | [Kurye](06_kurye.md) | `lib/services/courier_service.dart`, `deliveries_screen`, `delivery_history_screen`, `widgets/order_card`, `channel_badge`, `complete_delivery_sheet` | `courier_notification_test`, `screens_test` |
| 07 | [Bildirimler ve ayarlar](07_bildirimler_ve_ayarlar.md) | `push_service`, `notification_service`, `lib/screens/notifications/*`, `settings_screen`, `widgets/server_address_dialog` | `courier_notification_test`, `session_test` |
| 08 | [Admin ana ekranı ve ciro](08_admin_ana_ekran_ve_ciro.md) | `report_service`, `widgets/report_widgets`, `admin_home_screen`, `revenue_screen` | `format_test` |
| 09 | [Gün sonu](09_gun_sonu.md) | `day_end_screen`, `month_days_sheet` | telefon (AR‑03, AR‑04) |
| 10 | [Mutfak raporları](10_mutfak_raporlari.md) | `kitchen_performance_screen`, `kitchen_report_screen`, `kitchen_order_sheet` | telefon (AR‑08…AR‑10) |
| 11 | [Satış tahmini](11_satis_tahmini.md) | `forecast_screen` | telefon (AR‑05, AR‑11…AR‑13) |
| 12 | [Personel](12_personel.md) | `staff_service`, `lib/screens/admin/staff/*` | telefon (PE‑01…PE‑07) |
| 13 | [Test ve kalite](13_test_ve_kalite.md) | `test/*` | — |

## Geliştirme sırası (prompt → commit)

Hangi prompt kümesinin kodu hangi aşamada ve hangi commit'te yazıldı. Commit'ler GitHub'daki geçmişte açılabilir
(`git show <commit>`).

| Tarih | Aşama | Prompt / belge | Commit | Ne yapıldı |
|---|---|---|---|---|
| 28.10.2026 | Kod | P‑1.1…P‑1.4, P‑2.2, P‑4.1, P‑4.5, P‑6.1…P‑6.4, P‑7.2 | `8d6bb97` | Proje iskeleti, sunucu istemcisi, oturum, kurye ekranları, Firebase bildirimleri |
| 31.10.2026 | Kod | P‑1.5, P‑2.1, P‑5.1…P‑5.6 | `74d4b99` | Garson: masalar, masa detayı, menü ve sepet, hazır siparişler; role göre ana ekran |
| 31.10.2026 | Kod | P‑1.4, P‑3.2, P‑4.1 | `73a6223`, `1bd6afc` | Koyu tema, ana düğme, giriş ekranı tasarımı, uygulama simgesi |
| 03.12.2026 | Kod | P‑4.2 | `b868c28` | İlk girişte şifre belirleme |
| 06.12.2026 | Gereksinim | `docs/01`, `docs/02` | `197c4df` | Proje tanımı, fonksiyonel gereksinimler |
| 08.12.2026 | Gereksinim | `docs/03`, `docs/04` | `0081987`, `81e8eab` | Teknik mimari, veritabanı tasarımı (34 tablo), kapsam: Admin, Garson, Kurye |
| 09.12.2026 | Gereksinim + kod | `docs/05`, P‑3.1, P‑3.3 | `897f7fb`, `882e41b` | Arayüz kuralları; ortak geri bildirim parçaları, yükleniyor/hata/boş durumları |
| 14.12.2026 | Gereksinim | `docs/06`, `docs/modules` | `9173d3c` | Kimlik ve yetki matrisi, 6 modül tanımı |
| 15.12.2026 | Kod | P‑4.3, P‑4.4, P‑8.4 (ilk hâli) | `3accf13` | Kayıt + e-posta kodu, şifremi unuttum, Admin girişi |
| 16.12.2026 | Kod | P‑2.3, P‑8.1…P‑8.5 | `94202c1` | Admin ana ekranı, Ciro, rapor parçaları |
| 17.12.2026 | Kod | P‑9.1…P‑9.3 | `d24a192` | Gün Sonu, ayın günleri |
| 17.12.2026 | Kod | P‑3.1 (ProfileButton), P‑3.2 (HeroCard) | `0ed00e4` | Profil düğmesi, yazı tipi, alt tuş boşluğu |
| 17.12.2026 | Kod | P‑2.4, P‑12.1…P‑12.3 | `865b62d` | Personel listesi ve formu |
| 19.12.2026 | Kod | P‑10.1…P‑10.3 | `b810c90` | Mutfak Performansı, Mutfak Raporu |
| 20.12.2026 | Kod | P‑11.1, P‑11.2 | `0a4a64e` | Satış Tahmini |
| 21.12.2026 | Kod | P‑2.4, P‑7.1, P‑7.3, P‑7.4 | `a2d15a7` | Bildirim tablosu ve uç noktalar, Bildirimler ekranı, zil |
| 21.12.2026 | Kod | P‑6.5, P‑7.5 | `a5959f2` | Teslimat geçmişi, Ayarlar, sunucu adresi penceresi |
| 23.12.2026 | Kod + test | P‑4.5, P‑5.2, P‑6.3 | `aec1c05` | Telefonda tam test düzeltmeleri, yemek avatarları |
| 24.12.2026 | Test | P‑2.1 (Cart), P‑13.1…P‑13.4, `docs/07` | `f365d5d` | 34 otomatik test, sahte sunucu, kalite kapısı |
| 24.12.2026 | Belge | — | `56cf2cf` | Proje README'si |

Prompt metinleri 30 Aralık'ta bu klasörde özellik bazında (P‑x.y) toplandı ve koddan tek tek doğrulandı; tablo,
her kümenin kodunun hangi aşamada yazıldığını gösterir.

Testlerin tam listesi ve telefon senaryolarıyla eşleşmesi: [`docs/07-test-ve-kalite.md`](../docs/07-test-ve-kalite.md).
Günlük çalışma geçmişi git kayıtlarındadır.
