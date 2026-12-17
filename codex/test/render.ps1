# Exercise the real WPF visual tree without opening windows or contacting CLIP.
param([string] $OutputFolder = $env:TEMP)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore,PresentationFramework,System.Xaml,System.Windows.Forms,WindowsBase
$assembly = [Reflection.Assembly]::LoadFrom((Join-Path $PSScriptRoot '..\plugins\clip-monitor\CLIPMonitor.exe'))
function New-Model([string]$typeName) { [Activator]::CreateInstance($assembly.GetType("ClipDesktop.$typeName"),$true) }
$flags = [Reflection.BindingFlags]'NonPublic,Instance,DeclaredOnly'
$w = New-Model PanelWindow
$typ = $w.GetType()
function Set-Field($n,$v) { $typ.GetField($n,$flags).SetValue($w,$v) }
$p = New-Model Preferences
$p.X = 320
$p.Y = 18
$s = New-Model Snapshot
Set-Field prefs $p
Set-Field data $s
Set-Field active $true
function Save-Panel([string]$name) {
    $typ.GetMethod('Render',$flags).Invoke($w,$null)
    $width=[int]$w.Width
    $height=[int]$w.Height
    $g = $w.Content
    $g.Measure([Windows.Size]::new($width,$height))
    $g.Arrange([Windows.Rect]::new(0,0,$width,$height))
    $g.UpdateLayout()
    if ($width -lt 100 -or $height -lt 55 -or $height -gt 900) { throw "Bad size $width x $height" }
    $image = [Windows.Media.Imaging.RenderTargetBitmap]::new($width,$height,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $image.Render($g)
    $encoder = [Windows.Media.Imaging.PngBitmapEncoder]::new()
    $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($image))
    $path = Join-Path $OutputFolder "CLIP-render-$name.png"
    $stream = [IO.File]::Create($path)
    try { $encoder.Save($stream) } finally { $stream.Dispose() }
    Write-Output "$path $width x $height"
}
$s.status='ok'
$s.total=10
$s.five=99.1
$s.week=70.1
$s.reason='学习中'
$s.at=[DateTimeOffset]::Now.ToUnixTimeMilliseconds()
$r=New-Model Recovery
$r.at=$s.at+16860000L
$r.gain=0.9
$s.events = @($r)
Save-Panel normal
$s.minutes=731
$s.trend=@(0,.5,.5,1.5,2.5,2.62,2.75,3.87,3.9,4.42)
$s.rate=1.875
$p.Layout=1
Save-Panel rings
$p.Layout=2
$s.week=7.6667
$s.five=0
$p.Colors=@('#1857AE','#7046B9','#087151','#222C3C','#F5F8FB')
Save-Panel wide
$p.Mini=$true
Save-Panel compact
$p.Mini=$false
$p.Layout=0
$s=New-Model Snapshot
$s.status='offline'
$s.message='无法连接本机 CLIP，请检查服务和端口。'
Set-Field data $s
Save-Panel offline
$typ.GetField('feed',$flags).GetValue($w).Dispose()
