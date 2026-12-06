# 02 – Fonksiyonel Gereksinimler

Her gereksinimin bir numarası vardır. Komut kayıtları (`prompts/`), modül dokümanları ve testler bu numaralara atıf yapar.

**Durum:** ✅ Mevcut · 🔜 Planlı
**Roller:** A = Admin, K = Kasiyer, G = Garson, Ku = Kurye, H = Herkes (giriş yapmamış dahil)

## 1. Kimlik doğrulama ve oturum (AUTH)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| AUTH-01 | Kullanıcı e-posta ve şifreyle giriş yapar. | H | ✅ |
| AUTH-02 | Yalnızca mobilde desteklenen roller giriş yapabilir; diğer roller anlaşılır bir mesajla reddedilir. | H | ✅ (G, Ku) → 🔜 (A, K eklenecek) |
| AUTH-03 | Oturum (token, rol, ad) cihazda şifreli depoda saklanır; uygulama yeniden açıldığında tekrar giriş istenmez. | H | ✅ |
| AUTH-04 | Personel geçici şifreyle ilk girişte kendi şifresini belirlemeden hiçbir ekrana geçemez. | H | ✅ |
| AUTH-05 | Kullanıcı çıkış yapabilir; çıkışta token ve bildirim kaydı silinir. | A K G Ku | ✅ |
| AUTH-06 | Sunucu 401 döndürdüğünde (token süresi doldu, hesap pasif) kullanıcı giriş ekranına yönlendirilir. | A K G Ku | ✅ |
| AUTH-07 | Yeni restoran kaydı: restoran adı, ad soyad, e-posta, şifre; e-postaya gelen 6 haneli kodla doğrulanır. Doğrulamadan hesap açılmaz. | H | 🔜 |
| AUTH-08 | Şifremi unuttum: e-posta → kod → yeni şifre. | H | 🔜 |
| AUTH-09 | Sunucu adresi giriş ekranından değiştirilebilir (geliştirme ve kurulum için). | H | ✅ |

**Kabul ölçütleri (örnek):** Yanlış şifrede "E-posta veya şifre hatalı" gösterilir; 5 hatalı denemeden sonra sunucunun bekleme mesajı aynen gösterilir. Kod yanlışsa kod kutuları temizlenir ve tekrar denenebilir.

## 2. Profil ve ayarlar (PROF)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| PROF-01 | Kullanıcı adını ve e-postasını görür ve günceller. | A K G Ku | ✅ |
| PROF-02 | Şifre değişikliği e-postaya gelen kodla onaylanır. | A K G Ku | ✅ |
| PROF-03 | Ayarlar ekranı: sunucu adresi, bildirimleri açma/kapama, uygulama sürümü. | A K G Ku | 🔜 |

## 3. Yönetici paneli (DASH)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| DASH-01 | Bugünkü ciro, sipariş sayısı, ortalama adisyon ve açık masa sayısı kartlarla gösterilir. | A | 🔜 |
| DASH-02 | Dünün aynı saatine göre değişim yüzdesi gösterilir. | A | 🔜 |
| DASH-03 | Panelden personel, ürün, sipariş ve gün sonu ekranlarına geçilir. | A | 🔜 |
| DASH-04 | Aşağı çekerek yenileme yapılır. | A | 🔜 |

## 4. Siparişler (ORD)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| ORD-01 | Seçilen günün siparişleri listelenir (masa/paket, tutar, durum, saat). | A K | 🔜 |
| ORD-02 | Liste metinle aranır (masa adı, sipariş no) ve tür, ödeme, durum ile filtrelenir. | A K | 🔜 |
| ORD-03 | Sipariş detayında kalemler, adetler, iade/iptal bilgisi ve ödemeler görünür. | A K | 🔜 |
| ORD-04 | Garson masadaki açık siparişin kalemlerini ve mutfak durumunu (hazırlanıyor/hazır/servis edildi) görür. | G | ✅ |
| ORD-05 | Garson menüden ürün seçip adet ve not girerek siparişi mutfağa gönderir; fiyatı sunucu belirler. | G | ✅ |
| ORD-06 | Garson hazır siparişleri görür ve "servis ettim" ile onaylar. | G | ✅ |

## 5. Masalar (TBL)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| TBL-01 | Masalar bölümlere göre (Salon, Bahçe…) filtrelenerek boş/dolu durumuyla listelenir. | G | ✅ |
| TBL-02 | Masaya dokunulunca masa detayı açılır. | G | ✅ |

## 6. Paket servis / kurye (DLV)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| DLV-01 | Kurye yalnızca kendisine atanmış teslimatları görür. | Ku | ✅ |
| DLV-02 | Adres haritada açılabilir, müşteri tek dokunuşla aranabilir. | Ku | ✅ |
| DLV-03 | Kurye siparişi "yola çıktı" olarak işaretler. | Ku | ✅ |
| DLV-04 | Kapıda ödemeli siparişte nakit/kart seçilerek teslimat tamamlanır; online ödenmişse tahsilat istenmez. | Ku | ✅ |

## 7. Personel yönetimi (STF)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| STF-01 | Personel listesi ad, rol ve aktiflik durumuyla gösterilir; rol ve ada göre filtrelenir. | A | 🔜 |
| STF-02 | Yeni personel eklenir (ad, e-posta, rol); sistem geçici şifre üretir ve personel ilk girişte kendi şifresini belirler. | A | 🔜 |
| STF-03 | Personelin adı, e-postası ve rolü güncellenir. | A | 🔜 |
| STF-04 | Siparişlerde kaydı olan personel silinmez, pasif yapılır; pasif personel giriş yapamaz. | A | 🔜 |

