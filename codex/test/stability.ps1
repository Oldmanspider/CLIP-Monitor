# PowerShell 7 STA. Exercise the real layout tree without Show(), a feed or disk settings writes.
param([string] $Exe = (Join-Path $PSScriptRoot '..\plugins\clip-monitor\CLIPMonitor.exe'), [switch] $Baseline,
      [ValidateRange(0,100)] [int] $Transparency = 0)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore,PresentationFramework,System.Xaml,System.Windows.Forms,WindowsBase
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $Exe).Path))
$flags = [Reflection.BindingFlags]'NonPublic,Instance,DeclaredOnly'

# Compare premultiplied BGRA at desktop coordinates. A resize can be invisible to a
# bitmap comparison and still flicker on the desktop, so track both independently.
if (-not ('ClipTest.Frame' -as [type])) {
    Add-Type -TypeDefinition @'
namespace ClipTest {
    public sealed class Frame {
        public int X, Y, W, H;
        public int[] Pixels;
        public Frame(int x, int y, int w, int h) {
            X=x; Y=y; W=w; H=h; Pixels=new int[w*h];
        }
        int At(int x, int y) {
            x-=X; y-=Y;
            return (uint)x<(uint)W && (uint)y<(uint)H ? Pixels[y*W+x] : 0;
        }
        public bool HasInk() {
            foreach (int argb in Pixels) if ((uint)argb >= 0x80000000u) return true;
            return false;
        }
        public int Changed(Frame b, int tolerance) {
            int count=0;
            int left=System.Math.Min(X,b.X), right=System.Math.Max(X+W,b.X+b.W);
            int top=System.Math.Min(Y,b.Y), bottom=System.Math.Max(Y+H,b.Y+b.H);
            for(int y=top;y<bottom;y++) for(int x=left;x<right;x++){
                int a=At(x,y), other=b.At(x,y);
                if(a==other) continue;
                for(int k=0;k<32;k+=8) {
                    if(System.Math.Abs(((a>>k)&255)-((other>>k)&255))>tolerance) {
                        count++; break;
                    }
                }
            }
            return count;
        }
    }
}
'@
}
function New-Model([string] $name) {
    [Activator]::CreateInstance($assembly.GetType("ClipDesktop.$name", $true), $true)
}
$window = New-Model PanelWindow
$type = $window.GetType()
$render = $type.GetMethod('Render',$flags)
$begin = $type.GetMethod('BeginMorph',$flags)
$advance = $type.GetMethod('AdvanceMorph',$flags)
$outline = $type.GetMethod('OutlineBounds',$flags)
$area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$step = 1.0/60
$errors = [Collections.Generic.List[string]]::new()

