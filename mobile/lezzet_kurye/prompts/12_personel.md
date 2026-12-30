# 12 – Personel

**Amaç:** Admin'in telefondan personel eklemesini, düzenlemesini, işten çıkarmasını ve hesabı yeniden açmasını
sağlamak.

**Bağlam:** P‑2.4 StaffMember, P‑3 ortak parçalar. Web'deki Personel Yönetimi'nin uç noktaları kullanılır; kurallar
sunucudadır: e-posta tekil, Admin hesabı ve Admin rolü düzenlenemez, siparişte kaydı olan kişi silinmez pasife
alınır, rol değişince kullanıcının oturumu düşer (`UserStatus.Forget`), yeni hesaba geçici şifre e-postayla gider.

## Promptlar

### P‑12.1 – Personel servisi
```text
lib/services/staff_service.dart: StaffService(ApiClient).
- fetchStaff(): GET /Admin/GetStaffList?includeInactive=true → List<StaffMember>.
- add(fullName, email, role): POST /Admin/AddStaff → sunucunun mesajı (geçici şifre bilgisi
  içerebilir).
- update(id, fullName, email, role): POST /Admin/UpdateStaff.
- remove(id): POST /Admin/DeleteStaff. activate(id): POST /Admin/ActivateStaff.
StaffRole enum (web'deki sıra, anahtar sunucudakiyle aynı): Mutfak Şefi, Mutfak, Kasiyer, Garson,
Kurye; her birinin bir cümlelik açıklaması ("Telefondaki uygulamaya giremez." gibi).
```

### P‑12.2 – Personel listesi
```text
lib/screens/admin/staff/staff_list_screen.dart: "Personel" (Admin ana ekranı → Yönetim).
"Ada göre ara" (searchKey; Türkçe harfleri yok sayar, "Aramayı temizle"). Rol çipleri sayılarla
("Tümü", Garson, Kurye…) ve "İşten ayrılanlar". Satır: UserAvatar, ad, "rol · e-posta"; ayrılanlarda
"<rol> · İşten ayrıldı". Altta "Personel Ekle". Boşsa "Çalışan personel yok." ve ekleme ipucu;
aramada sonuç yoksa "\"…\" adında kimse bulunamadı.". Form kapanınca liste yenilenir.
```

### P‑12.3 – Ekleme ve düzenleme formu
```text
lib/screens/admin/staff/staff_form_screen.dart: tek form; "Personel Ekle" / "Personeli Düzenle".
Alanlar: Ad soyad (zorunlu, en fazla 100 karakter), E-posta ("Giriş şifresi bu adrese gider." /
düzenlemede "Değişirse yeni e-postasıyla giriş yapar."), rol seçimi (açıklamalarıyla; düzenlemede
"Rolü değişince uygulamadan çıkış yapılır…").
Eklemede sonuç kapatılamayan bir pencerede gösterilir ("Personel eklendi", "Tamam"), çünkü
geçici şifre içerebilir; SnackBar kullanılmaz.
Düzenlemede "İşten Çıkar" (onay: "<ad> işten çıkarılsın mı?", siparişte kaydı varsa adı
raporlarda kalır, yoksa silinir). Ayrılmış kişide "Bu kişi işten ayrıldı, giriş yapamaz." ve
"Hesabını Yeniden Aç" (onay: "Hesap yeniden açılsın mı?"). Sunucu hatası formun üstünde yazar.
```

## Kabul Kriterleri
- **AC‑12.1** Yeni garson listede görünür, e-postaya geçici şifre gider, ilk girişte şifre belirlenir (PE‑01).
- **AC‑12.2** Var olan e-postayla eklemede sunucunun mesajı, kayıt oluşmaz (PE‑02).
- **AC‑12.3** Siparişi olan garson pasife alınır; telefonu 30 sn içinde giriş ekranına düşer (PE‑03).
- **AC‑12.4** Garsonun rolü kuryeye çevrilince yeni girişte kurye ekranı açılır (PE‑04).
- **AC‑12.5** Admin hesabının ya da başka restoranın numarası "bulunamadı" (PE‑05, PE‑06).
- **AC‑12.6** Garson token'ı `/Admin/AddStaff`'ta 403 alır (PE‑07).

## Kapsam Dışı
- Personelin şifresini Admin'in görmesi ya da belirlemesi.
- Vardiya, maaş, izin.

## Çıktılar
`lib/services/staff_service.dart`, `lib/models/staff_models.dart`, `lib/screens/admin/staff/staff_list_screen.dart`,
`lib/screens/admin/staff/staff_form_screen.dart`
