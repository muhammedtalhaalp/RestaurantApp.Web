# LezzetPOS veritabanının tam yedeğini alır, yedeği doğrular ve eski yedekleri siler.
# Görev Zamanlayıcı ile her gece çalıştırılmak içindir (bkz. README.md).
#
#   powershell -ExecutionPolicy Bypass -File yedekle.ps1                 varsayılan ayarlarla
#   powershell -ExecutionPolicy Bypass -File yedekle.ps1 -Keep 30 -CopyTo "D:\Yedek"
#
# -Folder : yedeğin yazılacağı klasör. SQL Server hizmetinin yazabildiği bir klasör olmalı; boş bırakılırsa
#           SQL Server'ın kendi yedek klasörü kullanılır.
# -CopyTo : yedeğin bir kopyası (başka disk, ağ klasörü, bulutla eşitlenen klasör). Bilgisayar bozulursa
#           aynı diskteki yedek de gider; en az bir kopya başka yerde durmalı.
# -Keep   : kaç günlük yedek saklanacağı (her iki klasörde).
param(
    [string]$Server = '.\SQLEXPRESS',
    [string]$DbName = 'RestaurantAppDB',
    [string]$Folder = '',
    [string]$CopyTo = '',
    [int]$Keep = 14
)
$ErrorActionPreference = 'Stop'
$logDir = Join-Path $PSScriptRoot 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir ("yedek-" + (Get-Date -Format 'yyyy-MM') + ".log")
function Write-Log($text) { $line = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + "  " + $text; $line | Out-File -Append -Encoding utf8 $log; $line }

function Invoke-Sql($query) {
    $out = & sqlcmd -S $Server -E -b -h -1 -W -Q "SET NOCOUNT ON; $query" 2>&1
    if ($LASTEXITCODE -ne 0) { throw ($out -join ' ') }
    return ($out | Where-Object { $_ -and $_.Trim() }) -join "`n"
}

try {
    if (-not $Folder) { $Folder = Invoke-Sql "SELECT CAST(SERVERPROPERTY('InstanceDefaultBackupPath') AS nvarchar(400))" }
    $Folder = $Folder.Trim()
    $file = Join-Path $Folder ("{0}_{1}.bak" -f $DbName, (Get-Date -Format 'yyyy-MM-dd_HHmm'))
    $sqlFile = $file.Replace("'", "''")

    # CHECKSUM: bozuk sayfa varsa yedek alınırken fark edilir. COPY_ONLY gerekmez (başka yedek zinciri yok).
    Invoke-Sql "BACKUP DATABASE [$DbName] TO DISK = N'$sqlFile' WITH INIT, CHECKSUM, NAME = N'LezzetPOS gunluk yedek'" | Out-Null
    # Yedeğin okunabilir ve geri yüklenebilir olduğunu denetle (veritabanına dokunmaz)
    Invoke-Sql "RESTORE VERIFYONLY FROM DISK = N'$sqlFile' WITH CHECKSUM" | Out-Null
    # Boyut SQL Server'dan okunur: varsayılan yedek klasörünü (Program Files altında) normal kullanıcı okuyamaz
    $bytes = Invoke-Sql "SELECT TOP 1 CAST(s.backup_size AS bigint) FROM msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id WHERE f.physical_device_name = N'$sqlFile' ORDER BY s.backup_finish_date DESC"
    $size = [math]::Round([double]$bytes / 1MB, 1)
    Write-Log "Yedek alindi ve dogrulandi: $file ($size MB)"

    if ($CopyTo) {
        New-Item -ItemType Directory -Force $CopyTo | Out-Null
        try { Copy-Item $file $CopyTo -Force }
        catch [System.UnauthorizedAccessException] {
            throw "Yedek klasoru okunamadi. Betigi yonetici olarak ya da Gorev Zamanlayicida SYSTEM ile calistirin, veya -Folder ile SQL Server'in yazabildigi baska bir klasor verin."
        }
        Write-Log "Kopyalandi: $CopyTo"
    }

    $limit = (Get-Date).AddDays(-$Keep)
    foreach ($dir in @($Folder, $CopyTo) | Where-Object { $_ }) {
        Get-ChildItem $dir -Filter "$($DbName)_*.bak" | Where-Object { $_.LastWriteTime -lt $limit } | ForEach-Object {
            Remove-Item $_.FullName -Force
            Write-Log "Eski yedek silindi: $($_.FullName)"
        }
    }
    exit 0
}
catch {
    Write-Log ("HATA: " + $_.Exception.Message)
    exit 1
}