## 8. Ürün yönetimi (PRD)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| PRD-01 | Ürünler kategoriye göre listelenir, adla aranır. | A K | 🔜 |
| PRD-02 | Ürün eklenir ve güncellenir (ad, kategori, fiyat 0–1.000.000 ₺, açıklama). | A | 🔜 |
| PRD-03 | Ürün satışa açılır/kapatılır ("tükendi"). | A | 🔜 |
| PRD-04 | Kasiyer ürünleri yalnızca görüntüler; düzenleme düğmeleri görünmez ve sunucu da reddeder. | K | 🔜 |

## 9. Gün sonu (EOD)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| EOD-01 | Seçilen günün raporu: toplam satış, sipariş sayısı, ödeme türleri (nakit, kart, yemek kartı, online, ödenmemiş), iadeler, iptaller. | A K | 🔜 |
| EOD-02 | Kasa bölümü: açılış, beklenen nakit, sayılan nakit, fark. | A K | 🔜 |
| EOD-03 | Tarih seçiciyle geçmiş bir günün raporu açılır. | A K | 🔜 |
| EOD-04 | Gün kapanmışsa kapanış bilgisi (kim, ne zaman, fark) gösterilir. | A K | 🔜 |

## 10. Bildirimler (NTF)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| NTF-01 | Kuryeye atama, sipariş hazır ve iptal bildirimi gelir. | Ku | ✅ |
| NTF-02 | Garsona masasının siparişi hazır olduğunda bildirim gelir. | G | ✅ |
| NTF-03 | Gönderilen bildirimler sunucuda saklanır; Bildirimler ekranında okunmuş/okunmamış olarak listelenir. | A K G Ku | 🔜 |
| NTF-04 | Bildirime dokununca ilgili ekran açılır; tümü okundu işaretlenebilir. | A K G Ku | 🔜 |

## 11. Fonksiyonel olmayan gereksinimler (NFR)

| No | Gereksinim |
|---|---|
| NFR-01 | **Online çalışma:** Tüm veriler sunucudan okunur ve sunucuya yazılır; uygulamada mock/statik veri yoktur. |
| NFR-02 | **Sunucu tarafı yetki:** Her işlem sunucuda rol ve şirket kontrolünden geçer. Mobilde düğme gizlemek tek başına yetki sayılmaz. |
| NFR-03 | **Çok kiracılık:** Kullanıcı yalnızca kendi restoranının verisini görür; şirket bilgisi istekten değil token'dan alınır. |
| NFR-04 | **Güvenli iletişim:** Canlı ortamda yalnızca HTTPS; düz HTTP yalnızca geliştirme (debug) sürümünde açıktır. |
| NFR-05 | **Gizli bilgiler:** Şifre, token, Firebase anahtarı koda ve depoya yazılmaz. |
| NFR-06 | **Durumlar:** Her veri ekranında yükleniyor, hata (tekrar dene düğmesiyle) ve boş durum ele alınır. |
| NFR-07 | **Uyumlu tasarım:** Küçük telefon ile tablet arasında taşma olmadan çalışır. |
| NFR-08 | **Tutarlı görünüm:** Tüm ekranlar ortak tema ve bileşenleri kullanır (bkz. `05-arayuz-kurallari.md`). |
| NFR-09 | **Dil:** Arayüz Türkçedir; para "1.234,50 ₺" biçiminde gösterilir. |
| NFR-10 | **Tek iş kuralı kaynağı:** Mobil, web'in kullandığı sunucu işlemlerini çağırır; iş kuralı mobilde kopyalanmaz. |
| NFR-11 | **Kod kalitesi:** `flutter analyze` uyarısız; her yeni modülde test senaryoları yazılır. |

## 12. Ekran listesi (hedef)

| # | Ekran | Rol | Gereksinimler | Durum |
|---|---|---|---|---|
| 1 | Giriş | H | AUTH-01, 02, 09 | ✅ |
| 2 | İlk şifre belirleme | H | AUTH-04 | ✅ |
| 3 | Kayıt + e-posta kodu | H | AUTH-07 | 🔜 |
| 4 | Şifremi unuttum | H | AUTH-08 | 🔜 |
| 5 | Profil | A K G Ku | PROF-01, 02 | ✅ |
| 6 | Ayarlar | A K G Ku | PROF-03 | 🔜 |
| 7 | Bildirimler | A K G Ku | NTF-03, 04 | 🔜 |
| 8 | Teslimatlarım | Ku | DLV-01…04 | ✅ |
| 9 | Garson ana ekranı (sekmeler) | G | — | ✅ |
| 10 | Masalar | G | TBL-01 | ✅ |
| 11 | Masa detayı | G | ORD-04, TBL-02 | ✅ |
| 12 | Menü ve sepet | G | ORD-05 | ✅ |
| 13 | Hazır siparişler | G | ORD-06 | ✅ |
| 14 | Yönetici paneli | A | DASH-01…04 | 🔜 |
| 15 | Sipariş listesi | A K | ORD-01, 02 | 🔜 |
| 16 | Sipariş detayı | A K | ORD-03 | 🔜 |
| 17 | Gün sonu raporu | A K | EOD-01…04 | 🔜 |
| 18 | Personel listesi | A | STF-01, 04 | 🔜 |
| 19 | Personel ekle/düzenle | A | STF-02, 03 | 🔜 |
| 20 | Ürün listesi | A K | PRD-01, 03, 04 | 🔜 |
| 21 | Ürün ekle/düzenle | A | PRD-02 | 🔜 |
