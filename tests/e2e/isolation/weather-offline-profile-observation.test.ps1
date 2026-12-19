# Synthetic decision cases only. Never invoke the guest adapter or compile native code.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'native/weather-offline-profile-observation.ps1')

$run = 'aaaaaaaaaaaa4bbb8cccdddddddddddd'
$name = 'TafXaaaaaaaaaaaa'
$sid = 'S-1-5-21-1-2-3-1001'
$logon = [datetime]::new(2026,1,1,12,0,0)
$retained = @{
    Name=$name; Sid=$sid; Description=('Tahtiapuri disposable trial '+$run)
    Enabled=$false; Logon=$logon; Root='C:\Users'; Loaded=$false; Present=$true
    Registered=$true; Path=('C:\Users\'+$name); ProfileSid=$sid
}
$absent = $retained.Clone()
$absent.Registered = $absent.Present = $false
$absent.Path = $absent.ProfileSid = $null

function Assert-ProfileResult($Before,$After,$Expected,$Label,[switch]$PowerShellTrial) {
    $values = @()
    try { $values = @(Resolve-OfflineProfileObservation $name $sid $logon $run $Before $After -PowerShellTrial:$PowerShellTrial) }
    catch {
        if ($Expected -eq 'refused') { return }
        throw
    }
    if ($Expected -eq 'refused' -or $values.Count -ne 1 -or $values[0] -isnot [string] -or
        $values[0] -cne $Expected) { throw ('Unexpected profile decision: '+$Label) }
}
Assert-ProfileResult $retained ($retained.Clone()) 'retained-unloaded' 'retained'
Assert-ProfileResult $absent ($absent.Clone()) 'absent' 'absent'
Assert-ProfileResult $absent $retained 'refused' 'appeared'
Assert-ProfileResult $retained $absent 'refused' 'disappeared'
$mutations = @{
    Name='TafXbbbbbbbbbbbb'; Sid=($sid+'1'); Description=($retained.Description.TrimEnd('d')+'eeeeeeeeeeee')
    Logon=$logon.AddSeconds(1); Enabled=$true; Loaded=$true; Root='C:\Other'
    Path='C:\Users\other'; ProfileSid=($sid+'1')
}
foreach ($state in $retained,$absent) {
    foreach ($key in $state.Keys) {
        $changed = $state.Clone()
        if ($key -in 'Registered','Present') { $changed[$key] = !$state[$key] }
        else { $changed[$key] = $mutations[$key] }
        Assert-ProfileResult $state $changed 'refused' $key
        Assert-ProfileResult $changed $state 'refused' $key
        $changed.Remove($key)
        Assert-ProfileResult $state $changed 'refused' ('missing '+$key)
        $changed[$key] = @($state[$key],$state[$key])
        Assert-ProfileResult $state $changed 'refused' ('duplicate '+$key)
    }
}
foreach ($value in $null,'False',0) {
    $changed = $absent.Clone()
    $changed.Loaded = $value
    Assert-ProfileResult $absent $changed 'refused' 'unknown hive'
}
$short = $retained.Clone()
$short.Description = 'T09 trial '+$run
if ($short.Description.Length -gt 48 -or (Get-OfflineTrialDescription $run -PowerShellTrial) -cne $short.Description) {
    throw 'PowerShell trial description'
}
Assert-ProfileResult $short $short 'retained-unloaded' 'short' -PowerShellTrial
Assert-ProfileResult $short $short 'refused' 'short in native'
Assert-ProfileResult $retained $retained 'refused' 'native in short' -PowerShellTrial
$otherTrial = $short.Clone()
$otherTrial.Description = 'T09 trial '+$run.Substring(0,31)+'e'
Assert-ProfileResult $short $otherTrial 'refused' 'other attempt' -PowerShellTrial
'Offline profile decisions passed'

# Replace only the OS calls. A MemoryStream exposes whether Dispose ran.
$Attempt = [guid]::ParseExact($run,'N').ToString('D')
$account = @{ Value=$sid }
$profilePath = 'C:\Users\'+$name
$copyPath = $profilePath+'\TahtiapuriNative'
$ids = @{ 'C:\Users'=('1'*24); $profilePath=('2'*24); $copyPath=('3'*24) }
$handles = [Collections.Generic.List[object]]::new()
$failure = ''
function Initialize-OfflineCopyObservation($AccountSid) {}
$expectedDescription = $retained.Description
function Get-OfflineProfileObservation($Name,$AccountSid,$ExpectedLogon,[switch]$PowerShellTrial) {
    if ((Get-OfflineTrialDescription $run -PowerShellTrial:$PowerShellTrial) -cne $expectedDescription) { throw 'format' }
    if ($failure -eq 'binding') { throw 'unverified' }
    'retained-unloaded'
}
function Assert-OfflineCopyAccount($Name,$Sid,$Logon,$Description) {
    if ($Description -cne $expectedDescription) { throw 'description' }
    if ($failure -eq 'account') { throw 'changed' }
}
$nameReads = [Collections.Generic.List[string]]::new()
function Read-OfflineCopyEntry($ProfilePath) {
    if ($ProfilePath -cne ('C:\Users\'+$name) -or $handles.Count -lt 2) { throw 'unbound name' }
    $nameReads.Add($ProfilePath)
    if ($failure -eq 'name') { throw 'denied' }
    if ($failure -eq 'race' -and $nameReads.Count -eq 2) { return }
    if ($failure -eq 'other-name') { return ($copyPath+'-extra') }
    if ($failure -eq 'duplicate') { return @($copyPath,$copyPath) }
    if ($null -ne $ids[$copyPath]) { return $copyPath }
}
function Assert-OfflineCopyOwner($Path,$Sid) {
    if ($failure -eq 'acl') { throw [UnauthorizedAccessException]::new() }
    if ($failure -eq 'owner') { throw 'owner' }
}
function Open-OfflineCopyDirectory($Path,$Optional) {
    if ($Path -ceq $copyPath -and $failure -eq 'pin-acl') { throw [UnauthorizedAccessException]::new() }
    if (!$ids.ContainsKey($Path)) { throw 'unexpected path' }
    if ($Path -ceq $copyPath -and $failure -eq 'access') { throw 'denied' }
    if ($null -eq $ids[$Path] -and $Optional) { return $null }
    $stream = [IO.MemoryStream]::new()
    $stream | Add-Member -NotePropertyName DirectoryId -NotePropertyValue $ids[$Path]
    $handles.Add($stream)
    return $stream
}
function Get-OfflineCopyIdentity($Handle) {
    if ($failure -eq 'identity' -and $handles.Count -eq 3) { throw 'identity' }
    $Handle.DirectoryId
}
function Assert-CopyObservation($Expected,$Count,$Prior,[switch]$PowerShellTrial) {
    $handles.Clear()
    $nameReads.Clear()
    $argsByPhase = @{}
    if ($PSBoundParameters.ContainsKey('Prior')) { $argsByPhase = @{AfterRelease=$true; Before=$Prior} }
    $observed = Get-OfflineCopyObservation $name $account $logon -PowerShellTrial:$PowerShellTrial @argsByPhase
    if ($observed -isnot [hashtable] -or $observed.State -cne $Expected -or $handles.Count -ne $Count) {
        throw "Unexpected copy observation ($failure): expected $Expected/$Count, got $($observed.State)/$($handles.Count)"
    }
    foreach ($stream in $handles) { if ($stream.CanRead) { throw 'leaked directory' } }
    if ($Count -lt 2 -and $nameReads.Count) { throw 'unexpected name probe' }
    return $observed
}

# No scenario result or deletion receipt is required for either sample.
function Assert-ObservationLabels($Observed,$ProfileLabel,$NameLabel) {
    if ($Observed.ProfileState -cne $ProfileLabel -or $Observed.NameState -cne $NameLabel) {
        throw "Unexpected profile/name observation ($failure): $($Observed.ProfileState)/$($Observed.NameState)"
    }
}

$initial = Assert-CopyObservation 'present' 3
Assert-ObservationLabels $initial 'present' 'visible'
$expectedDescription = $short.Description
$shortInitial = Assert-CopyObservation 'present' 3 -PowerShellTrial
$null = Assert-CopyObservation 'present' 3 $shortInitial -PowerShellTrial
$null = Assert-CopyObservation 'unknown' 0 $initial -PowerShellTrial
$expectedDescription = $retained.Description
$null = Assert-CopyObservation 'unknown' 0 $shortInitial
$null = Assert-CopyObservation 'present' 3 $initial
foreach ($key in $initial.Keys) {
    $invalid = $initial.Clone()
    $invalid.Remove($key)
    $null = Assert-CopyObservation 'unknown' 0 $invalid
    $invalid[$key] = @($initial[$key],$initial[$key])
    $null = Assert-CopyObservation 'unknown' 0 $invalid
}
foreach ($key in 'Run','Sid','Logon') {
    $invalid = $initial.Clone()
    $invalid[$key] = if ($key -eq 'Logon') { $logon.AddSeconds(1) } else { $initial[$key]+'0' }
    $null = Assert-CopyObservation 'unknown' 0 $invalid
}
foreach ($path in @($ids.Keys)) {
    $oldId = $ids[$path]
    $ids[$path] = '4'*24
    $count = if ($path -ceq 'C:\Users') { 1 } elseif ($path -ceq $profilePath) { 2 } else { 3 }
    $null = Assert-CopyObservation 'unknown' $count $initial
    $ids[$path] = $oldId
}
$failure = 'account'
$null = Assert-CopyObservation 'unknown' 0 $initial
$failure = 'binding'
$null = Assert-CopyObservation 'unknown' 2
foreach ($failure in 'owner','identity','access') {
    $count = if ($failure -eq 'access') { 2 } else { 3 }
    $failed = Assert-CopyObservation 'unknown' $count
    $null = Assert-CopyObservation 'unknown' $count $initial
    $null = Assert-CopyObservation 'unknown' 0 $failed
}
foreach ($failure in 'acl','pin-acl') {
    $count = if ($failure -eq 'acl') { 3 } else { 2 }
    $deniedSample = Assert-CopyObservation 'unknown' $count
    Assert-ObservationLabels $deniedSample 'present' 'visible'
    Assert-ObservationLabels (Assert-CopyObservation 'unknown' $count $initial) 'present' 'visible'
    Assert-ObservationLabels (Assert-CopyObservation 'unknown' 2 $deniedSample) 'present' 'visible'
    if ($nameReads.Count -ne 2) { throw 'expected only name checks' }
}
$failure = 'account'
Assert-ObservationLabels (Assert-CopyObservation 'unknown' 0 $deniedSample) 'unknown' 'unknown'
$failure = ''
$ids[$profilePath] = '5'*24
Assert-ObservationLabels (Assert-CopyObservation 'unknown' 2 $deniedSample) 'unknown' 'unknown'
if ($nameReads.Count) { throw 'looked in replaced profile' }
$ids[$profilePath] = '2'*24
foreach ($failure in 'name','other-name','duplicate') {
    Assert-ObservationLabels (Assert-CopyObservation 'unknown' 2 $deniedSample) 'present' 'unknown'
    Assert-ObservationLabels (Assert-CopyObservation 'unknown' 2) 'present' 'unknown'
}
$failure = 'race'
Assert-ObservationLabels (Assert-CopyObservation 'unknown' 3) 'present' 'unknown'
Assert-ObservationLabels (Assert-CopyObservation 'unknown' 2 $deniedSample) 'present' 'unknown'
$failure = ''
$ids[$copyPath] = $null
Assert-ObservationLabels (Assert-CopyObservation 'unknown' 2 $deniedSample) 'present' 'missing'
$missing = Assert-CopyObservation 'absent' 2
$null = Assert-CopyObservation 'absent' 2 $initial
$null = Assert-CopyObservation 'absent' 2 $missing
$ids[$copyPath] = '3'*24
$null = Assert-CopyObservation 'unknown' 3 $missing
$ids[$profilePath] = $null
Assert-ObservationLabels (Assert-CopyObservation 'absent' 1 $initial) 'absent' 'missing'
Assert-ObservationLabels (Assert-CopyObservation 'unknown' 1 $deniedSample) 'absent' 'missing'
'Offline copy decisions passed'
