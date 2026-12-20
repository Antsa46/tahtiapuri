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
'Synthetic pilot window checks passed'
