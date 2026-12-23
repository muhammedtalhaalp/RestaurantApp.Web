# Modül: Personel

## 1. Amaç ve gereksinimler
Admin'in mobilde işlem yapabildiği tek modül: personel listesi, ekleme, düzenleme, pasif yapma.
STF-01…05.

## 2. Ekranlar (`screens/admin/staff/`)

| # | Ekran | İçerik |
|---|---|---|
| 21 | Personel listesi | Arama (ad), rol çipleri, baş harfler, ad, e-posta, rol; çiplerde kişi sayısı, "İşten ayrılanlar" ayrı çip; kişiye dokununca düzenleme; "Personel ekle" |
| 22 | Personel ekle / düzenle | Ad soyad, e-posta, rol (Garson, Kurye, Kasiyer, Mutfak, Mutfak Şefi); seçilen rolün nerede çalıştığı yazar; düzenlemede "İşten Çıkar" ya da "Hesabını Yeniden Aç" |

## 3. Uç noktalar

| İşlem | Uç nokta | Durum |
|---|---|---|
| Liste | `/Admin/GetStaffList` (`includeInactive=true` pasifleri de getirir) | Var; cevapta `isActive` |
| Ekleme | `/Admin/AddStaff` (form: `FullName`, `Email`, `Role`) | Var; 6 haneli geçici şifre üretir, e-postayla gönderir, `MustChangePassword` koyar |
| Pasif yapma / silme | `/Admin/DeleteStaff` (form: `id`) | Var; siparişi olan personel pasif yapılır, olmayan silinir |
| Düzenleme | `/Admin/UpdateStaff` (form: `id`, `FullName`, `Email`, `Role`) | Var (2026-12-14); web Personel Yönetimi de kullanır |
| Yeniden etkinleştirme | `/Admin/ActivateStaff` (form: `id`) | Var (2026-12-14) |

**Sunucudaki kurallar (2026-12-14'te eklendi, web ve mobil ortak):**
1. `UpdateStaff`: `[JwtAuthorize(Roles = "Admin")]`; personel `UserId == id && CompanyId == CurrentCompanyId`
   ve personel rollerinden biri olmalı (Admin hesabı bu action'la değiştirilemez, STF-05); e-posta başka bir
   hesapta kullanılıyorsa reddedilir; rol değişirse `UserStatus.Forget(id)` (eski token 30 sn içinde düşer).
2. `AddStaff` ve `UpdateStaff` aynı form denetimini kullanır (`CheckStaffForm`, 2026-12-17): boş alan, ad en fazla
   100, e-posta en fazla 150 karakter ve geçerli biçim, personel rollerinden biri.
3. `GetStaffList(bool includeInactive = false)`: pasifler isteğe bağlı, cevaba `isActive` eklenir. Web
   sayfasının bugünkü davranışı değişmez (varsayılan yalnız aktif).

## 4. İş kuralları
- **Sunucuda:** Admin hesapları personel action'larıyla görülmez ve değiştirilemez (Admin kendini pasif
  yapamaz, STF-05); siparişte kaydı olan personel silinmez, pasif yapılır (STF-04); pasif personel giriş
  yapamaz, açık token'ı 30 sn içinde geçersiz olur; e-posta tekil.
- **Mobilde:** işten çıkarmadan önce onay sorulur ve iki sonuç da yazılır (kaydı varsa hesap kapanır, yoksa
  tamamen silinir); sunucunun mesajı aynen gösterilir. Ekleme mesajı "Tamam"a basılana kadar kalır; e-posta
  gönderilemediyse geçici şifre bu mesajdadır, telefonda saklanmaz. Rol değişince kişinin çıkış yapacağı
  kaydetmeden önce yazılır. Formdan vazgeçilse de liste yenilenir.

## 5. Dosyalar
`services/staff_service.dart`, `models/staff_models.dart`, `screens/admin/staff/staff_list_screen.dart`,
`staff_form_screen.dart`.

## 6. Test senaryoları

| No | Senaryo | Beklenen |
|---|---|---|
| PE-01 | Yeni garson ekleme | Listede görünür; e-postaya geçici şifre; ilk girişte şifre belirleme ekranı |
| PE-02 | Var olan e-postayla ekleme | Sunucu mesajı, kayıt oluşmaz |
| PE-03 | Siparişi olan garsonu pasif yapma | "Pasife alındı"; garsonun telefonu 30 sn içinde giriş ekranına düşer |
| PE-04 | Garsonun rolünü kuryeye çevirme | Yeni girişte kurye ekranı açılır |
| PE-05 | `UpdateStaff` ile Admin hesabının numarasını gönderme | "bulunamadı" |
| PE-06 | Başka restoranın personel numarasıyla `DeleteStaff` | "bulunamadı" |
| PE-07 | Garson token'ıyla `/Admin/AddStaff` | 403 |

Gerçek telefonda 23 Aralık tam testinde denenenler: PE-01 (geçici şifre deneme sunucusunda dosyaya yazıldı, ilk
girişte şifre belirleme ekranı), düzenleme, PE-03 (açık oturum hemen giriş ekranına düştü), "İşten ayrılanlar"dan
hesabı yeniden açma ve eski şifreyle giriş.
