# Arayüz kurallarına uymayan kodun düzeltilmesi

- **Tarih:** 2026-12-09
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** NFR (kullanılabilirlik, erişilebilirlik), AUTH-02, AUTH-10
- **Referans verilen dokümanlar:** 05-arayuz-kurallari.md (bölüm 10'daki UI-01…09 listesi), 02-fonksiyonel-gereksinimler.md

## Komut
Öğrencinin verdiği komut:

```
05-arayuz-kurallari.md'deki kod farklarını (UI-01…09) şimdi düzeltelim; doküman kodun gerçek hâlini anlatsın, düzeltme listesi dokümandan kalksın.

- Ortak geri bildirim parçalarını (goToLogin, showMessage, EmptyCard, bağlantı uyarısı) lib/widgets altına taşı; kurye, profil ve garson ekranları aynılarını kullansın.
- Garson sekmelerinde eski veri varken bağlantı hatası gösterilsin, masa detayı aşağı çekerek yenilensin.
- Ekranlarda elle yazılmış renkleri temaya taşı; ana düğme büyük yazıda kesilmesin; tarih biçimi için ortak fonksiyon ekle; profil düğmesi 48 px ve açıklamalı olsun.
- Admin girişi gibi ayrı gün işi olan maddeleri gereksinim dokümanında takip et, 05'ten çıkar.
- flutter analyze temiz olsun, uygulama derlensin. Bu komutun kaydını prompts klasörüne ekle.
```

## Sonuç

**Yeni dosya: `lib/widgets/feedback.dart`.** Bütün rollerin kullandığı ortak parçalar burada toplandı:
- `goToLogin`, `showMessage`, `EmptyCard`;
- `ConnectionWarning` (yeni; eski veri gösterilirken çıkan bağlantı uyarısı);
- `ProfileButton` (yeni).

**Kodda düzeltilen farklar:**

| No | Düzeltme |
|---|---|
| UI-01 | Kurye ve profil ekranlarındaki özel `_goToLogin` / `_showMessage` kopyaları silindi; bütün ekranlar `feedback.dart`'ı kullanıyor. `waiter_widgets.dart`'ta yalnız garsona özgü `ItemStatusChip` kaldı. |
| UI-02 | Kurye ekranının `_EmptyActive` sınıfı silindi, yerine `EmptyCard` kullanılıyor. |
| UI-03 | Masalar, Hazır Siparişler ve masa detayı, eski veri varken yenileme başarısız olursa `ConnectionWarning` gösteriyor. |
| UI-05 | Elle yazılmış renkler temaya taşındı (`AppColors.readyGradient`, `AppColors.cash`, `AppColors.tint(...)`). |
| UI-06 | `GradientButton` sabit 54 px yerine en az 54 px; büyük yazıda uzuyor, etiket ortalanıp alt satıra geçebiliyor. |
| UI-07 | `format.dart`'a `formatDateTime` ve `formatDate` eklendi. |
| UI-09 | Profil düğmesi `IconButton` + `tooltip: 'Profil'` oldu (48 px dokunma alanı); garson ve kurye ana ekranları aynı `ProfileButton`'ı kullanıyor. |

**Kod değişmeden kapanan maddeler:**
- **UI-04:** Yanlış tespitti. Masa detayında aşağı çekerek yenileme zaten var (`RefreshIndicator`); ilk incelemede gözden kaçmıştı. Kod değişmedi.
- **UI-08 (Admin girişi):** Ayrı bir günün işi. Zaten `02-fonksiyonel-gereksinimler.md`'de AUTH-02 ve AUTH-10 maddelerinde "🔜 (A)" olarak takip ediliyor; 05'ten çıkarıldı.

**Dokümanlar:**
- `05-arayuz-kurallari.md`: düzeltme listesi (eski bölüm 10) kaldırıldı. Renk tablosu, bileşenler, ekran durumları, tarih biçimi ve erişilebilirlik bölümleri kodun yeni hâline göre güncellendi.
- `03-teknik-mimari.md`: `widgets/` klasörünün açıklamasına `feedback.dart` eklendi.

## İnceleme ve test
- `flutter analyze`: ilk çalıştırmada 13 bulgu çıktı:
  - 9 tanesi profil ekranında `await` sonrası `context` kullanımıydı (`use_build_context_synchronously`); `if (mounted)` eklendi.
  - 4 tanesi taşımadan sonra kullanılmayan import'tu; silindi.
- İkinci çalıştırma: **No issues found**.
- `flutter build apk --debug`: başarılı.
- Davranış değişikliği yalnız garson ekranlarında: bağlantı koptuğunda eski verinin üstünde turuncu uyarı şeridi çıkıyor. Diğer değişiklikler görünüşü değiştirmiyor (aynı bileşenler tek yerden kullanılıyor).

## Commit
Bu kaydın eklendiği commit: "Mobil: arayüz kurallarına uymayan kod düzeltildi"