function Measure-Bounds {
    $size = [Windows.Size]::new($window.Width,$window.Height)
    $window.Content.Measure($size)
    $window.Content.Arrange([Windows.Rect]::new($size))
    $window.Content.UpdateLayout()
    $r = [Windows.Rect]::new($window.Left,$window.Top,$size.Width,$size.Height)
    $body = $outline.Invoke($window,$null)
    if ($body.IsEmpty -or $body.Width -lt 100 -or $body.Height -lt 30 -or !$r.Contains($body)) {
        throw "Invalid body $body in $r"
    }
    if ($stats.prev -and $r -ne $stats.prev) {
        $stats.changes++
        foreach ($key in 'Left','Top','Width','Height') {
            $stats[$key] = [Math]::Max($stats[$key],[Math]::Abs($r.$key-$stats.prev.$key))
        }
    }
    $stats.prev = $r
}
function Read-Pixels {
    $r = $stats.prev
    $frame = [ClipTest.Frame]::new([Math]::Round($r.Left),[Math]::Round($r.Top),
                                   [Math]::Ceiling($r.Width),[Math]::Ceiling($r.Height))
    $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new($frame.W,$frame.H,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($window.Content)
    $bitmap.CopyPixels($frame.Pixels,4*$frame.W,0)
    if (!$frame.HasInk()) { throw "Blank frame at $r" }
    return $frame
}
function Compare-Pixels($a,$b,[string]$phase) {
    $all = $a.Changed($b,0)
    $strong = $a.Changed($b,8)
    $stats.maxDiff = [Math]::Max($all,$stats.maxDiff)
    $stats.maxStrong = [Math]::Max($strong,$stats.maxStrong)
    if ($strong -gt 0) { $errors.Add("$label $phase $strong pixels changed by >8 ($all changed)") }
}
function Start-Sweep([bool] $toMini) {
    $before = Read-Pixels
    $prefs.Mini = $toMini
    [void]$begin.Invoke($window,$null)
    Measure-Bounds
    Compare-Pixels $before (Read-Pixels) "start/reverse to mini=$toMini"
}
function Step-Sweep([int] $count) {
    for ($i=0; $i -lt $count; $i++) {
        [void]$advance.Invoke($window,@($step))
        Measure-Bounds
    }
}
function Complete-Sweep([bool] $toMini) {
    # Probe a microsecond before the final frame so ordinary motion between
    # refreshes isn't counted as a jump when the animation is retired.
    $frames = if ($toMini) { 24 } else { 30 }
    Step-Sweep ($frames-1)
    [void]$advance.Invoke($window,@(($step - .000001)))
    Measure-Bounds
    $before = Read-Pixels
    [void]$advance.Invoke($window,@(.000002))
    Measure-Bounds
    $after = Read-Pixels
    $diff = $before.Changed($after,0)
    $strong = $before.Changed($after,8)
    $phase = if ($toMini) { 'close' } else { 'open' }
    $stats[$phase] = "$diff/$strong"
    if ($strong -gt 0) { $errors.Add("$label $phase finish $strong pixels changed by >8 ($diff changed)") }
    Step-Sweep (42-$frames)
    Compare-Pixels $after (Read-Pixels) "post-$phase"
}
try {
    $prefs = New-Model Preferences
    $prefs.Transparency = $Transparency
    $snapshot = New-Model Snapshot
    $snapshot.status='ok'; $snapshot.total=10; $snapshot.at=[DateTimeOffset]::Now.ToUnixTimeMilliseconds()
    $snapshot.five=77.6; $snapshot.week=32.3; $snapshot.minutes=530; $snapshot.rate=7.6
    $snapshot.trend=@(0,.2,.4,.8,1.7,2,2.2)
    $recovery = New-Model Recovery
    $recovery.at=$snapshot.at+9000000L; $recovery.gain=3.1
    $snapshot.events=@($recovery)
    $type.GetField('prefs',$flags).SetValue($window,$prefs)
    $type.GetField('data',$flags).SetValue($window,$snapshot)
    $type.GetField('active',$flags).SetValue($window,$true)
    Write-Output "Version $($assembly.GetName().Version); transparency=$Transparency%"
    foreach ($layout in 0,1,2) {
        foreach ($edge in $false,$true) {
            $stats = @{prev=$null;changes=0;Left=0.0;Top=0.0;Width=0.0;Height=0.0;maxDiff=0;maxStrong=0}
            $label = "layout=$layout edge=$edge"
            $prefs.Layout = $layout
            $prefs.X = if ($edge) { $area.Right-2 } else { $area.Left+$area.Width/2 }
            $prefs.Y = if ($edge) { $area.Bottom-32 } else { $area.Top+22 }
            $prefs.Mini = $true
            [void]$render.Invoke($window,$null)
            Measure-Bounds
            $small = Read-Pixels
            $smallBox = $outline.Invoke($window,$null)
            Start-Sweep $false
            Complete-Sweep $false
            $large = Read-Pixels
            if ($outline.Invoke($window,$null).Height -lt $smallBox.Height+100) { throw "$label did not expand" }
            Start-Sweep $true
            Complete-Sweep $true
            Compare-Pixels $small (Read-Pixels) 'folded'
            foreach ($fold in $false,$true) {
                Start-Sweep $fold
                Step-Sweep 7
                Start-Sweep (!$fold)
                Step-Sweep 4
                Start-Sweep $fold
                Step-Sweep 42
                $expected = if ($fold) { $small } else { $large }
                Compare-Pixels $expected (Read-Pixels) "settled after double reversal to mini=$fold"
            }
            if ($stats.changes) { $errors.Add("$label host reposition/resize count $($stats.changes)") }
            Write-Output ("{0} hostChanges={1} maxDelta(L,T,W,H)=({2},{3},{4},{5}) sameState(all/strong)={6}/{7} finalOpen={8} finalClose={9}" -f
                $label,$stats.changes,$stats.Left,$stats.Top,$stats.Width,$stats.Height,$stats.maxDiff,$stats.maxStrong,$stats.open,$stats.close)
        }
    }
    if ($errors.Count) {
        if (!$Baseline) { throw ($errors -join [Environment]::NewLine) }
        $errors | Where-Object { $_ -like '*pixels changed*' } | Write-Output
    } else { Write-Output 'PASS: stable host bounds and endpoints' }
} finally {
    $type.GetField('feed',$flags).GetValue($window).Dispose()
}
