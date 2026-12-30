# 03 – Ortak Arayüz Bileşenleri

**Amaç:** Bütün rollerin ekranlarında aynı görünen geri bildirim, düğme ve kart parçalarını tek yerde toplamak.

**Bağlam:** P‑1.4 AppColors ve biçimler. Kurallar `docs/05-arayuz-kurallari.md`: renk yalnız `AppColors`'tan,
para `formatMoney`, tarih `formatDateTime`/`formatDate`.

## Promptlar

### P‑3.1 – Geri bildirim parçaları
```text
lib/widgets/feedback.dart:
- goToLogin(context, message): oturumu siler, giriş ekranını açar (pushAndRemoveUntil),
  geri dönülemez; mesaj giriş ekranında gösterilir.
- showMessage(context, message, {success}): SnackBar; başarılıysa yeşil zemin.
- EmptyCard(icon, title, subtitle, action): boş liste ve hata kartı (ör. "Tekrar Dene").
- ConnectionWarning(message): eski veri gösterilirken yenileme başarısız olduysa listenin
  üstünde turuncu şerit: "<mesaj> Gösterilen bilgi güncel olmayabilir."
- ProfileButton: sağ üstte yalnız kullanıcının avatarı (yoksa baş harfler), ince mor halka,
  48×48 dokunma alanı, ekran okuyucu etiketi "Profil ayarları"; ProfileScreen'i açar.
- ExitGuard(child, onBack): ana ekranlarda ilk geri basışta "Çıkmak için tekrar geri tuşuna
  basın." yazar, 2 sn içinde ikinci basışta uygulama kapanır. onBack true dönerse geri tuşunu
  ekran kendisi kullanmıştır (ör. ilk sekmeye dönmek).
```

### P‑3.2 – Düğme ve kart
```text
lib/widgets/gradient_button.dart: GradientButton(label, icon, onPressed, loading, colors):
marka geçişli ana eylem düğmesi; yüksekliği en az 54 px, büyük yazıda uzar, etiket alt satıra
geçebilir; loading iken döner çember gösterir ve basılamaz.
lib/widgets/hero_card.dart: HeroCard(child): heroGradient zeminli öne çıkan özet kartı.
```

### P‑3.3 – Ekran durumları
```text
Her veri ekranı şu durumları gösterir:
- ilk yükleme: ortada CircularProgressIndicator;
- hata ve veri yok: EmptyCard + "Tekrar Dene";
- hata ama eski veri var: eski veri yerinde, üstünde ConnectionWarning;
- boş: ne zaman dolacağını anlatan EmptyCard;
- 401: goToLogin(context, sunucunun mesajı).
Aşağı çekince yenilenir (RefreshIndicator). Arka arkaya istek gönderilince yalnız son isteğin
cevabı ekrana yazılır.
```

## Kabul Kriterleri
- **AC‑3.1** Bağlantı yokken hata ve "Tekrar Dene", sonra ekran dolar (OT‑33, GA‑07).
- **AC‑3.2** Oturum sunucuda düşünce giriş ekranı ve sebep görünür (OT‑34, KP‑13).
- **AC‑3.3** Kurye ana ekranında boş durum kartı (OT‑32).
- **AC‑3.4** 320 px genişlikte ve 1,5 kat yazıda düğme ve başlıklar taşmaz.

## Kapsam Dışı
- Açık tema yok; uygulama koyu temadır.

## Çıktılar
`lib/widgets/feedback.dart`, `lib/widgets/gradient_button.dart`, `lib/widgets/hero_card.dart`
