# PowerShell 7 (STA). The window is never shown, so Loaded and the CLIP feed never start.
param([string] $OutputFolder = $env:TEMP, [switch] $Preview)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore,PresentationFramework,System.Xaml,System.Windows.Forms,WindowsBase
$assembly = [Reflection.Assembly]::LoadFrom((Join-Path $PSScriptRoot '..\plugins\clip-monitor\CLIPMonitor.exe'))
function New-Model([string] $name) {
    [Activator]::CreateInstance($assembly.GetType("ClipDesktop.$name", $true), $true)
}
$flags = [Reflection.BindingFlags]'NonPublic,Instance,DeclaredOnly'
$window = New-Model PanelWindow
$type = $window.GetType()
$frames = [Collections.Generic.List[object]]::new()
$area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$step = 1.0 / 60

function Get-Outline {
    $size = [Windows.Size]::new($window.Width, $window.Height)
    $root = $window.Content
    $root.Measure($size)
    $root.Arrange([Windows.Rect]::new($size))
    $root.UpdateLayout()
    $r = $outline.Invoke($window,$null)
    if ($r.IsEmpty -or ![double]::IsFinite($r.X + $r.Y + $r.Width + $r.Height) -or
        $r.Width -lt 100 -or $r.Height -lt 30) { throw "Invalid outline $r" }
    # The shadow can spill into the margin. The visible body must fit both bounds.
    if ($r.Left -lt [Math]::Max($area.Left,$window.Left) - 1 -or
        $r.Top -lt [Math]::Max($area.Top,$window.Top) - 1 -or
        $r.Right -gt [Math]::Min([double]$area.Right,($window.Left+$window.Width)) + 1 -or
        $r.Bottom -gt [Math]::Min([double]$area.Bottom,($window.Top+$window.Height)) + 1) {
        throw "Clipped outline $r in $($window.Left),$($window.Top) $($window.Width)x$($window.Height)"
    }
    return $r
}

function Assert-Continuity($before, $after, [double]$limit, [string]$phase) {
    foreach ($side in 'Left','Top','Right','Bottom') {
        if ([Math]::Abs($before.$side - $after.$side) -gt $limit) {
            throw "$phase jumped at $side ($before -> $after)"
        }
    }
}

function Set-Mode([bool]$mini) {
    $before = Get-Outline
    $prefs.Mini = $mini
    [void]$begin.Invoke($window,$null)
    Assert-Continuity $before (Get-Outline) 1.0 'Begin/reverse'
}

