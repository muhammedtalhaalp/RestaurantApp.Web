# Demo sipariş üreticisini Windows Görev Zamanlayıcı'ya ekler: oturum açıkken 30 dakikada bir, pencere açmadan çalışır.
# Her çalışmada yalnız saati gelmiş ve henüz yazılmamış siparişler eklenir; bilgisayarın kapalı kaldığı günler de doldurulur.
# Kaldırmak için: Unregister-ScheduledTask -TaskName 'LezzetPOS Demo Siparisleri' -Confirm:$false

$py = (Get-Command python).Source
$dir = $PSScriptRoot
New-Item -ItemType Directory -Force (Join-Path $dir 'logs') | Out-Null

# wscript + gizli-calistir.vbs: her çalışmada komut penceresi açılmaz (çıktı yine logs\gunluk.log'a yazılır)
$action = New-ScheduledTaskAction -Execute 'wscript.exe' `
    -Argument "`"$(Join-Path $dir 'gizli-calistir.vbs')`" `"$py`"" `
    -WorkingDirectory $dir
$triggers = @(
    (New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 30)),
    (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME)
)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20)

Register-ScheduledTask -TaskName 'LezzetPOS Demo Siparisleri' -Action $action -Trigger $triggers -Settings $settings -Force `
    -Description 'LezzetPOS: rastgele demo masa ve paket siparisleri uretir (tools/demo-orders), 30 dakikada bir.' | Out-Null

$info = Get-ScheduledTask -TaskName 'LezzetPOS Demo Siparisleri' | Get-ScheduledTaskInfo
"Görev kuruldu. Sonraki çalışma: $($info.NextRunTime)"
