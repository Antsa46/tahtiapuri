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

function Assert-ProfileResult($Before,$After,$Expected,$Label) {
    $values = @()
    try { $values = @(Resolve-OfflineProfileObservation $name $sid $logon $run $Before $After) }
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
'Offline profile decisions passed'
