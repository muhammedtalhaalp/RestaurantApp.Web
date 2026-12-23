# 02 – Fonksiyonel Gereksinimler

Her gereksinimin bir numarası vardır. Komut kayıtları (`prompts/`), modül dokümanları ve testler bu numaralara atıf yapar.

**Durum:** ✅ Mevcut · 🔜 Planlı
**Roller:** A = Admin, G = Garson, Ku = Kurye, H = Herkes (giriş yapmamış dahil)

Mobilde üç rol vardır. **Garson** ve **Kurye** mobilde işlerini yapar. **Admin** mobilde ağırlıklı olarak
bilgi alır: raporlar salt okunurdur, Admin'in mobilde işlem yapabildiği tek modül personel yönetimidir.
Kasiyer ve mutfak rolleri web panelini kullanır.

## 1. Kimlik doğrulama ve oturum (AUTH)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| AUTH-01 | Kullanıcı e-posta ve şifreyle giriş yapar. | H | ✅ |
| AUTH-02 | Yalnızca mobilde desteklenen roller (Admin, Garson, Kurye) giriş yapabilir; diğer roller anlaşılır bir mesajla reddedilir. | H | ✅ |
| AUTH-03 | Oturum (token, rol, ad) cihazda şifreli depoda saklanır; uygulama yeniden açıldığında tekrar giriş istenmez. | H | ✅ |
| AUTH-04 | Personel geçici şifreyle ilk girişte kendi şifresini belirlemeden hiçbir ekrana geçemez. | H | ✅ |
| AUTH-05 | Kullanıcı çıkış yapabilir; çıkışta token ve bildirim kaydı silinir. | A G Ku | ✅ |
| AUTH-06 | Sunucu 401 döndürdüğünde (token süresi doldu, hesap pasif) kullanıcı giriş ekranına yönlendirilir. | A G Ku | ✅ |
| AUTH-07 | Yeni restoran kaydı: restoran adı, ad soyad, e-posta, şifre; e-postaya gelen 6 haneli kodla doğrulanır. Doğrulamadan hesap açılmaz. Kayıt olan kişi restoranın Admin'i olur. | H | ✅ |
| AUTH-08 | Şifremi unuttum: e-posta → kod → yeni şifre. | H | ✅ |
| AUTH-09 | Sunucu adresi giriş ekranından değiştirilebilir (geliştirme ve kurulum için). | H | ✅ |
| AUTH-10 | Girişten sonra role göre ana ekran açılır: Admin → Admin ana ekranı, Garson → masalar, Kurye → teslimatlar. | A G Ku | ✅ |

**Kabul ölçütleri (örnek):** Yanlış şifrede "E-posta veya şifre hatalı" gösterilir; 5 hatalı denemeden sonra
sunucunun bekleme mesajı aynen gösterilir. Kod yanlışsa kod kutuları temizlenir ve tekrar denenebilir.
Kasiyer ya da mutfak hesabıyla girişte "Bu hesap web panelini kullanır" anlamında bir mesaj gösterilir.

## 2. Profil ve ayarlar (PROF)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| PROF-01 | Kullanıcı adını ve e-postasını görür ve günceller. | A G Ku | ✅ |
| PROF-02 | Şifre değişikliği e-postaya gelen kodla onaylanır. | A G Ku | ✅ |
| PROF-03 | Kullanıcı 30 hazır avatardan birini seçer (ya da baş harflerine döner); avatar profil düğmesinde ve personel listesinde görünür. | A G Ku | ✅ |
| PROF-03 | Ayarlar ekranı: sunucu adresi, bildirimleri açma/kapama, uygulama sürümü. Ayarlar telefonda saklanır. | A G Ku | ✅ |

