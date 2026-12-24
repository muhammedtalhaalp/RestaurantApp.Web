# Modüller

Her modülün ayrıntılı tanımı: ekranlar, kullanılan sunucu uç noktaları, iş kuralları ve test senaryoları.
Bir modüle kod yazılmadan önce buradaki dosya güncel olmalıdır; yapay zekâya verilen komut bu dosyaya atıf
yapar (bkz. `../README.md`, PDD çalışma akışı). Yetki ayrıntısı her zaman `../06-kimlik-yetki.md`'dedir.

| Modül | Dosya | Rol | Ekranlar (`02` bölüm 12) | Durum |
|---|---|---|---|---|
| Kimlik ve profil | [kimlik-profil.md](kimlik-profil.md) | H, A G Ku | 1–5 | Hazır |
| Garson | [garson.md](garson.md) | G | 8–12 | Hazır |
| Kurye | [kurye.md](kurye.md) | Ku | 13–14 | Hazır |
| Admin raporları | [admin-raporlar.md](admin-raporlar.md) | A | 15–20 | Hazır |
| Personel | [personel.md](personel.md) | A | 21–22 | Hazır |
| Bildirimler ve ayarlar | [bildirimler-ayarlar.md](bildirimler-ayarlar.md) | A G Ku | 6–7 | Hazır |

## Modül dosyası şablonu
1. **Amaç ve gereksinimler** – kapsadığı gereksinim numaraları.
2. **Ekranlar** – ekran, açıldığı yer, gösterdikleri, eylemler.
3. **Uç noktalar** – yöntem, parametreler, kullanılan cevap alanları; yoksa eklenecek ortak action.
4. **İş kuralları** – sunucuda olan kurallar (mobil kopyalamaz) ve yalnız gösterim kuralları.
5. **Dosyalar** – service, model, ekran dosyaları.
6. **Test senaryoları** – kabul ölçütleri; numaralı, komut kayıtlarında atıf yapılır. Otomatik testle de
   doğrulananlar `../07-test-ve-kalite.md` tablosunda OT koduyla eşleşir (test adında senaryo kodu parantez içinde yazar).