function Save-Keyframe($r, [string]$label, [int]$index) {
    $width = [int][Math]::Ceiling($window.Width)
    $height = [int][Math]::Ceiling($window.Height)
    $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new(
        $width,$height,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($window.Content)
    # Also check the actual opaque pixels, not just the animator's logical rectangle.
    $x = [int]($r.X - $window.Left + $r.Width/2)
    $y = [int]($r.Y - $window.Top + $r.Height/2)
    foreach ($line in @([Windows.Int32Rect]::new(0,$y,$width,1),[Windows.Int32Rect]::new($x,0,1,$height))) {
        $pixels = [byte[]]::new(4*$line.Width*$line.Height)
        $bitmap.CopyPixels($line,$pixels,(4*$line.Width),0)
        $expected = if ($line.Width -eq 1) { $r.Height } else { $r.Width }
        $count = 0
        for ($i=3; $i -lt $pixels.Length; $i+=4) { if ($pixels[$i] -ge 128) { $count++ } }
        if ([Math]::Abs($expected - $count) -gt 4) {
            throw "$label frame $index has $count opaque pixels, expected $expected"
        }
    }
    $bitmap.Freeze()
    $frames.Add([pscustomobject]@{
        Bitmap=$bitmap; Left=$window.Left; Top=$window.Top
        Caption=('{0}   {1,3} ms' -f $label,[Math]::Round(1000*$step*$index))
    })
}

function Test-Sweep([bool]$mini, [int[]]$samples) {
    $label = if ($mini) { '收起' } else { '展开' }
    $start = Get-Outline
    Set-Mode $mini
    $previous = $start
    $heights = [Collections.Generic.List[double]]::new()
    for ($i = 0; $i -le 42; $i++) {
        if ($i -gt 0) { [void]$advance.Invoke($window,@($step)) }
        $r = Get-Outline
        Assert-Continuity $previous $r 100 "$label frame $i"
        if ($samples -contains $i) { Save-Keyframe $r $label $i }
        $heights.Add($r.Height)
        if ($i -eq 39) { $settled = $r }
        $previous = $r
    }
    Assert-Continuity $settled $r 0.25 "$label did not settle by 650 ms"
    $travel = $r.Height - $start.Height
    if (($mini -and $travel -gt -120) -or (!$mini -and $travel -lt 120)) {
        throw "$label changed height by only $travel"
    }
    $middle = @($heights | Where-Object {
        $fraction = ($_ - $start.Height) / $travel
        $fraction -gt .03 -and $fraction -lt .97
    } | Sort-Object -Unique)
    if ($middle.Count -lt 5) { throw "$label missing intermediate frames" }
    if (($heights | Measure-Object -Maximum).Maximum -gt [Math]::Max($start.Height,$r.Height) + 15) {
        throw "$label exceeded the spring's travel allowance"
    }
    return $r
}

function Write-Preview {
    $folder = Join-Path $OutputFolder 'CLIP-frames'
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $back = [Windows.Media.BrushConverter]::new().ConvertFromString('#E6EBF2')
    $clock = [int]0
    foreach ($fold in @($false,$true)) {
        Set-Mode $fold
        for ($i=0;$i -le 30;$i++) {
            if ($i) { [void]$advance.Invoke($window,@($step)) }
            $r = Get-Outline
            $surface = [Windows.Media.DrawingVisual]::new()
            $context = $surface.RenderOpen()
            $context.DrawRectangle($back,$null,[Windows.Rect]::new(0,0,492,480))
            $brush = [Windows.Media.VisualBrush]::new($window.Content)
            $brush.ViewboxUnits = [Windows.Media.BrushMappingMode]::Absolute
            $brush.Viewbox = [Windows.Rect]::new(0,0,$window.Width,$window.Height)
            $context.DrawRectangle($brush,$null,[Windows.Rect]::new((246 + $window.Left - $prefs.X),24,$window.Width,$window.Height))
            $context.Close()
            $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new(492,480,96,96,[Windows.Media.PixelFormats]::Pbgra32)
            $bitmap.Render($surface)
            $png = [Windows.Media.Imaging.PngBitmapEncoder]::new()
            $png.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
            $stream = [IO.File]::Create((Join-Path $folder ('frame-{0:00}.png' -f $clock)))
            try { $png.Save($stream) } finally { $stream.Dispose() }
            $clock++
        }
    }
}

function Write-ContactSheet {
    # Retain global coordinates across the HWND resize so the shared anchor stays visible.
    $bounds = [Windows.Rect]::Empty
    foreach ($f in $frames) {
        $bounds.Union([Windows.Rect]::new($f.Left,$f.Top,$f.Bitmap.PixelWidth,$f.Bitmap.PixelHeight))
    }
    $cols = [int]($frames.Count / 2)
    $cw = [int][Math]::Ceiling($bounds.Width) + 12
    $ch = [int][Math]::Ceiling($bounds.Height) + 42
    $width = $cols*$cw
    $height = 2*$ch
    $surface = [Windows.Media.DrawingVisual]::new()
    $dc = $surface.RenderOpen()
    try {
        $back = [Windows.Media.BrushConverter]::new().ConvertFromString('#EEF2F6')
        $font = [Windows.Media.Typeface]::new('Microsoft YaHei UI')
        $dc.DrawRectangle($back,$null,[Windows.Rect]::new(0,0,$width,$height))
        for ($i=0; $i -lt $frames.Count; $i++) {
            $f = $frames[$i]
            $x = ($i % $cols)*$cw + 6
            $y = [Math]::Floor($i/$cols)*$ch + 8
            $text = [Windows.Media.FormattedText]::new($f.Caption,[Globalization.CultureInfo]::InvariantCulture,
                [Windows.FlowDirection]::LeftToRight,$font,15,[Windows.Media.Brushes]::DarkSlateGray,1.0)
            $dc.DrawText($text,[Windows.Point]::new(($x+14),$y))
            $dest = [Windows.Rect]::new(($x+$f.Left-$bounds.Left),($y+24+$f.Top-$bounds.Top),
                $f.Bitmap.PixelWidth,$f.Bitmap.PixelHeight)
            $dc.DrawImage($f.Bitmap,$dest)
        }
    } finally { $dc.Close() }
    $sheet = [Windows.Media.Imaging.RenderTargetBitmap]::new($width,$height,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $sheet.Render($surface)
    $png = [Windows.Media.Imaging.PngBitmapEncoder]::new()
    $png.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($sheet))
    $path = Join-Path $OutputFolder 'CLIP-motion.png'
    $stream = [IO.File]::Create($path)
    try { $png.Save($stream) } finally { $stream.Dispose() }
    Write-Output "$path ($width x $height)"
}

try {
    $begin = $type.GetMethod('BeginMorph',$flags)
    $advance = $type.GetMethod('AdvanceMorph',$flags)
    $outline = $type.GetMethod('OutlineBounds',$flags)
    if (!$begin -or !$advance -or !$outline) { throw 'Rebuild the executable with motion support first.' }
    $prefs = New-Model Preferences
    $snapshot = New-Model Snapshot
    $snapshot.status = 'ok'
    $snapshot.at = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
    $snapshot.total = 10
    $snapshot.five = 94.5
    $snapshot.week = 69.3
    $snapshot.minutes = 616
    $snapshot.rate = 8.2
    $snapshot.trend = @(0,.8,1.2,1.3,1.4,1.9,2.2,3.5,3.6,3.8)
    $recovery = New-Model Recovery
    $recovery.at = $snapshot.at+15600000L
    $recovery.gain = 5
    $snapshot.events = @($recovery)
    $type.GetField('prefs',$flags).SetValue($window,$prefs)
    $type.GetField('data',$flags).SetValue($window,$snapshot)
    $type.GetField('active',$flags).SetValue($window,$true)
    foreach ($edge in $false,$true) {
        $prefs.X = if ($edge) { $area.Right-2 } else { $area.Left+$area.Width/2 }
        $prefs.Y = if ($edge) { $area.Bottom-32 } else { $area.Top+22 }
        $prefs.Mini = $true
        [void]$type.GetMethod('Render',$flags).Invoke($window,$null)
        $small = Get-Outline
        if ($small.Height -gt 85) { throw "Expected capsule, got $small" }
        $openFrames = if (!$edge) { 0,3,6,10,16,30 }
        $shutFrames = if (!$edge) { 0,3,6,9,14,24 }
        $large = Test-Sweep $false $openFrames
        if ($large.Width -le $small.Width -or $large.Height -lt 240) { throw "Expected expanded view, got $large" }
        Assert-Continuity $small (Test-Sweep $true $shutFrames) 1 'Round trip'
        if (!$edge -and $Preview) { Write-Preview }
        # Reverse before either direction settles, then complete the second expansion.
        Set-Mode $false
        for ($i=0; $i -lt 7; $i++) { [void]$advance.Invoke($window,@($step)) }
        Set-Mode $true
        for ($i=0; $i -lt 4; $i++) { [void]$advance.Invoke($window,@($step)) }
        Set-Mode $false
        for ($i=0; $i -lt 42; $i++) { [void]$advance.Invoke($window,@($step)) }
        Assert-Continuity $large (Get-Outline) 1 'Reversed expansion'
        Write-Output "PASS edge=$edge, $small -> $large"
    }
    Write-ContactSheet
} finally {
    $type.GetField('feed',$flags).GetValue($window).Dispose()
}