## 3. Admin ana ekranı ve ciro (FIN)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| FIN-01 | Admin ana ekranı bugünkü ciro, sipariş sayısı ve ortalama adisyonu kartlarla gösterir; Admin'in diğer sayfalarına buradan geçilir. | A | ✅ |
| FIN-02 | Ciro ekranında bugün / son 7 gün / son 30 gün seçilerek toplam ciro, sipariş sayısı, ortalama adisyon ve ödeme türlerine (nakit, kart, yemek kartı, online, henüz ödenmemiş) dağılım görülür. | A | ✅ |
| FIN-03 | Bugünün değerleri dünün aynı saatine göre değişim yüzdesiyle gösterilir. | A | ✅ |
| FIN-04 | Satış grafiği gösterilir: bugün saatlere, son 7 gün günlere, son 30 gün seçiliyken son 6 aya göre. | A | ✅ |
| FIN-05 | Satış kanallarına göre (masa, telefon, gel-al, platformlar) brüt tutar, platform komisyonu ve net tutar listelenir. | A | ✅ |
| FIN-06 | Ekranlar aşağı çekilerek yenilenir; tutar ve ortalamalar sunucuda hesaplanır, mobil yalnızca gösterir. | A | ✅ |
| FIN-07 | En çok satan ürünler yalnız mutfakta hazırlanan ürünlerden (porsiyon) oluşur; "adetle satılır" kategorideki içecekler bu listeye girmez. | A | ✅ |

## 4. Gün sonu (EOD)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| EOD-01 | Seçilen günün raporu: toplam satış, sipariş sayısı, ödeme türleri (nakit, kart, yemek kartı, online, ödenmemiş), iadeler ve iptaller (sebebiyle), indirim ve ikram toplamı. | A | ✅ |
| EOD-02 | Kasa bölümü: açılış, beklenen nakit, sayılan nakit, fark; kuryede kalan nakit ayrıca gösterilir. | A | ✅ |
| EOD-03 | Geçmiş bir günün raporu önceki / sonraki gün oklarıyla ya da ayın günleri listesinden (satış, sipariş sayısı, kapanış durumu) açılır. Bugünün hangi gün olduğunu sunucu, restoranın gün sonu ayarına göre belirler. | A | ✅ |
| EOD-04 | Gün kapanmışsa kapanış bilgisi (kim, ne zaman, fark), kapanmamışsa "gün açık" ya da geçmiş günde "kapatılmadı" bilgisi gösterilir. Kapanıştan sonra rakam değiştiyse uyarılır. Gün kapatma işlemi web'de yapılır. | A | ✅ |

## 5. Satış tahmini (FCST)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| FCST-01 | Tahmin günü için beklenen toplam porsiyon (içecekler hariç), içecek adedi ve ciro gösterilir. | A | ✅ |
| FCST-02 | En çok satılması beklenen yemekler porsiyonlarıyla listelenir; tümü açılabilir. İçecek ve paketli ürünler ayrı bölümde adet olarak gösterilir. | A | ✅ |
| FCST-03 | Tahminin güvenilirlik etiketi ve geçen haftanın gerçekleşen değeri gösterilir. | A | ✅ |
| FCST-04 | Maliyet kartlarından hesaplanan malzeme ihtiyacı (fire dahil) listelenir; kaç ürünün kartı olduğu yazar. | A | ✅ |
| FCST-05 | Henüz tahmin yoksa ya da veri yetersizse bunun nedeni açıklanır. Tahmin sunucuda üretilir; mobil yalnızca gösterir. | A | ✅ |

## 6. Mutfak raporları (KIT)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| KIT-01 | Mutfak performansı: bugün / son 7 gün / son 30 gün için ortalama hazırlık süresi, hazırlanan sipariş sayısı ve 15 dakikayı geçen siparişler gösterilir. | A | ✅ |
| KIT-02 | Saatlere göre ortalama hazırlık süresi ve en çok çıkan yemekler gösterilir. | A | ✅ |
| KIT-03 | Mutfak raporu: seçilen günün siparişleri, içerikleri ve tutarları listelenir; iptal edilenler işaretlenir ve toplama girmez. | A | ✅ |

## 7. Personel yönetimi (STF)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| STF-01 | Personel listesi ad, rol ve aktiflik durumuyla gösterilir; ada göre aranır, role göre filtrelenir. | A | ✅ |
| STF-02 | Yeni personel eklenir (ad, e-posta, rol); sistem geçici şifre üretir ve personel ilk girişte kendi şifresini belirler. | A | ✅ |
| STF-03 | Personelin adı, e-postası ve rolü güncellenir. | A | ✅ |
| STF-04 | Siparişlerde kaydı olan personel silinmez, pasif yapılır; pasif personel giriş yapamaz. | A | ✅ |
| STF-05 | Admin kendi hesabını pasif yapamaz ve kendi rolünü değiştiremez. | A | ✅ |

