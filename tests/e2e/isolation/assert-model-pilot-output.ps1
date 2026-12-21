# The offline retry runner emits one readiness notice and its final status.
function Assert-ModelPilotDriverOutput {
    param([object]$Text, [switch]$OwnerStop, [switch]$RetryPending, [switch]$CudaStop)
    if (($RetryPending -or $CudaStop) -and (!$OwnerStop -or ($RetryPending -and $CudaStop))) {
        throw 'pilot-copy-stream'
    }
    if ($Text -isnot [string] -or $Text.Length -gt 256) { throw 'pilot-copy-stream' }
    $ready = '{"progress":"native-launcher-ready","action":"Close the ordinary application window after it becomes visible."}'
    if ($OwnerStop) {
        $ready = '{"progress":"native-launcher-ready","action":"Wait for the guest UI driver to confirm CPU inference. Do not close the window."}'
        if ($CudaStop) { $ready = $ready.Replace('CPU inference', 'CUDA inference') }
    }
    $done = '{"passed":true,"stage":null,"nativeStage":null,"nativeCode":0}'
    if ($RetryPending) { $done = '{"passed":true,"stage":null,"nativeStage":"session-remove","nativeCode":32}' }
    foreach ($newline in "`n","`r`n") {
        if ([string]::Equals($Text, $ready + $newline + $done + $newline, [StringComparison]::Ordinal)) { return }
    }
    throw 'pilot-copy-stream'
}

