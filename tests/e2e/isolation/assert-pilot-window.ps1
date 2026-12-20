# Selection and revalidation for the isolated guest UI driver. No side effects.
function Select-PilotWindow([object[]]$Candidates, [string]$Title) {
    Set-StrictMode -Version Latest
    $chosen = $null
    if ([string]::IsNullOrWhiteSpace($Title)) { throw 'window-title' }
    foreach ($candidate in $Candidates) {
        if ($candidate.Title -cne $Title -or $candidate.ClassName -cne 'Chrome_WidgetWin_1' -or
            $candidate.Visible -isnot [bool] -or !$candidate.Visible -or
            $candidate.Root -isnot [bool] -or !$candidate.Root) { continue }
        if ($null -ne $chosen) { throw 'window-ambiguous' }
        if ($candidate.Handle -isnot [long] -or !$candidate.Handle -or
            $candidate.OwnerId -isnot [int] -or $candidate.OwnerId -le 0) { throw 'window-identity' }
        $chosen = $candidate
    }
    return $chosen
}

function Assert-PilotWindowOwner([object]$Selected, [object]$Current) {
    Set-StrictMode -Version Latest
    if (![object]::Equals($Current.Exited, $false)) { throw 'window-process-exited' }
    if (![object]::Equals($Current.SessionMatches, $true)) { throw 'window-session' }
    if (![object]::Equals($Current.ImageMatches, $true)) { throw 'window-image' }
    if ($Selected.Handle -isnot [long] -or !$Selected.Handle -or
        ![object]::Equals($Current.Handle, $Selected.Handle)) { throw 'window-handle' }
    if ($Selected.OwnerId -isnot [int] -or $Selected.OwnerId -le 0 -or
        ![object]::Equals($Current.OriginalId, $Selected.OwnerId) -or
        ![object]::Equals($Current.OwnerId, $Selected.OwnerId)) { throw 'window-native-owner' }
    if (![object]::Equals($Current.UiaProcessId, $Selected.OwnerId)) { throw 'window-uia-pid' }
    if (![object]::Equals($Current.UiaHandle, $Selected.Handle)) { throw 'window-uia-handle' }
    if (![object]::Equals($Current.Title, $Selected.Title) -or
        ![object]::Equals($Current.ClassName, 'Chrome_WidgetWin_1') -or
        ![object]::Equals($Current.Visible, $true) -or
        ![object]::Equals($Current.Root, $true)) { throw 'window-identity' }
}

# Read-only UIA observations accompany a separately held Win32 process chain.
# A zero UIA PID is missing evidence. Neither outcome authorizes UIA control.
function Assert-PilotMainWindowObservation([object]$Selected, [object]$Current) {
    Set-StrictMode -Version Latest
    $common = @('Handle','OwnerId','ThreadId','Title')
    $observed = @('OriginalId','MainHandle','ClassName','Root','Visible','Exited',
        'SessionMatches','ImageMatches','ChainMatches','UiaHandle','UiaProcessId',
        'UiaTitle','UiaClass','UiaVisible')
    if ($Selected -isnot [System.Management.Automation.PSCustomObject] -or
        $Current -isnot [System.Management.Automation.PSCustomObject]) { throw 'window-observation' }
    foreach ($name in $common) {
        if ($null -eq $Selected.PSObject.Properties[$name]) { throw 'window-observation' }
    }
    foreach ($name in ($common + $observed)) {
        if ($null -eq $Current.PSObject.Properties[$name]) { throw 'window-observation' }
    }
    if (![object]::Equals($false, $Current.Exited)) { throw 'window-process-exited' }
    if (![object]::Equals($true, $Current.SessionMatches)) { throw 'window-session' }
    if (![object]::Equals($true, $Current.ImageMatches)) { throw 'window-image' }
    if (![object]::Equals($true, $Current.ChainMatches)) { throw 'window-chain' }
    if ($Selected.Handle -isnot [long] -or $Selected.Handle -le 0 -or
        ![object]::Equals($Selected.Handle, $Current.Handle) -or
        ![object]::Equals($Selected.Handle, $Current.MainHandle)) { throw 'window-handle' }
    if ($Selected.OwnerId -isnot [int] -or $Selected.OwnerId -le 0 -or
        ![object]::Equals($Selected.OwnerId, $Current.OwnerId) -or
        ![object]::Equals($Selected.OwnerId, $Current.OriginalId)) { throw 'window-native-owner' }
    if ($Selected.ThreadId -isnot [int] -or $Selected.ThreadId -le 0 -or
        ![object]::Equals($Selected.ThreadId, $Current.ThreadId)) { throw 'window-thread' }
    if ($Selected.Title -isnot [string] -or [string]::IsNullOrWhiteSpace($Selected.Title) -or
        ![object]::Equals($Selected.Title, $Current.Title) -or
        ![object]::Equals('Chrome_WidgetWin_1', $Current.ClassName) -or
        ![object]::Equals($true, $Current.Root) -or
        ![object]::Equals($true, $Current.Visible)) { throw 'window-identity' }
    if (![object]::Equals($Selected.Handle, $Current.UiaHandle)) { throw 'window-uia-handle' }
    if (![object]::Equals($Selected.Title, $Current.UiaTitle) -or
        ![object]::Equals('Chrome_WidgetWin_1', $Current.UiaClass) -or
        ![object]::Equals($true, $Current.UiaVisible)) { throw 'window-uia-identity' }
    $matched = [object]::Equals($Selected.OwnerId, $Current.UiaProcessId)
    if (!$matched -and ![object]::Equals([int]0, $Current.UiaProcessId)) { throw 'window-uia-pid' }
    return [pscustomobject]@{ UiaPidMatched = $matched; UiaControlAllowed = $false }
}
