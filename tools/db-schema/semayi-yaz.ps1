# Geliştirme veritabanının bugünkü şemasından Database/000_Baseline_Schema.sql dosyasını yeniden üretir.
# Yeni bir numaralı betik (ör. 026_...) çalıştırıldıktan sonra çalıştırılır; böylece sıfırdan kurulum
# betiği hep güncel kalır. Gereken: SQL Server Management Objects (SMO; SSMS ya da SQLPS ile gelir).
# Kullanım (depo kökünden): powershell -ExecutionPolicy Bypass -File tools/db-schema/semayi-yaz.ps1
param(
    [string]$Server = '.\SQLEXPRESS',
    [string]$DbName = 'RestaurantAppDB',
    [string]$Out = (Join-Path $PSScriptRoot '..\..\Database\000_Baseline_Schema.sql')
)
$ErrorActionPreference = 'Stop'
[void][Reflection.Assembly]::LoadWithPartialName('Microsoft.SqlServer.Smo')
$srv = New-Object Microsoft.SqlServer.Management.Smo.Server $Server
$db = $srv.Databases[$DbName]
if (-not $db) { throw "Veritabanı bulunamadı: $DbName" }

# DemoOrderMarks yalnız geliştirme bilgisayarındaki demo sipariş aracının tablosudur
$tables = New-Object System.Collections.Generic.List[object]
foreach ($t in $db.Tables) { if (-not $t.IsSystemObject -and $t.Name -ne 'DemoOrderMarks') { $tables.Add($t) } }

$o = New-Object Microsoft.SqlServer.Management.Smo.ScriptingOptions
$o.SchemaQualify = $true; $o.NoCollation = $true; $o.IncludeIfNotExists = $true
$o.DriPrimaryKey = $true; $o.DriDefaults = $true; $o.DriChecks = $true; $o.DriUniqueKeys = $true
$o.AnsiPadding = $false; $o.IncludeHeaders = $false

$parts = New-Object System.Collections.Generic.List[string]
foreach ($t in $tables) {
    foreach ($l in $t.Script($o)) { $parts.Add($l) }
    foreach ($ix in $t.Indexes) { if ("$($ix.IndexKeyType)" -eq 'None') { foreach ($l in $ix.Script($o)) { $parts.Add($l) } } }
}
# Yabancı anahtarlar en sonda: tablo sırası önemli olmasın
foreach ($t in $tables) { foreach ($fk in $t.ForeignKeys) { foreach ($l in $fk.Script($o)) { $parts.Add($l) } } }
$body = ($parts -join "`r`nGO`r`n") + "`r`nGO"

# Sürüme ve dosya grubuna bağlı ayarlar atılır (her SQL Server sürümünde çalışsın)
$body = [regex]::Replace($body, '\r?\nWITH \(PAD_INDEX[^)]*\)', '')
$body = [regex]::Replace($body, '\)WITH \(PAD_INDEX[^)]*\)', ')')
$body = $body.Replace(') TEXTIMAGE_ON [PRIMARY]', ')').Replace(' ON [PRIMARY]', '')
# Adı sunucunun verdiği varsayılan değerler (DF__...) adla değil sütunla denetlenir; yoksa tekrar çalıştırmada
# yeni veritabanındaki farklı adlı varsayılan bulunamaz ve ikinci kez eklenmeye çalışılır
$body = [regex]::Replace($body,
    "IF NOT EXISTS \(SELECT \* FROM sys\.objects WHERE object_id = OBJECT_ID\(N'\[dbo\]\.\[DF__[^\]]+\]'\) AND type = 'D'\)\r?\nBEGIN\r?\nALTER TABLE \[dbo\]\.\[(\w+)\] ADD  DEFAULT (.+?) FOR \[(\w+)\]",
    { param($m) $t = $m.Groups[1].Value; $c = $m.Groups[3].Value
      "IF NOT EXISTS (SELECT 1 FROM sys.default_constraints WHERE parent_object_id = OBJECT_ID(N'[dbo].[$t]') AND parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'[dbo].[$t]'), N'$c', 'ColumnId'))`r`nBEGIN`r`nALTER TABLE [dbo].[$t] ADD DEFAULT $($m.Groups[2].Value) FOR [$c]" })

$head = @"
-- 000: Boş bir SQL Server'a LezzetPOS veritabanını sıfırdan kurar (yeni sunucu, canlıya alma).
-- Tabloların bugünkü hâlidir; bu betikten sonra diğer numaralı betikleri çalıştırmaya gerek yoktur,
-- çalıştırılırsa da hepsi "zaten var" diyerek hiçbir şey değiştirmez.
-- DemoOrderMarks bilerek yoktur: yalnız geliştirme bilgisayarındaki demo sipariş aracının tablosudur (015, 022).
-- Bu dosya elle düzenlenmez: tools/db-schema/semayi-yaz.ps1 geliştirme veritabanından üretir.
-- Tekrar çalıştırılabilir. Çalıştırma: sqlcmd -S .\SQLEXPRESS -E -I -i Database/000_Baseline_Schema.sql

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF DB_ID(N'RestaurantAppDB') IS NULL
    CREATE DATABASE RestaurantAppDB COLLATE Turkish_CI_AS;   -- Türkçe sıralama ve karşılaştırma (İptal, Şef…)
GO

USE RestaurantAppDB;
GO

"@
[IO.File]::WriteAllText((Resolve-Path -LiteralPath (Split-Path $Out)).Path + '\' + (Split-Path $Out -Leaf), $head + $body + "`r`n", (New-Object Text.UTF8Encoding $false))
"Yazıldı: $Out ($($tables.Count) tablo)"
