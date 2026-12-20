# Synthetic data only.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'assert-model-pilot-output.ps1')

$notice = '{"progress":"native-launcher-ready","action":"Close the ordinary application window after it becomes visible."}'
$status = '{"passed":true,"stage":null,"nativeStage":null,"nativeCode":0}'
Assert-ModelPilotDriverOutput "$notice`n$status`n"
Assert-ModelPilotDriverOutput "$notice`r`n$status`r`n"
foreach ($invalid in @("$notice`n", "$status`n", "$notice`n$status`n$status`n", "$status`n$notice`n",
    "$notice`n$status", "$notice`n$status`r`n", "$notice`n$status`n`n", "$notice`n$($status.Replace('true','false'))`n")) {
    try { Assert-ModelPilotDriverOutput $invalid }
    catch {
        if ($_.Exception.Message -cne 'pilot-copy-stream') { throw }
        continue
    }
    throw 'Inconsistent driver output accepted'
}

function ConvertTo-PilotTestHex([string]$Text) {
    return [BitConverter]::ToString([Text.Encoding]::ASCII.GetBytes($Text)).Replace('-', '').ToLowerInvariant()
}

# These literals follow the original writers, independently of the checker's serializer.
$readyLine = '{"type":"desktop-launcher-ready","protocol":1}' + "`n"
$ownerLine = '{"type":"packaged-electron-owner","protocol":1,"spawned":true,"admitted":true,' +
    '"ready":true,"disconnected":true,"stdoutEof":true,"stderrEof":true,"stdoutBytes":2,"stderrBytes":130,' +
    '"exit":{"code":0,"signal":null},"close":{"code":0,"signal":null},"forced":false,"stage":null}' + "`n"
$launcherLine = '{"type":"desktop-launcher-receipt","protocol":1,"complete":true,"normal":true,' +
    '"failure":0,"creation":3,"nodeSignaled":true,"nodeExitCode":0,"activeProcesses":0,' +
    '"stdoutEof":true,"stderrEof":true,"ownerReaderStopped":true,"writerStopped":true,"watchdogStopped":true,' +
    '"terminationRequested":false,"terminationSucceeded":false,"totalProcesses":15,"peakCommitBytes":380932096,' +
    '"jobCommitLimit":2147483648,"imageLinks":1,"imageSha256":"' + ('a' * 64) +
    '","nativeStageHex":"","nativeCode":0,"stdoutHex":"OWNER","stderrHex":""}' + "`n"

function New-PilotTestRun {
    $nativeLine = $launcherLine.Replace('OWNER', (ConvertTo-PilotTestHex $ownerLine))
    return [pscustomobject]@{
        application = (ConvertFrom-Json -InputObject $ownerLine)
        nativeReceipt = (ConvertFrom-Json -InputObject $nativeLine)
        stdoutHex = (ConvertTo-PilotTestHex ($readyLine + $nativeLine))
    }
}

function Assert-PilotOutputRejected($Trial) {
    try { Assert-ModelPilotOutput -Run $Trial }
    catch {
        if ($_.Exception.Message -cne 'pilot-copy-output') { throw }
        return
    }
    throw 'Unexpected output acceptance'
}

$trial = New-PilotTestRun
if ($null -ne (Assert-ModelPilotOutput -Run $trial)) { throw 'Unexpected checker output' }
$ownerLine = $ownerLine.Replace('"stderrBytes":130','"stderrBytes":0')
$trial = New-PilotTestRun
Assert-ModelPilotOutput -Run $trial

# Keep the enclosing launcher bytes consistent even for bad nested output.
foreach ($bad in @(
    $ownerLine.Replace('"code":0','"code":0,"code":0'),
    $ownerLine.Replace('"ready":true','"ready":true,"ready":true'),
    $ownerLine.Replace('"ready":true','"Ready":true'),
    $ownerLine.Replace('"stdoutBytes":2','"stdoutBytes":3'),
    $ownerLine.Replace('"stage":null','"extra":null,"stage":null'),
    $ownerLine.Replace("`n","`r`n"),
    $ownerLine.TrimEnd(),
    ($ownerLine + $ownerLine)
)) {
    $trial = New-PilotTestRun
    $trial.nativeReceipt.stdoutHex = ConvertTo-PilotTestHex $bad
    $trial.stdoutHex = ConvertTo-PilotTestHex ($readyLine + $launcherLine.Replace('OWNER', $trial.nativeReceipt.stdoutHex))
    Assert-PilotOutputRejected $trial
}

$line = $readyLine + $launcherLine.Replace('OWNER', (ConvertTo-PilotTestHex $ownerLine))
foreach ($bad in @(
    $line.Replace('"protocol":1','"protocol":1,"protocol":1'),
    $line.Replace('"imageLinks":1','"imageLinks":1,"imageLinks":1'),
    $line.Replace('"failure":0','"failure":1'),
    $line.Replace('"nodeExitCode":0,',''),
    $line.Replace('"complete":true','"complete":1'),
    $line.Replace($readyLine,''),
    $line.Replace("`n","`r`n"),
    $line.TrimEnd(),
    ($line + "`n")
)) {
    $trial = New-PilotTestRun
    $trial.stdoutHex = ConvertTo-PilotTestHex $bad
    Assert-PilotOutputRejected $trial
}

foreach ($change in @(
    { $trial.stdoutHex = $trial.stdoutHex.ToUpperInvariant() },
    { $trial.stdoutHex += '0' },
    { $trial.stdoutHex = 'g' * 81922 },
    { $trial.nativeReceipt.stdoutHex = '0' * 16386 },
    { $trial.nativeReceipt.stdoutHex = $null },
    { $trial.nativeReceipt.totalProcesses = '15' },
    { $trial.nativeReceipt.peakCommitBytes++ },
    { $trial.nativeReceipt.complete = 1 },
    { $trial.nativeReceipt.imageSha256 = 'b' * 64 },
    { $trial.nativeReceipt.PSObject.Properties.Remove('nativeCode') },
    { $trial.nativeReceipt | Add-Member -NotePropertyName extra -NotePropertyValue 0 },
    { $trial.application.PSObject.Properties.Remove('stage') },
    { $trial.application.close | Add-Member -NotePropertyName ms -NotePropertyValue 0 },
    { $trial.application.exit = [pscustomobject]@{Code=0; signal=$null} },
    { $trial.application.exit.code = $false },
    { $trial.application.stderrBytes = 1 },
    { $trial.application.ready = 'true' },
    { $trial.application = @($trial.application) }
)) {
    $trial = New-PilotTestRun
    & $change
    Assert-PilotOutputRejected $trial
}
