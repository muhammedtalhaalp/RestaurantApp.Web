# Arayüz iyileştirme: profil düğmesi, görünüm, alt tuşlar

- **Tarih:** 2026-12-17
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** NFR (arayüz kuralları)
- **Referans verilen dokümanlar:** 05-arayuz-kurallari.md

## Komut

```
profil ayarları düğmesi daha düzgün olsun . oraya dokunduğumda profil ayarlarını açıldığı bence belli değil. ve mabil arayüzü biraz daha şık olabilir bence. bi de benim telin altında mesela geri tuşu falan var . bizim rapor sayfasında en alttaki yazılar bunun altında kalabiliyo.
```

## Sonuç
- **Profil düğmesi** (`ProfileButton`, bütün roller): baş harfler, "Profil" yazısı ve ayar simgesi.
- **Alt tuşlar:** içerik telefonun geri / ana ekran tuşlarının üstünde biter. Tek yerden, `AppBackground` içinde
  çözüldü; profil, menü ve masa detayı ekranları da bu zemine geçti. Ayın günleri listesi de düzeltildi.
- **Görünüm:** web panelinin yazı tipi (Plus Jakarta Sans, `assets/fonts`), asıl sayı için mor geçişli kart
  (`widgets/hero_card.dart`), bölüm başlıklarında simge kutusu. Admin ana ekranında ad ve restoran başlığa taşındı.

## İnceleme ve test
- Ekranlar geçici bir Flutter testiyle, 48 px'lik alt tuş çubuğu taklit edilerek 390 px ve 320 px (1,5 kat yazı)
  genişlikte görüntülendi.
- Bulunan sorunlar: masa detayındaki "Sipariş Al" düğmesi bütün ekranı kaplıyordu (eski bir hata); masalar
  ekranındaki sayaç büyük yazıda taşıyordu. Düzeltildi.
- Yazı tipinin Türkçe harfleri ve ₺ işareti denetlendi.
- `flutter analyze`: sorun yok.

## Commit
Bu kaydın eklendiği commit: "Mobil: profil düğmesi, yazı tipi ve alt tuş boşluğu"