Not: STF-05 sunucuda sağlanır: personel action'ları Admin hesaplarını bulmaz ve kimseye Admin rolü veremez
(bkz. `06-kimlik-yetki.md` YT-02, YT-04 ve `modules/personel.md`).

## 8. Masalar ve masa siparişleri (TBL, ORD)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| TBL-01 | Masalar bölümlere göre (Salon, Bahçe…) filtrelenerek boş/dolu durumuyla listelenir. | G | ✅ |
| TBL-02 | Masaya dokunulunca masa detayı açılır. | G | ✅ |
| ORD-01 | Garson masadaki açık siparişin kalemlerini ve mutfak durumunu (hazırlanıyor/hazır/servis edildi) görür. | G | ✅ |
| ORD-02 | Garson menüden ürün seçip adet ve not girerek siparişi mutfağa gönderir; fiyatı sunucu belirler. | G | ✅ |
| ORD-03 | Garson hazır siparişleri görür ve "servis ettim" ile onaylar. | G | ✅ |

## 9. Paket servis / kurye (DLV)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| DLV-01 | Kurye yalnızca kendisine atanmış teslimatları görür. | Ku | ✅ |
| DLV-02 | Adres haritada açılabilir, müşteri tek dokunuşla aranabilir. | Ku | ✅ |
| DLV-03 | Kurye siparişi "yola çıktı" olarak işaretler. | Ku | ✅ |
| DLV-04 | Kapıda ödemeli siparişte nakit/kart seçilerek teslimat tamamlanır; online ödenmişse tahsilat istenmez. | Ku | ✅ |
| DLV-05 | Teslimat geçmişi: kurye seçtiği gündeki tamamlanmış teslimatlarını, topladığı nakdi ve henüz kasaya teslim etmediği tutarı görür. | Ku | ✅ |

## 10. Bildirimler (NTF)

| No | Gereksinim | Rol | Durum |
|---|---|---|---|
| NTF-01 | Kuryeye atama, sipariş hazır ve iptal bildirimi gelir. | Ku | ✅ |
| NTF-02 | Garsona masasının siparişi hazır olduğunda bildirim gelir. | G | ✅ |

Admin'e bildirim gönderilmez; bu yüzden Bildirimler ekranı yalnız garson ve kuryede vardır (2026-12-21).
| NTF-03 | Gönderilen bildirimler sunucuda saklanır; Bildirimler ekranında okunmuş/okunmamış olarak listelenir. | G Ku | ✅ |
| NTF-04 | Bildirime dokununca ilgili ekran açılır; tümü okundu işaretlenebilir, bildirim silinebilir. | G Ku | ✅ |

## 11. Fonksiyonel olmayan gereksinimler (NFR)

| No | Gereksinim |
|---|---|
| NFR-01 | **Online çalışma:** Tüm veriler sunucudan okunur ve sunucuya yazılır; uygulamada mock/statik veri yoktur. |
| NFR-02 | **Sunucu tarafı yetki:** Her işlem sunucuda rol ve şirket kontrolünden geçer. Mobilde düğme gizlemek tek başına yetki sayılmaz; örneğin garson Admin raporunu istediğinde sunucu 403 döner. |
| NFR-03 | **Çok kiracılık:** Kullanıcı yalnızca kendi restoranının verisini görür; şirket bilgisi istekten değil token'dan alınır. |
| NFR-04 | **Güvenli iletişim:** Canlı ortamda yalnızca HTTPS; düz HTTP yalnızca geliştirme (debug) sürümünde açıktır. |
| NFR-05 | **Gizli bilgiler:** Şifre, token, Firebase anahtarı koda ve depoya yazılmaz. |
| NFR-06 | **Durumlar:** Her veri ekranında yükleniyor, hata (tekrar dene düğmesiyle) ve boş durum ele alınır. |
| NFR-07 | **Uyumlu tasarım:** Küçük telefon ile tablet arasında taşma olmadan çalışır. |
| NFR-08 | **Tutarlı görünüm:** Tüm ekranlar ortak tema ve bileşenleri kullanır (bkz. `05-arayuz-kurallari.md`). |
| NFR-09 | **Dil:** Arayüz Türkçedir; para "1.234,50 ₺" biçiminde gösterilir. |
| NFR-10 | **Tek iş kuralı kaynağı:** Mobil, web'in kullandığı sunucu işlemlerini çağırır; iş kuralı ve rapor hesabı mobilde kopyalanmaz. |
| NFR-11 | **Kod kalitesi:** `flutter analyze` uyarısız; her yeni modülde test senaryoları yazılır. |

