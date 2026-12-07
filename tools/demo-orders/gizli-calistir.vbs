' Demo siparis ureticisini pencere acmadan calistirir (gorev-kur.ps1 Gorev Zamanlayici'ya bunu ekler).
' Kullanim: wscript.exe gizli-calistir.vbs "<python.exe yolu>"
' Cikti logs\gunluk.log dosyasina eklenir. Pencere stili 0 = gizli; alt surecler (sqlcmd, satis tahmini) de gizli konsolu kullanir.
' wscript bu dosyayi ANSI okur: yalniz ASCII karakter kullanin.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = fso.GetParentFolderName(WScript.ScriptFullName)
py = "python"
If WScript.Arguments.Count > 0 Then py = WScript.Arguments(0)
sh.Run "cmd /c set PYTHONIOENCODING=utf-8&& """ & py & """ demo_orders.py >> logs\gunluk.log 2>&1", 0, True
