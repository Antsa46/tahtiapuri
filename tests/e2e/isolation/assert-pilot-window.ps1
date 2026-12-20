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
