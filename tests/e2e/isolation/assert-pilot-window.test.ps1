$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'assert-pilot-window.ps1')

function Assert-WindowRefusal([scriptblock]$Operation, [string]$Expected) {
    try { & $Operation } catch {
        if ($_.Exception.Message -ceq $Expected) { return }
        throw
    }
    throw "Expected refusal: $Expected"
}

$title = 'Synthetic desktop'
$candidate = [pscustomobject]@{
    Title = $title; Visible = $true; ClassName = 'Chrome_WidgetWin_1'
    Handle = [long]42; OwnerId = 123; Root = $true
}
$other = $candidate.PSObject.Copy()
$other.Handle = [long]43
$other.OwnerId = 124
if ($null -ne (Select-PilotWindow @() $title)) { throw 'Expected no window' }
if ($null -ne (Select-PilotWindow @($candidate) 'Other desktop')) { throw 'Wrong title accepted' }
Assert-WindowRefusal { Select-PilotWindow @($candidate, $other) $title } 'window-ambiguous'
$selected = Select-PilotWindow @($candidate) $title
if ($selected.Handle -ne 42 -or $selected.OwnerId -ne 123) { throw 'Wrong window selected' }

$current = [pscustomobject]@{
    Exited = $false; OriginalId = 123; SessionMatches = $true; ImageMatches = $true
    Handle = [long]42; OwnerId = 123; UiaHandle = [long]42; UiaProcessId = 123
    Title = $title; Visible = $true; Root = $true; ClassName = 'Chrome_WidgetWin_1'
}
Assert-PilotWindowOwner $selected $current
foreach ($case in @(
    @('Exited', $true, 'window-process-exited'),
    @('UiaProcessId', 124, 'window-uia-pid'),
    @('UiaHandle', [long]43, 'window-uia-handle'),
    @('OriginalId', 124, 'window-native-owner'),
    @('OwnerId', 124, 'window-native-owner'),
    @('Handle', [long]43, 'window-handle'),
    @('SessionMatches', $false, 'window-session'),
    @('ImageMatches', $false, 'window-image'),
    @('Title', 'Other desktop', 'window-identity'),
    @('ClassName', 'OtherClass', 'window-identity'),
    @('Visible', $false, 'window-identity'),
    @('Root', $false, 'window-identity')
)) {
    $changed = $current.PSObject.Copy()
    $changed.PSObject.Properties[$case[0]].Value = $case[1]
    Assert-WindowRefusal { Assert-PilotWindowOwner $selected $changed } $case[2]
}
$initial = [pscustomobject]@{ Handle = [long]42; OwnerId = 123; ThreadId = 456; Title = $title }
$live = [pscustomobject]@{
    Handle = [long]42; OwnerId = 123; ThreadId = 456; Title = $title
    Exited = $false; OriginalId = 123; SessionMatches = $true; ImageMatches = $true; ChainMatches = $true
    MainHandle = [long]42; ClassName = 'Chrome_WidgetWin_1'; Root = $true; Visible = $true
    UiaHandle = [long]42; UiaProcessId = 123; UiaTitle = $title; UiaClass = 'Chrome_WidgetWin_1'; UiaVisible = $true
}
foreach ($observedId in 123, 0) {
    $live.UiaProcessId = $observedId
    $result = Assert-PilotMainWindowObservation $initial $live
    if (![object]::Equals($result.UiaPidMatched, ($observedId -eq 123)) -or
        ![object]::Equals($result.UiaControlAllowed, $false)) { throw 'Incorrect read-only observation' }
}
# The UIA control gate must still refuse a missing PID.
$current.UiaProcessId = 0
Assert-WindowRefusal { Assert-PilotWindowOwner $selected $current } 'window-uia-pid'

foreach ($name in $initial.PSObject.Properties.Name) {
    $changed = $initial.PSObject.Copy()
    $changed.PSObject.Properties.Remove($name)
    Assert-WindowRefusal { Assert-PilotMainWindowObservation $changed $live } 'window-observation'
}
foreach ($name in $live.PSObject.Properties.Name) {
    $changed = $live.PSObject.Copy()
    $changed.PSObject.Properties.Remove($name)
    Assert-WindowRefusal { Assert-PilotMainWindowObservation $initial $changed } 'window-observation'
}
foreach ($case in @(
    @('Handle', 42, 'window-handle'), @('Handle', [long]0, 'window-handle'),
    @('OwnerId', [long]123, 'window-native-owner'), @('OwnerId', 0, 'window-native-owner'),
    @('ThreadId', [long]456, 'window-thread'), @('ThreadId', -1, 'window-thread'),
    @('Title', ' ', 'window-identity'), @('Title', 123, 'window-identity')
)) {
    $changed = $initial.PSObject.Copy()
    $changed.PSObject.Properties[$case[0]].Value = $case[1]
    Assert-WindowRefusal { Assert-PilotMainWindowObservation $changed $live } $case[2]
}
foreach ($case in @(
    @('Exited', $true, 'window-process-exited'), @('Exited', 0, 'window-process-exited'),
    @('SessionMatches', $false, 'window-session'), @('SessionMatches', 1, 'window-session'),
    @('ImageMatches', $false, 'window-image'), @('ImageMatches', 'True', 'window-image'),
    @('ChainMatches', $false, 'window-chain'), @('ChainMatches', 1, 'window-chain'),
    @('Handle', [long]43, 'window-handle'), @('Handle', 42, 'window-handle'),
    @('MainHandle', [long]43, 'window-handle'), @('MainHandle', 42, 'window-handle'),
    @('OwnerId', 124, 'window-native-owner'), @('OwnerId', [long]123, 'window-native-owner'),
    @('OriginalId', 124, 'window-native-owner'), @('OriginalId', '123', 'window-native-owner'),
    @('ThreadId', 457, 'window-thread'), @('ThreadId', [uint32]456, 'window-thread'),
    @('Title', 'Synthetic Desktop', 'window-identity'), @('ClassName', 'chrome_WidgetWin_1', 'window-identity'),
    @('Visible', $false, 'window-identity'), @('Root', 1, 'window-identity'),
    @('UiaHandle', [long]43, 'window-uia-handle'), @('UiaHandle', 42, 'window-uia-handle'),
    @('UiaTitle', 'Other desktop', 'window-uia-identity'), @('UiaClass', 'OtherClass', 'window-uia-identity'),
    @('UiaVisible', $false, 'window-uia-identity'), @('UiaVisible', 1, 'window-uia-identity'),
    @('UiaProcessId', 124, 'window-uia-pid'), @('UiaProcessId', -1, 'window-uia-pid'),
    @('UiaProcessId', [long]123, 'window-uia-pid'), @('UiaProcessId', [long]0, 'window-uia-pid'),
    @('UiaProcessId', '0', 'window-uia-pid'), @('UiaProcessId', $null, 'window-uia-pid')
)) {
    $changed = $live.PSObject.Copy()
    $changed.PSObject.Properties[$case[0]].Value = $case[1]
    Assert-WindowRefusal { Assert-PilotMainWindowObservation $initial $changed } $case[2]
}
'Synthetic pilot window checks passed'
