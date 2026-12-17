# Run with Windows PowerShell 5.1 -STA on the interactive desktop. Only loads
# the test instance of our executable. No input injection or quota connection.
param([string] $Exe = (Join-Path $PSScriptRoot '..\plugins\clip-monitor\CLIPMonitor.exe'))
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -ne 'Desktop') { throw 'Use powershell.exe -NoProfile -STA -File test\native.ps1' }
Add-Type -AssemblyName PresentationCore,PresentationFramework,System.Xaml,System.Windows.Forms,WindowsBase
$assembly = [Reflection.Assembly]::LoadFrom((Resolve-Path -LiteralPath $Exe).Path)
$flags = [Reflection.BindingFlags]'NonPublic,Instance,DeclaredOnly'
function New-Model([string]$name) {
    [Activator]::CreateInstance($assembly.GetType("ClipDesktop.$name",$true),$true)
}
$window = New-Model PanelWindow
$type = $window.GetType()
function Read-Field($key) { $type.GetField($key,$flags).GetValue($window) }
function Set-Field($key,$value) { $type.GetField($key,$flags).SetValue($window,$value) }
function Invoke-Panel([string]$name,[object[]]$parameters = @()) {
    $type.GetMethod($name,$flags).Invoke($window,$parameters)
}
function Wait-Presentation {
    [void]$window.Dispatcher.Invoke([Windows.Threading.DispatcherPriority]::ApplicationIdle,[Action]{})
}
# Only check the notification registered by this test instance.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ClipIconTest {
    [StructLayout(LayoutKind.Sequential)]
    public struct Identifier { public uint Size; public IntPtr Hwnd; public uint Id; public Guid Guid; }
    [StructLayout(LayoutKind.Sequential)]
    public struct Bounds { public int Left,Top,Right,Bottom; }
    [DllImport("shell32.dll")]
    static extern int Shell_NotifyIconGetRect(ref Identifier identifier, out Bounds bounds);
    public static int Check(IntPtr hwnd, uint id) {
        Identifier key = new Identifier {Size=(uint)Marshal.SizeOf(typeof(Identifier)), Hwnd=hwnd, Id=id};
        Bounds bounds;
        return Shell_NotifyIconGetRect(ref key, out bounds);
    }
}
'@
$prefs = New-Model Preferences
$prefs.X = 450
$prefs.Y = 20
Set-Field prefs $prefs
Set-Field started $true
$window.Opacity = 0
$window.Topmost = $false
$guard = [Runtime.Serialization.FormatterServices]::GetUninitializedObject($type.GetField('editor',$flags).FieldType)
[GC]::SuppressFinalize($guard)
function Assert-Tray {
    $icon = Read-Field trayIcon
    $style = $type.GetMethod('GetWindowLong',[Reflection.BindingFlags]'Static,NonPublic').Invoke($null,@((Read-Field hostHandle),-20))
    if ($window.ShowInTaskbar -or ($style -band 0x40000) -or !($style -band 0x80) -or !$icon.Visible) {
        throw "Unexpected taskbar or tray state: $style"
    }
    $id = $icon.GetType().GetField('id',$flags).GetValue($icon)
    $helper = $icon.GetType().GetField('window',$flags).GetValue($icon)
    $result = [ClipIconTest]::Check($helper.Handle,$id)
    if ($result -lt 0) { throw "Missing notification icon ($result)" }
    Write-Output "PASS tray registered (shell result $result), WS_EX_TOOLWINDOW on, WS_EX_APPWINDOW off"
}
try {
    $window.Show()
    Wait-Presentation
    Assert-Tray
    $area = Invoke-Panel WorkArea
    $sx = Read-Field scaleX
    $sy = Read-Field scaleY
    foreach ($point in @([Windows.Point]::new(128,137),[Windows.Point]::new(($area.Right-470),($area.Bottom-550)),
                         [Windows.Point]::new(($area.Right-280),($area.Bottom-275)),[Windows.Point]::new(201,44))) {
        $before = Invoke-Panel OutlineBounds
        $start = [Windows.Point]::new([Math]::Round(($before.Left+40)*$sx),[Math]::Round(($before.Top+25)*$sy))
        Invoke-Panel BeginGrab @($start)
        $end = [Windows.Point]::new([Math]::Round(($point.X+40)*$sx),[Math]::Round(($point.Y+25)*$sy))
        Invoke-Panel MoveTo @($end)
        Wait-Presentation
        $moved = Invoke-Panel OutlineBounds
        $position = $window.PointToScreen((Read-Field outline).Body.Rect.Location)
        $x = [Math]::Max($area.Left+12,[Math]::Min($point.X,$area.Right-$before.Width-12))
        $y = [Math]::Max($area.Top+12,[Math]::Min($point.Y,$area.Bottom-$before.Height-12))
        if ([Math]::Abs($position.X-$x*$sx) -gt 1.01 -or [Math]::Abs($position.Y-$y*$sy) -gt 1.01) {
            throw "Native grab drift - screen $position expected $x,$y in DIPs, outline $moved"
        }
        $topLeft = $window.PointToScreen([Windows.Point]::new(0,0))
        Set-Field editor $guard
        try { Invoke-Panel EndMove @($true) } finally { Set-Field editor $null }
        Wait-Presentation
        Invoke-Panel Render
        Wait-Presentation
        if ($moved -ne (Invoke-Panel OutlineBounds) -or $topLeft -ne $window.PointToScreen([Windows.Point]::new(0,0))) {
            throw "Drop changed window or content $moved"
        }
        Write-Output "PASS native drag, release and refresh at $position"
    }
    Invoke-Panel ToggleVisibility
    Wait-Presentation
    if ($window.IsVisible) { throw 'Hide failed' }
    Assert-Tray
    Invoke-Panel ToggleVisibility
    Wait-Presentation
    if (!$window.IsVisible) { throw 'Restore failed' }
    Assert-Tray
    Write-Output 'PASS hide and restore'
} finally {
    Set-Field editor $guard
    $window.Close()
    if ((Read-Field trayIcon) -ne $null) { throw 'NotifyIcon not disposed' }
}
