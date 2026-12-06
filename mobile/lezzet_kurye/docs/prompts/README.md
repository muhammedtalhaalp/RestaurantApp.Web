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
- **Referans verilen dokümanlar:** 01-proje-tanimi.md, modules/…

## Komut
<yapay zekâya verilen metnin tamamı>

## Sonuç
- Oluşturulan / değişen dosyalar
- Yapay zekânın verdiği kararlar ve gerekçeleri

## İnceleme ve test
- Kod incelemesinde bulunan ve düzeltilen sorunlar
- Denenen kabul ölçütleri ve sonuçları
- `flutter analyze` sonucu

## Commit
<commit kısa kodu ve başlığı>
```

## Geriye dönük kayıtlar
PDD sürecinden önce geliştirilen ekranlar (kurye, garson, giriş, profil) için komut metinleri düzenli
tutulmamıştır. Bu ekranlar `geriye-donuk-` önekli kayıtlarda git geçmişinden derlenerek anlatılacaktır;
bu kayıtlar o tarihte verilmiş komutların birebir kopyası **değildir** ve bu açıkça belirtilir.
