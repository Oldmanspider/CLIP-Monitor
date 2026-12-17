# PowerShell 7 STA. Do not call Show, start a feed, or write the user's preferences.
param([string] $Exe = (Join-Path $PSScriptRoot '..\plugins\clip-monitor\CLIPMonitor.exe'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore,PresentationFramework,System.Xaml,System.Windows.Forms,WindowsBase
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $Exe).Path))
$flags = [Reflection.BindingFlags]'NonPublic,Instance,DeclaredOnly'
function New-Model([string]$name) {
    [Activator]::CreateInstance($assembly.GetType("ClipDesktop.$name",$true),$true)
}
$w = New-Model PanelWindow
$type = $w.GetType()
$methods = @{}
foreach ($name in 'Render','BeginGrab','MoveTo','EndMove','WorkArea','OutlineBounds','BeginMorph','AdvanceMorph','FinishMorph') {
    $methods[$name] = $type.GetMethod($name,$flags)
    if (!$methods[$name]) { throw "Rebuild with $name before running the drag suite" }
}
$edit = $type.GetField('editor',$flags)
$blockSave = [Runtime.CompilerServices.RuntimeHelpers]::GetUninitializedObject($edit.FieldType)
[GC]::SuppressFinalize($blockSave)
function Invoke-NoSave([string]$name, [object[]]$arguments = @()) {
    # Save() is suppressed while a settings dialog is present. No real dialog is created.
    $edit.SetValue($w,$blockSave)
    try { [void]$methods[$name].Invoke($w,$arguments) }
    finally { $edit.SetValue($w,$null) }
}
function Get-Frame {
    $size = [Windows.Size]::new($w.Width,$w.Height)
    $w.Content.Measure($size)
    $w.Content.Arrange([Windows.Rect]::new($size))
    $w.Content.UpdateLayout()
    $rect = $methods.OutlineBounds.Invoke($w,$null)
    $outer = [Windows.Rect]::new($w.Left,$w.Top,$w.Width,$w.Height)
    if ($rect.IsEmpty -or $rect.Width -lt 50 -or !$outer.Contains($rect)) {
        throw "$case invalid outline $rect in host $outer"
    }
    [pscustomobject]@{ Body=$rect; Outer=$outer; Layer=$type.GetField('resting',$flags).GetValue($w)
        Other=$type.GetField('alternate',$flags).GetValue($w) }
}
function Assert-Stationary($a,$b,[string]$phase,[switch]$Refresh) {
    if ($a.Body -ne $b.Body -or $a.Outer -ne $b.Outer) {
        throw "$case $phase moved body $($a.Body) to $($b.Body), host $($a.Outer) to $($b.Outer)"
    }
    if (!$Refresh -and (![object]::ReferenceEquals($a.Layer,$b.Layer) -or ![object]::ReferenceEquals($a.Other,$b.Other))) {
        throw "$case $phase rebuilt a layer"
    }
}
function Get-GrabPoint($frame) {
    [Windows.Point]::new([Math]::Round(($frame.Body.Left+87)*$dpi),[Math]::Round(($frame.Body.Top+24)*$dpi))
}
function Assert-Target($frame,$x,$y) {
    $b = $frame.Body
    if ([Math]::Abs($b.X-$x)*$dpi -gt 1.01 -or [Math]::Abs($b.Y-$y)*$dpi -gt 1.01) {
        throw "$case expected ($x,$y), got $b"
    }
}
function Test-Drop([double]$x,[double]$y,[bool]$release=$true) {
    $before = Get-Frame
    $start = Get-GrabPoint $before
    [void]$methods.BeginGrab.Invoke($w,@($start))
    [void]$methods.MoveTo.Invoke($w,@($start))
    Assert-Stationary $before (Get-Frame) 'zero displacement'
    $px = [Math]::Round($start.X+($x-$before.Body.X)*$dpi)
    $py = [Math]::Round($start.Y+($y-$before.Body.Y)*$dpi)
    $cursor = [Windows.Point]::new($px,$py)
    [void]$methods.MoveTo.Invoke($w,@($cursor))
    $moved = Get-Frame
    $wantX = [Math]::Clamp($x,($area.Left+12),($area.Right-$moved.Body.Width-12))
    $wantY = [Math]::Clamp($y,($area.Top+12),($area.Bottom-$moved.Body.Height-12))
    Assert-Target $moved $wantX $wantY
    for ($n=0;$n -lt 6;$n++) {
        [void]$methods.MoveTo.Invoke($w,@($cursor))
        Assert-Stationary $moved (Get-Frame) "held cursor $n"
    }
    Invoke-NoSave EndMove @($release)
    Assert-Stationary $moved (Get-Frame) 'release'
    if ($prefs.Mini -ne $mini) { throw "$case release toggled view" }
    [void]$methods.Render.Invoke($w,$null)
    Assert-Stationary $moved (Get-Frame) 'data refresh' -Refresh
}
function Test-Tracking {
    # Cross the point where the invisible host hits the work area and the
    # content has to keep following the cursor inside that host. Reverse the
    # movement in one-physical-pixel steps, including a refresh while grabbed.
    $before = Get-Frame
    $start = Get-GrabPoint $before
    [void]$methods.BeginGrab.Invoke($w,@($start))
    $edgeX = $area.Right - ($before.Outer.Width+$before.Body.Width)/2
    $edgeY = $area.Bottom - $before.Outer.Height + 12
    $baseX = [Math]::Round(($edgeX-$before.Body.X)*$dpi)
    $baseY = [Math]::Round(($edgeY-$before.Body.Y)*$dpi)
    foreach ($offset in (-12..12)+(11..-12)) {
        $dx = $baseX+$offset
        $dy = $baseY+$offset
        $cursor = [Windows.Point]::new(($start.X+$dx),($start.Y+$dy))
        [void]$methods.MoveTo.Invoke($w,@($cursor))
        $moved = Get-Frame
        $x = [Math]::Clamp(($before.Body.X+$dx/$dpi),($area.Left+12),($area.Right-$before.Body.Width-12))
        $y = [Math]::Clamp(($before.Body.Y+$dy/$dpi),($area.Top+12),($area.Bottom-$before.Body.Height-12))
        if ([Math]::Abs($moved.Body.X*$dpi-[Math]::Round($x*$dpi)) -gt .001 -or
            [Math]::Abs($moved.Body.Y*$dpi-[Math]::Round($y*$dpi)) -gt .001) {
            throw "$case tracking error at offset $offset, expected ($x,$y), got $($moved.Body)"
        }
        if (!$offset) {
            [void]$methods.Render.Invoke($w,$null)
            Assert-Stationary $moved (Get-Frame) 'refresh during drag'
        }
    }
    Invoke-NoSave EndMove @($true)
    Assert-Stationary $moved (Get-Frame) 'release with pending refresh'
    $w.Dispatcher.Invoke([Action]{}, [Windows.Threading.DispatcherPriority]::ApplicationIdle)
    if ($type.GetField('deferredRender',$flags).GetValue($w)) { throw "$case pending refresh stuck" }
    Assert-Stationary $moved (Get-Frame) 'deferred refresh' -Refresh
}
try {
    $prefs = New-Model Preferences
    $snap = New-Model Snapshot
    $snap.status='ok'; $snap.at=[DateTimeOffset]::Now.ToUnixTimeMilliseconds()
    $snap.total=10; $snap.five=76.3; $snap.week=39.7; $snap.minutes=516; $snap.rate=4.3
    $event1 = New-Model Recovery
    $event1.at=$snap.at+7200000L; $event1.gain=2.3
    $snap.events=@($event1)
    $type.GetField('prefs',$flags).SetValue($w,$prefs)
    $type.GetField('data',$flags).SetValue($w,$snap)
    $type.GetField('active',$flags).SetValue($w,$true)
    $screen = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    foreach ($dpi in 1.0,1.25,1.5) {
        $type.GetField('scaleX',$flags).SetValue($w,$dpi)
        $type.GetField('scaleY',$flags).SetValue($w,$dpi)
        foreach ($layout in 0,1,2) {
            foreach ($mini in $false,$true) {
                $case = "layout=$layout mini=$mini dpi=$dpi"
                $prefs.Layout=$layout; $prefs.Mini=$mini
                $prefs.X=($screen.Left+$screen.Width*.52)/$dpi
                $prefs.Y=$screen.Top/$dpi+28
                $area=$methods.WorkArea.Invoke($w,$null)
                [void]$methods.Render.Invoke($w,$null)
                $initial = Get-Frame
                $maxX = $area.Right-$initial.Body.Width-12
                $maxY = $area.Bottom-$initial.Body.Height-12
                Test-Drop ($maxX-37) ($maxY-14)
                Test-Drop ($maxX+45) ($maxY+21)
                Test-Drop ($area.Left+54) ($area.Top+2) $false
                Test-Drop ($area.Left+110) ($area.Top+76)
                Test-Tracking
                $stable = Get-Frame
                foreach ($target in (!$mini),$mini) {
                    $prefs.Mini=$target
                    [void]$methods.BeginMorph.Invoke($w,$null)
                    Invoke-NoSave FinishMorph
                }
                Assert-Stationary $stable (Get-Frame) 'round trip'
                # Grab during an opening/closing animation. A real drag must not
                # be confused with a second click that would reverse the target.
                $prefs.X=$area.Right-18
                $prefs.Y=$area.Bottom-18
                [void]$methods.Render.Invoke($w,$null)
                $prefs.Mini=!$mini
                [void]$methods.BeginMorph.Invoke($w,$null)
                [void]$methods.AdvanceMorph.Invoke($w,@(.135))
                $animating = Get-Frame
                $start = Get-GrabPoint $animating
                [void]$methods.BeginGrab.Invoke($w,@($start))
                $to = [Windows.Point]::new(($start.X-39),($start.Y-18))
                Invoke-NoSave MoveTo @($to)
                $moved = Get-Frame
                Invoke-NoSave EndMove @($true)
                Assert-Target $moved ($animating.Body.X-39/$dpi) ($animating.Body.Y-18/$dpi)
                Assert-Stationary $moved (Get-Frame) 'release during animation'
                if ($prefs.Mini -eq $mini) { throw "$case mid-animation drag toggled view" }
                # A second click can reverse the transition before the next
                # presentation. Neither change of direction may reset position.
                foreach ($target in $mini,(!$mini)) {
                    $prefs.Mini=$target
                    [void]$methods.BeginMorph.Invoke($w,$null)
                    [void]$methods.AdvanceMorph.Invoke($w,@(.000001))
                    Assert-Target (Get-Frame) $moved.Body.X $moved.Body.Y
                }
                if ($null -ne $type.GetField('motion',$flags).GetValue($w)) { Invoke-NoSave FinishMorph }
                if ($prefs.Mini -eq $mini -or (Get-Frame).Layer.Small -eq $mini) { throw "$case mid-animation drag toggled view" }

                # At the bottom right, the folded and expanded bounds have
                # different anchors. Press just before the final frame and
                # move just after it, while the pointer is still captured.
                $prefs.Mini=$mini
                $prefs.X=$area.Right-18
                $prefs.Y=$area.Bottom-18
                [void]$methods.Render.Invoke($w,$null)
                $prefs.Mini=!$mini
                [void]$methods.BeginMorph.Invoke($w,$null)
                $elapsed = if ($mini) { .495 } else { .395 }
                [void]$methods.AdvanceMorph.Invoke($w,@($elapsed))
                $start = Get-GrabPoint (Get-Frame)
                [void]$methods.BeginGrab.Invoke($w,@($start))
                Invoke-NoSave FinishMorph
                $settled = Get-Frame
                $to = [Windows.Point]::new(($start.X-90),($start.Y-90))
                Invoke-NoSave MoveTo @($to)
                $moved = Get-Frame
                Invoke-NoSave EndMove @($true)
                Assert-Target $moved ([Math]::Max($area.Left+12,$settled.Body.X-90/$dpi)) ([Math]::Max($area.Top+12,$settled.Body.Y-90/$dpi))
                Assert-Stationary $moved (Get-Frame) 'release after animation'
                Write-Output "PASS $case"
            }
        }
    }
} finally {
    $type.GetField('feed',$flags).GetValue($w).Dispose()
}