## 12. Ekran listesi (hedef: 22 ekran)

| # | Ekran | Rol | Gereksinimler | Durum |
|---|---|---|---|---|
| 1 | Giriş | H | AUTH-01, 02, 09, 10 | ✅ |
| 2 | İlk şifre belirleme | H | AUTH-04 | ✅ |
| 3 | Kayıt + e-posta kodu | H | AUTH-07 | ✅ |
| 4 | Şifremi unuttum | H | AUTH-08 | ✅ |
| 5 | Profil | A G Ku | PROF-01, 02, 03, AUTH-05 | ✅ |
| 6 | Ayarlar | A G Ku | PROF-03 | ✅ |
| 7 | Bildirimler | G Ku | NTF-03, 04 | ✅ |
| 8 | Garson ana ekranı (sekmeler) | G | AUTH-10 | ✅ |
| 9 | Masalar | G | TBL-01 | ✅ |
| 10 | Masa detayı | G | TBL-02, ORD-01 | ✅ |
| 11 | Menü ve sepet | G | ORD-02 | ✅ |
| 12 | Hazır siparişler | G | ORD-03 | ✅ |
| 13 | Teslimatlarım | Ku | DLV-01…04 | ✅ |
| 14 | Teslimat geçmişi | Ku | DLV-05 | ✅ |
| 15 | Admin ana ekranı | A | FIN-01, AUTH-10 | ✅ |
| 16 | Ciro | A | FIN-02…07 | ✅ |
| 17 | Gün sonu | A | EOD-01…04 | ✅ |
| 18 | Satış tahmini | A | FCST-01…05 | ✅ |
| 19 | Mutfak performansı | A | KIT-01, 02 | ✅ |
| 20 | Mutfak raporu | A | KIT-03 | ✅ |
| 21 | Personel listesi | A | STF-01, 04, 05 | ✅ |
| 22 | Personel ekle / düzenle | A | STF-02, 03, 05 | ✅ |

Durum: 22 ekranın hepsi hazır; hepsi 23 Aralık'ta gerçek telefonda denendi.

## 13. Kapsam değişiklikleri

| Tarih | Değişiklik | Gerekçe |
|---|---|---|
| 2026-12-08 | Kasiyer rolü mobil kapsamdan çıkarıldı. | Kasiyerin işi kasa başında, web POS'ta yapılır. |
| 2026-12-08 | Ürün yönetimi (ürün listesi, ekle/düzenle, satışa aç/kapat) ve sipariş listesi/detayı çıkarıldı. | Admin mobilde bilgi alır; menü düzenleme web'de daha uygundur. |
| 2026-12-08 | Admin için Ciro, Gün sonu, Satış tahmini, Mutfak performansı, Mutfak raporu (salt okunur) ve Personel yönetimi eklendi; Kurye için Teslimat geçmişi eklendi. | İşletme sahibinin dükkân dışındayken ihtiyaç duyduğu bilgiler. |
| 2026-12-08 | Gereksinimler yeniden numaralandı: eski DASH → FIN, ORD-04…06 → ORD-01…03; PRD bölümü kaldırıldı. | Kapsam değişikliği |
| 2026-12-19 | KIT-02 "ürünlere göre hazırlık süresi" yerine "saatlere göre süre ve en çok çıkan yemekler" oldu. | Hazır olma zamanı siparişin tamamı için tutulur (`AppOrders.ReadyDate`); ürün bazında süre ölçülmediği için gösterilecek sayı gerçek olmazdı. |
