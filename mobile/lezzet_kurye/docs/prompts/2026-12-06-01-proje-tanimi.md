# Proje tanımı ve fonksiyonel gereksinimler

- **Tarih:** 2026-12-06
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** tümü (ilk tanım)
- **Referans verilen kaynaklar:** ders proje duyurusu (Flutter + PDD), mevcut `lib/` kodu, sunucu uç noktaları, git geçmişi
- **Amaç:** Projenin problemini, rollerini, kapsamını ve numaralı gereksinimlerini yazmak.
- **Kabul kriterleri:** Her mevcut ekranın gereksinimi koddaki sunucu çağrısıyla eşleşir; planlı ekranlar 🔜 ile ayrılır.

## Komut
Öğrencinin verdiği komutlar (sırasıyla):

1. > "mobil yazılım geliştirme için hocamız bir açıklama yazısı göndermiş … bu dosyayı okuyup bize bir yol haritası çıkar"
2. > "hoca git linkini de istediğinden tüm işi 3-5 güne yığmayalım. ben dedikçe gün be gün hazırlayalım ona göre commit edelim"
3. > "bugünün işine başlayalım"

Yapay zekâ önce duyurudaki şartları mevcut uygulamayla karşılaştırıp 4 aşamalı bir yol haritası önerdi
(PDD dokümanları → yeni roller ve ekranlar → online erişim → test ve teslim); öğrenci onayladı.
Bugünün işi: dokümantasyon iskeleti, `01-proje-tanimi.md`, `02-fonksiyonel-gereksinimler.md`.

## Sonuç
- `docs/README.md` – doküman haritası ve PDD çalışma akışı
- `docs/01-proje-tanimi.md` – problem, çözüm, roller, kapsam / kapsam dışı, başarı ölçütleri
- `docs/02-fonksiyonel-gereksinimler.md` – numaralı gereksinimler (AUTH, PROF, DASH, ORD, TBL, DLV, STF, PRD, EOD, NTF), NFR'ler, 21 ekranlık hedef liste
- `docs/prompts/README.md` – komut kaydı şablonu

Verilen kararlar:
- Mutfak rolleri mobil kapsam dışında bırakıldı (web mutfak ekranı kullanılıyor); mobilde 4 rol: Admin, Kasiyer, Garson, Kurye.
- Mevcut ekranlar ✅, yeni ekranlar 🔜 ile işaretlendi; böylece ders kapsamında yapılan iş ayrı görünür.
- Bildirim geçmişi için sunucuda yeni bir tablo gerekecek (NTF-03); ayrıntısı `04-veritabani-tasarimi.md`'de.

## İnceleme
- Mevcut gereksinimler (✅) koddaki sunucu çağrılarıyla tek tek karşılaştırıldı.
- Kod değişmedi; test gerekmedi.

## Commit
Bu kaydın eklendiği commit: "Mobil PDD: proje tanımı ve fonksiyonel gereksinimler"
