# Kimlik-yetki dokümanı ve modül dokümanları

- **Tarih:** 2026-12-14
- **Araç / model:** Claude Code (Claude Opus 5.5)
- **İlgili gereksinimler:** AUTH-01…10, PROF-01…03, NFR-02, NFR-03, NFR-10, STF-01…05, NTF-01…04, DLV-05
- **Referans verilen dokümanlar:** 02-fonksiyonel-gereksinimler.md, 03-teknik-mimari.md; sunucuda
  `AuthController`, `Filters/JwtAuthorizeAttribute`, controller'lardaki `[JwtAuthorize]` satırları; mobilde
  `core/session.dart`, `core/api_client.dart`

## Komut
Öğrencinin verdiği komut:

```
bugün 06-kimlik-yetki.md ile modules klasörünü yapalım. kimlik kısmında girişten çıkışa kadar ne oluyorsa (token ne kadar geçerli, nerde saklanıyor, ilk şifre, kodla şifre değiştirme, hesap pasif yapılınca telefonda ne oluyor) koddan bakarak yaz, uydurma.

- bir de rol x işlem tablosu istiyorum: admin, garson, kurye neyi yapabiliyor neyi yapamıyor, hangi endpoint ve sunucu bunu nerde engelliyor. daha yapılmamış admin ekranlarını planlı diye işaretle.
- modules altında her modül için ayrı dosya aç (giriş/profil, garson, kurye, admin raporları, personel, bildirimler-ayarlar). içinde ekranlar, kullandığı endpointler, iş kuralları ve test senaryoları olsun.
- planlı modüllerde sunucuda endpoint yoksa ne eklenmesi gerektiğini yaz ama kodu şimdi yazma.
- web tarafındaki yetkiyle uyuşmayan bi yer görürsen kodu değiştirme, dokümana not düş bana da söyle.
- readme'deki tabloyu güncelle, bu komutun kaydını prompts'a ekle.
```

## Sonuç
**Yeni dosyalar**
- `06-kimlik-yetki.md`:
  - roller ve mobilde kimin giriş yapabildiği;
  - giriş akışı (sıra diyagramı) ve deneme sınırı;
  - token: 8 saat, şifreli depo, çerezin neden gerektiği;
  - sunucunun her istekteki 6 denetimi ve mobilin 401/403'e verdiği cevap;
  - şifre akışları (ilk şifre, değiştirme, şifremi unuttum, kayıt);
  - rol × işlem matrisi (ortak, garson, kurye, admin; her satırda yetkiyi veren `[JwtAuthorize]`);
  - web–mobil yetki farkları (YT-01…05);
  - yetki test senaryoları (YS-01…11).
- `modules/README.md` (modül haritası ve şablon) ve 6 modül dosyası: `kimlik-profil.md`, `garson.md`,
  `kurye.md`, `admin-raporlar.md`, `personel.md`, `bildirimler-ayarlar.md`. Her birinde ekranlar, uç noktalar,
  iş kuralları, dosyalar ve numaralı test senaryoları var (KP, GA, KU, AR, PE, BA).

**Değişen dosyalar**
- `README.md`: 06 ve modules/ "Hazır" olarak işaretlendi.
- `02-fonksiyonel-gereksinimler.md`: STF-05 notu düzeltildi (aşağıda YT-04).

**Bulunan yetki farkları (kod değiştirilmedi)**
- **YT-01:** `/Admin/GetKitchenReportByDate` Garson ve Kasiyer'e de açık, ama bu veriyi kullanan tek web sayfası
  yalnız Admin'e açık. Garson token'ıyla günün siparişleri ve tutarları okunabiliyor. Mutfak raporu ekranı
  yazılırken Admin'e daraltılması önerildi.
- **YT-02:** Personel düzenleyen bir action yok (web'de de yok). STF-03 için ortak `UpdateStaff` önerildi.
- **YT-03:** `GetStaffList` yalnız aktif personeli döndürüyor. İsteğe bağlı `includeInactive` parametresi önerildi.
- **YT-04:** 02'deki "sunucu STF-05'i denetlemiyor" notu kısmen yanlıştı. Personel action'ları Admin
  hesaplarını hiç bulmuyor, yani Admin kendini pasif yapamıyor. Not düzeltildi.
- **YT-05:** Deneme süresi dolmuş restoranda giriş başarılı oluyor, sonraki istekler 403 `trial_expired`
  alıyor. Kapsam dışı bırakıldı.

**Verilen tasarım kararları**
- Kurye teslimat geçmişi için mevcut `GetMyOrders` yalnız bugünü verdiğinden, aynı kurye süzgeciyle tarih alan
  bir okuma action'ı önerildi.
- Bildirim geçmişi için `Notifications` tablosu ve `NotificationController` taslağı yazıldı. Kayıtlar 30 gün
  tutulacak.
- Kayıt ekranı Admin girişiyle aynı gün açılacak; yoksa kayıt olan restoran sahibi mobilde giriş yapamaz.

## İnceleme ve test
- Matristeki her satır controller'daki `[JwtAuthorize]` satırıyla karşılaştırıldı. Sınıf ve action
  filtrelerinin ikisinin de uygulandığı hesaba katıldı.
- Denetimlerin sırası ve mesajları `JwtAuthorizeAttribute`'tan, token süresi `JwtHelper`'dan, 30 sn önbellek
  `UserStatus`'tan okundu.
- İlk taslakta iki yanlış bulunup düzeltildi:
  - YT-01'de uç noktanın web'de garson tarafından kullanıldığı yazılmıştı. Kodda bu veriyi yalnız Admin'e
    açık Mutfak Raporu sayfası kullanıyor. Bulgu "fazla açık uç nokta" olarak yeniden yazıldı.
  - Profil modülünde şifre alanlarının "göster" düğmeli olduğu ve kod kutusuna yapıştırmanın çalıştığı
    yazılmıştı. Kodda "göster" düğmesi yalnız giriş ekranında var. Cümle düzeltildi.
- Yetki senaryoları (YS-01…11) bu adımda çalıştırılmadı. Aşama 4'teki testlerin girdisi olarak yazıldı.
- Uygulama kodu değişmediği için `flutter analyze` çalıştırılmadı.

## Commit
Bu kaydın eklendiği commit: "Mobil PDD: kimlik-yetki ve modül dokümanları"
