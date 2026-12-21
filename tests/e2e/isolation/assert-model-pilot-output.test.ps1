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

function Assert-PilotOutputRejected($Trial, [switch]$OwnerStop, [switch]$RetryPending, [switch]$McpSession) {
    try { Assert-ModelPilotOutput -Run $Trial -OwnerStop:$OwnerStop -RetryPending:$RetryPending -McpSession:$McpSession }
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

$stopNotice = '{"progress":"native-launcher-ready","action":"Wait for the guest UI driver to confirm CPU inference. Do not close the window."}'
$cudaNotice = $stopNotice.Replace('CPU inference','CUDA inference')
Assert-ModelPilotDriverOutput -Text "$cudaNotice`n$status`n" -OwnerStop -CudaStop
Assert-ModelPilotDriverOutput -Text "$cudaNotice`r`n$status`r`n" -OwnerStop -CudaStop
Assert-ModelPilotDriverOutput -Text "$stopNotice`n$status`n" -OwnerStop
Assert-ModelPilotDriverOutput -Text "$stopNotice`r`n$status`r`n" -OwnerStop
foreach ($stop in $true,$false) {
    $wrong = if ($stop) { $notice } else { $stopNotice }
    try { Assert-ModelPilotDriverOutput -Text "$wrong`n$status`n" -OwnerStop:$stop }
    catch {
        if ($_.Exception.Message -cne 'pilot-copy-stream') { throw }
        continue
    }
    throw 'Wrong scenario notice accepted'
}

$stopLine = $launcherLine.Replace('"normal":true','"normal":false').Replace('"failure":0','"failure":6')
$stopLine = $stopLine.Replace('"nodeExitCode":0','"nodeExitCode":42').Replace('OWNER','')
$stopLine = $stopLine.Replace('"terminationRequested":false','"terminationRequested":true')
$stopLine = $stopLine.Replace('"terminationSucceeded":false','"terminationSucceeded":true')
function New-StopOutput([string]$Line) {
    return [pscustomobject]@{
        application=[pscustomobject]@{ownerStop=$true;originalJobEmpty=$true}
        nativeReceipt=(ConvertFrom-Json -InputObject $Line)
        stdoutHex=(ConvertTo-PilotTestHex ($readyLine + $Line))
    }
}
$trial = New-StopOutput $stopLine
Assert-ModelPilotOutput -Run $trial -OwnerStop
Assert-PilotOutputRejected $trial
Assert-PilotOutputRejected (New-PilotTestRun) -OwnerStop
foreach ($bad in @(
    $stopLine.Replace('"normal":false','"normal":true'),
    $stopLine.Replace('"failure":6','"failure":5'),
    $stopLine.Replace('"nodeExitCode":42','"nodeExitCode":1'),
    $stopLine.Replace('"terminationRequested":true','"terminationRequested":false'),
    $stopLine.Replace('"terminationSucceeded":true','"terminationSucceeded":false'),
    $stopLine.Replace('"totalProcesses":15','"totalProcesses":16'),
    $stopLine.Replace('"stdoutHex":""','"stdoutHex":"00"'),
    $stopLine.Replace('"stderrHex":""','"stderrHex":"00"')
)) {
    Assert-PilotOutputRejected (New-StopOutput $bad) -OwnerStop
}
$trial = New-StopOutput $stopLine
$trial.application | Add-Member -NotePropertyName extra -NotePropertyValue 0
Assert-PilotOutputRejected $trial -OwnerStop
$trial = New-StopOutput $stopLine
$trial.stdoutHex = ConvertTo-PilotTestHex ($readyLine + $stopLine.Replace('"failure":6','"failure":6,"failure":6'))
Assert-PilotOutputRejected $trial -OwnerStop

$pendingStatus = '{"passed":true,"stage":null,"nativeStage":"session-remove","nativeCode":32}'
$pendingText = "$stopNotice`n$pendingStatus`n"
Assert-ModelPilotDriverOutput -Text $pendingText -OwnerStop -RetryPending
Assert-ModelPilotDriverOutput -Text "$stopNotice`r`n$pendingStatus`r`n" -OwnerStop -RetryPending
foreach ($options in @(
    @{Text=$pendingText;OwnerStop=$true},
    @{Text=$pendingText;RetryPending=$true},
    @{Text="$cudaNotice`n$status`n";CudaStop=$true},
    @{Text="$cudaNotice`n$status`n";OwnerStop=$true},
    @{Text="$stopNotice`n$status`n";OwnerStop=$true;CudaStop=$true},
    @{Text="$cudaNotice`n$pendingStatus`n";OwnerStop=$true;RetryPending=$true;CudaStop=$true},
    @{Text="$notice`n$status`n";RetryPending=$true},
    @{Text="$stopNotice`n$status`n";OwnerStop=$true;RetryPending=$true},
    @{Text="$notice`n$pendingStatus`n";OwnerStop=$true;RetryPending=$true},
    @{Text=$pendingText.Replace('session-remove','session-close');OwnerStop=$true;RetryPending=$true},
    @{Text=$pendingText.Replace('32','0');OwnerStop=$true;RetryPending=$true}
)) {
    try { Assert-ModelPilotDriverOutput @options }
    catch {
        if ($_.Exception.Message -cne 'pilot-copy-stream') { throw }
        continue
    }
    throw 'Unexpected pending Stop driver output accepted'
}

$pendingLine = $stopLine.Replace('"nativeStageHex":"","nativeCode":0',
    '"nativeStageHex":"73657373696f6e2d72656d6f7665","nativeCode":32')
$trial = New-StopOutput $pendingLine
Assert-ModelPilotOutput -Run $trial -OwnerStop -RetryPending
Assert-PilotOutputRejected $trial -OwnerStop
Assert-PilotOutputRejected $trial -RetryPending
Assert-PilotOutputRejected (New-PilotTestRun) -RetryPending
foreach ($bad in @(
    $stopLine,
    $pendingLine.Replace('73657373696f6e2d72656d6f7665',''),
    $pendingLine.Replace('"nativeCode":32','"nativeCode":0'),
    $pendingLine.Replace('"terminationSucceeded":true','"terminationSucceeded":false'),
    $pendingLine.Replace('"failure":6','"failure":5')
)) {
    Assert-PilotOutputRejected (New-StopOutput $bad) -OwnerStop -RetryPending
}
$trial.stdoutHex = ConvertTo-PilotTestHex ($readyLine + $stopLine)
Assert-PilotOutputRejected $trial -OwnerStop -RetryPending

# Independent literals above keep both levels of stdout consistent even
# when changing the process count. The first run uses the ordinary notice.
function New-McpOutput([int]$Processes) {
    $launcherLine = $launcherLine.Replace('"totalProcesses":15', '"totalProcesses":' + $Processes)
    $run = New-PilotTestRun
    $run | Add-Member -NotePropertyMembers @{
        scope='packaged-saved-first'; savedChoice='isolated-cuda'; savedMcpSession=$true
        offlineGuest=@{scenario='mcp-session'}; firstStderrMs=$null; stderrHex=''
        mcpPeer=@{stdoutEof=$true;stderrEof=$true;stderrBytes=0}
    }
    return $run
}

$trial = New-McpOutput 39
if ($trial.nativeReceipt.totalProcesses -ne 39 -or
    $null -ne (Assert-ModelPilotOutput -Run $trial -McpSession)) { throw 'Unexpected MCP output' }
Assert-ModelPilotDriverOutput -Text "$notice`n$status`n"
Assert-ModelPilotOutput -Run (New-McpOutput 22) -McpSession
Assert-PilotOutputRejected (New-McpOutput 40) -McpSession
Assert-PilotOutputRejected (New-McpOutput 0) -McpSession
Assert-PilotOutputRejected (New-McpOutput 15)
Assert-PilotOutputRejected (New-PilotTestRun) -McpSession
Assert-PilotOutputRejected (New-StopOutput $stopLine) -McpSession -OwnerStop
Assert-PilotOutputRejected (New-StopOutput $pendingLine) -McpSession -OwnerStop -RetryPending
Assert-PilotOutputRejected $trial -McpSession -RetryPending
foreach ($change in @(
    { $trial.scope = 'packaged-saved-reopen' }, { $trial.savedChoice = 'isolated-cpu' },
    { $trial.offlineGuest.scenario = 'same-isolated-retry' }, { $trial.savedMcpSession = 'true' },
    { $trial | Add-Member -NotePropertyName savedInference -NotePropertyValue $false },
    { $trial.PSObject.Properties.Remove('mcpPeer') }, { $trial.mcpPeer.stdoutEof = $false },
    { $trial.mcpPeer.stderrEof = $false }, { $trial.mcpPeer.stderrBytes = '0' },
    { $trial.firstStderrMs = 0 }, { $trial.stderrHex = '00' }, { $trial.nativeReceipt.stderrHex = '00' },
    { $trial.nativeReceipt.stdoutHex += '00' }, { $trial.stdoutHex = (New-McpOutput 38).stdoutHex },
    { $trial.application.stdoutBytes++ }, { $trial.application.stderrBytes++ },
    { $trial.application.close.code = 1 }, { $trial.nativeReceipt.activeProcesses = 1 }
)) {
    $trial = New-McpOutput 39
    & $change
    Assert-PilotOutputRejected $trial -McpSession
}
$launcherLine = $launcherLine.Replace('"totalProcesses":15','"totalProcesses":22')
Assert-PilotOutputRejected (New-PilotTestRun)
