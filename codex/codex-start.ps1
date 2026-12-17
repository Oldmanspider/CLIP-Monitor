# Attach to the Codex desktop app's launch event, independently of its version.
[CmdletBinding()]
param(
    [ValidateSet('Install','Remove','Status','Test')]
    [string] $Action = 'Install',
    [string] $Exe = (Join-Path $PSScriptRoot 'plugins\clip-monitor\CLIPMonitor.exe')
)
$ErrorActionPreference = 'Stop'
$Exe = [IO.Path]::GetFullPath($Exe)
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$name = "CLIP Monitor - Codex - $sid"
$channel = 'Microsoft-Windows-AppModel-Runtime/Admin'
$xpath = "*[System[EventID=201] and EventData[Data[@Name='ApplicationName']='OpenAI.Codex_2p2nqsd0c76g0!App']]"
$subscription = '<QueryList><Query Id="0" Path="{0}"><Select Path="{0}">{1}</Select></Query></QueryList>' -f $channel,$xpath
$service = New-Object -ComObject Schedule.Service
$service.Connect()
$folder = $service.GetFolder('\')
$task = $null
try { $task = $folder.GetTask($name) }
catch {
    # Only ERROR_FILE_NOT_FOUND means the name is available.
    if ($_.Exception.GetBaseException().HResult -ne -2147024894) { throw }
}

function Assert-ClipTaskOwner($Task) {
    $def = $Task.Definition
    $owner = $def.Principal.UserId
    if ($owner -notmatch '^S-1-') {
        $owner = [Security.Principal.NTAccount]::new($owner).Translate([Security.Principal.SecurityIdentifier]).Value
    }
    if ($owner -ne $sid -or $def.Actions.Count -ne 1 -or $def.Actions.Item(1).Type -ne 0 -or
        [IO.Path]::GetFullPath($def.Actions.Item(1).Path) -ne $Exe -or $def.Actions.Item(1).Arguments -ne '--auto') {
        throw "Refusing to manage a different user's task or another executable: $name"
    }
}

if ($task) { Assert-ClipTaskOwner $task }
if ($Action -eq 'Remove') {
    if ($task) { $folder.DeleteTask($name, 0) }
    return [pscustomobject]@{ Name = $name; Installed = $false }
}
if ($Action -in 'Install','Test' -and !(Test-Path -LiteralPath $Exe -PathType Leaf)) {
    throw "CLIP Monitor executable not found: $Exe"
}
if ($Action -eq 'Install') {
    $null = Get-WinEvent -ListLog $channel -ErrorAction Stop
    $def = $service.NewTask(0)
    $def.RegistrationInfo.Description = 'Open CLIP Monitor when the Codex desktop app starts.'
    $def.Principal.UserId = $sid
    $def.Principal.LogonType = 3 # InteractiveToken
    $def.Principal.RunLevel = 0
    $def.Settings.DisallowStartIfOnBatteries = $false
    $def.Settings.StopIfGoingOnBatteries = $false
    $def.Settings.ExecutionTimeLimit = 'PT0S'
    $def.Settings.MultipleInstances = 2 # IgnoreNew
    $trigger = $def.Triggers.Create(0) # Event
    $trigger.Subscription = $subscription
    $trigger.Delay = 'PT2S'
    $launch = $def.Actions.Create(0) # Exec
    $launch.Path = $Exe
    $launch.WorkingDirectory = [IO.Path]::GetDirectoryName($Exe)
    $launch.Arguments = '--auto'
    $flag = if ($task) { 4 } else { 2 } # Update only, or create only
    $task = $folder.RegisterTaskDefinition($name, $def, $flag, $sid, $null, 3)
    Assert-ClipTaskOwner $task
}
if ($Action -eq 'Test') {
    if (!$task) { throw "Task is not installed: $name" }
    $null = $task.Run($null)
    $task = $folder.GetTask($name)
}
if (!$task) { return [pscustomobject]@{ Name = $name; Installed = $false } }
$saved = $task.Definition
[pscustomobject]@{
    Name = $name
    Installed = $true
    Enabled = $task.Enabled
    State = $task.State
    LastRunTime = $task.LastRunTime
    LastTaskResult = $task.LastTaskResult
    Executable = $saved.Actions.Item(1).Path
    Arguments = $saved.Actions.Item(1).Arguments
    Subscription = $saved.Triggers.Item(1).Subscription
    Delay = $saved.Triggers.Item(1).Delay
}
