$ErrorActionPreference = 'Stop'
$runtime = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$references = @('PresentationFramework','PresentationCore','WindowsBase') | ForEach-Object { "/reference:$runtime\WPF\$_.dll" }
$references += @('System.Xaml','System.Windows.Forms','System.Drawing','System.Web.Extensions') | ForEach-Object { "/reference:$_.dll" }
$sources = Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src') -Filter '*.cs' | ForEach-Object FullName
& "$runtime\csc.exe" /nologo /codepage:65001 /target:winexe /optimize+ /platform:x64 "/win32icon:$PSScriptRoot\assets\icon.ico" "/out:$PSScriptRoot\plugins\clip-monitor\CLIPMonitor.exe" @references @sources
if ($LASTEXITCODE -ne 0) { throw "Compiler exit code $LASTEXITCODE" }
