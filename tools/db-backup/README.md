# Veritabanı yedeği

`yedekle.ps1`, LezzetPOS veritabanının tam yedeğini alır. Ardından:
- yedeği `RESTORE VERIFYONLY` ile doğrular,
- istenirse ikinci bir klasöre kopyalar,
- eski yedekleri siler.

Her çalışma `logs/yedek-YYYY-AA.log` dosyasına yazılır; bu klasör git'e girmez.

SQL Server Express'te zamanlanmış iş (SQL Agent) yoktur. Bu yüzden betik Windows Görev Zamanlayıcı ile çalıştırılır.

## 1. Bir kez elle deneyin
**Yönetici** PowerShell'de, depo kökünden çalıştırın. SQL Server'ın varsayılan yedek klasörünü (Program Files altında)
normal kullanıcı okuyamaz; bu yüzden kopyalama adımı yönetici ister. Görev Zamanlayıcı'da SYSTEM ile çalışınca
bu sorun olmaz:

```powershell
powershell -ExecutionPolicy Bypass -File tools\db-backup\yedekle.ps1 -CopyTo "D:\LezzetPOS-Yedek"
```

Çıktıda "Yedek alindi ve dogrulandi" görülmeli.
- **Ana yedek:** `-Folder` verilmezse SQL Server'ın kendi yedek klasörüne yazılır. Örnek: `C:\Program Files\Microsoft SQL Server\MSSQL16.SQLEXPRESS\MSSQL\Backup`.
- **Kopya:** `-CopyTo` klasörü **başka bir diskte** ya da bulutla eşitlenen bir klasörde (OneDrive, Google Drive) olmalı. Bilgisayar bozulursa aynı diskteki yedek de gider.

## 2. Her gece çalıştırın (Görev Zamanlayıcı)
Yönetici PowerShell'de bir kez çalıştırın:

```powershell
$betik = "C:\...\RestaurantApp.Web\tools\db-backup\yedekle.ps1"   # kendi yolunuz
$eylem = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$betik`" -CopyTo `"D:\LezzetPOS-Yedek`" -Keep 14"
$zaman = New-ScheduledTaskTrigger -Daily -At 04:00
Register-ScheduledTask -TaskName "LezzetPOS gunluk yedek" -Action $eylem -Trigger $zaman -RunLevel Highest -User "SYSTEM"
```

Saat olarak restoranın kapalı olduğu bir zaman seçin.

## 3. Geri yükleme (bir şey bozulursa)
1. Siteyi durdurun (IIS'te uygulama havuzunu durdurun).
2. Yedeği geri yükleyin:

   ```powershell
   sqlcmd -S .\SQLEXPRESS -E -Q "ALTER DATABASE RestaurantAppDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE; RESTORE DATABASE RestaurantAppDB FROM DISK = N'D:\LezzetPOS-Yedek\RestaurantAppDB_2026-12-14_0400.bak' WITH REPLACE; ALTER DATABASE RestaurantAppDB SET MULTI_USER;"
   ```

3. Siteyi başlatın.

**Ayda bir geri yüklemeyi deneyin.** Yedeği farklı bir adla (ör. `RestaurantAppDB_Deneme`) geri yükleyip açıldığını görün, sonra silin. Hiç denenmemiş bir yedeğe güvenilmez.

## Notlar
- Yedekte bütün restoranların siparişleri ve personel bilgileri vardır (şifreler özetlenmiş hâlde). Yedek klasörü yalnız yöneticinin erişebileceği bir yerde olmalı; yedek dosyası e-postayla ya da herkese açık bir yerde paylaşılmaz.
- Ürün fotoğrafları (`Content/images/products/`), hijyen fotoğrafları (`App_Data/hygiene/`) ve gizli ayarlar (`Secrets.config`, `App_Data/firebase/`) veritabanında değildir. Bunlar ayrıca kopyalanmalı.