# OfflineRetry only. Compare the original bytes, not a second parse that could
# discard duplicate names. The caller separately verifies the launcher's pin.
function Assert-ModelPilotOutput {
    [CmdletBinding(PositionalBinding=$false)]
    param([object]$Run, [switch]$OwnerStop, [switch]$RetryPending, [switch]$McpSession)
    if (($RetryPending -and !$OwnerStop) -or ($McpSession -and $OwnerStop)) { throw 'pilot-copy-output' }
    Set-StrictMode -Version Latest
    $ErrorActionPreference = 'Stop'

    function Assert-OutputNumber($Value, $Minimum, $Maximum) {
        if (($Value -isnot [int] -and $Value -isnot [long]) -or
            $Value -lt $Minimum -or $Value -gt $Maximum) { throw 'pilot-copy-output' }
    }

    function Assert-OutputKeys($Actual, $Keys, $Exact) {
        if ($Actual -is [Collections.IDictionary]) {
            $names = @($Actual.psbase.Keys)
        } elseif ($Actual -is [System.Management.Automation.PSCustomObject]) {
            $names = @($Actual.PSObject.Properties.Name)
        } else { throw 'pilot-copy-output' }
        if ($Exact -and $names.Count -ne $Keys.Count) { throw 'pilot-copy-output' }
        foreach ($name in $Keys) {
            if ([Array]::IndexOf($names, $name) -lt 0) { throw 'pilot-copy-output' }
        }
    }

    function Assert-OutputRecord($Actual, $Expected) {
        Assert-OutputKeys $Actual $Expected.Keys $true
        foreach ($name in $Expected.Keys) {
            $value = $Actual.$name
            $wanted = $Expected[$name]
            if ($wanted -is [Collections.IDictionary]) {
                Assert-OutputRecord $value $wanted
            } elseif ($wanted -is [int] -or $wanted -is [long]) {
                Assert-OutputNumber $value $wanted $wanted
            } elseif (![object]::Equals($value, $wanted)) { throw 'pilot-copy-output' }
        }
    }

    function Assert-OutputBytes($Hex, $Prefix, $Record) {
        $json = ConvertTo-Json -InputObject $Record -Depth 4 -Compress
        $bytes = [Text.Encoding]::ASCII.GetBytes($Prefix + $json + "`n")
        $expected = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
        if (![object]::Equals($Hex, $expected)) { throw 'pilot-copy-output' }
    }

    try {
        Assert-OutputKeys $Run @('application','nativeReceipt','stdoutHex') $false
        $app = $Run.application
        $native = $Run.nativeReceipt
        if ($Run.stdoutHex -isnot [string] -or $Run.stdoutHex.Length -gt 81920 -or
            $native.stdoutHex -isnot [string] -or $native.stdoutHex.Length -gt 16384 -or
            $native.imageSha256 -isnot [string] -or $native.imageSha256 -cnotmatch '\A[a-f0-9]{64}\z') {
            throw 'pilot-copy-output'
        }
        # Only the explicitly selected first guest MCP run has a ceiling of 40.
        # Assert-ModelPilotClosed binds its full peer proof to the original run.
        $names = if ($Run -is [Collections.IDictionary]) { $Run.psbase.Keys } else { $Run.PSObject.Properties.Name }
        if ($McpSession) {
            Assert-OutputKeys $Run @('scope','savedChoice','offlineGuest','savedMcpSession','mcpPeer','firstStderrMs','stderrHex') $false
            Assert-OutputKeys $Run.offlineGuest @('scenario') $false
            Assert-OutputKeys $Run.mcpPeer @('stdoutEof','stderrEof','stderrBytes') $false
            if (![object]::Equals($Run.scope, 'packaged-saved-first') -or
                ![object]::Equals($Run.savedChoice, 'isolated-cuda') -or
                ![object]::Equals($Run.offlineGuest.scenario, 'mcp-session') -or
                ![object]::Equals($Run.savedMcpSession, $true) -or
                $names -contains 'savedInference' -or $names -contains 'savedInferenceRetry' -or
                ![object]::Equals($Run.mcpPeer.stdoutEof, $true) -or ![object]::Equals($Run.mcpPeer.stderrEof, $true) -or
                $null -ne $Run.firstStderrMs -or ![object]::Equals($Run.stderrHex, '')) { throw 'pilot-copy-output' }
            Assert-OutputNumber $Run.mcpPeer.stderrBytes 0 0
        } elseif ($names -contains 'savedMcpSession' -or $names -contains 'mcpPeer') { throw 'pilot-copy-output' }
        $maxProcesses = if ($McpSession) { 39 } elseif ($OwnerStop) { 15 } else { 21 }
        Assert-OutputNumber $native.totalProcesses 1 $maxProcesses
        Assert-OutputNumber $native.peakCommitBytes 1 1610612735
        if ($OwnerStop) {
            Assert-OutputRecord $app @{ownerStop=$true; originalJobEmpty=$true}
            if ($native.stdoutHex.Length -ne 0) { throw 'pilot-copy-output' }
        } else {
            Assert-OutputNumber $app.stdoutBytes 0 65536
            Assert-OutputNumber $app.stderrBytes 0 65536
            $owner = [ordered]@{
                type='packaged-electron-owner'; protocol=1; spawned=$true; admitted=$true
                ready=$true; disconnected=$true; stdoutEof=$true; stderrEof=$true
                stdoutBytes=$app.stdoutBytes; stderrBytes=$app.stderrBytes
                exit=[ordered]@{code=0; signal=$null}; close=[ordered]@{code=0; signal=$null}
                forced=$false; stage=$null
            }
            Assert-OutputRecord $app $owner
            Assert-OutputBytes $native.stdoutHex '' $owner
        }
        $receipt = [ordered]@{
            type='desktop-launcher-receipt'; protocol=1; complete=$true; normal=$true
            failure=0; creation=3; nodeSignaled=$true; nodeExitCode=0; activeProcesses=0
            stdoutEof=$true; stderrEof=$true; ownerReaderStopped=$true; writerStopped=$true
            watchdogStopped=$true; terminationRequested=$false; terminationSucceeded=$false
            totalProcesses=$native.totalProcesses; peakCommitBytes=$native.peakCommitBytes
            jobCommitLimit=2147483648L; imageLinks=1; imageSha256=$native.imageSha256
            nativeStageHex=''; nativeCode=0; stdoutHex=$native.stdoutHex; stderrHex=''
        }
        if ($OwnerStop) {
            $receipt.normal = $false
            $receipt.failure = 6
            $receipt.nodeExitCode = 42
            $receipt.terminationRequested = $true
            $receipt.terminationSucceeded = $true
            if ($RetryPending) {
                $receipt.nativeStageHex = '73657373696f6e2d72656d6f7665'
                $receipt.nativeCode = 32
            }
        }
        Assert-OutputRecord $native $receipt
        $ready = '{"type":"desktop-launcher-ready","protocol":1}' + "`n"
        Assert-OutputBytes $Run.stdoutHex $ready $receipt
    } catch { throw 'pilot-copy-output' }
}
