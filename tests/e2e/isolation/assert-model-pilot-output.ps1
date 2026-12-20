# The offline retry runner emits one readiness notice and its final status.
function Assert-ModelPilotDriverOutput {
    param([object]$Text)
    if ($Text -isnot [string] -or $Text.Length -gt 256) { throw 'pilot-copy-stream' }
    $ready = '{"progress":"native-launcher-ready","action":"Close the ordinary application window after it becomes visible."}'
    $done = '{"passed":true,"stage":null,"nativeStage":null,"nativeCode":0}'
    foreach ($newline in "`n","`r`n") {
        if ([string]::Equals($Text, $ready + $newline + $done + $newline, [StringComparison]::Ordinal)) { return }
    }
    throw 'pilot-copy-stream'
}

# OfflineRetry only. Compare the original bytes, not a second parse that could
# discard duplicate names. The caller separately verifies the launcher's pin.
function Assert-ModelPilotOutput {
    [CmdletBinding(PositionalBinding=$false)]
    param([object]$Run)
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
        Assert-OutputNumber $app.stdoutBytes 0 65536
        Assert-OutputNumber $app.stderrBytes 0 65536
        Assert-OutputNumber $native.totalProcesses 1 21
        Assert-OutputNumber $native.peakCommitBytes 1 1610612735
        $owner = [ordered]@{
            type='packaged-electron-owner'; protocol=1; spawned=$true; admitted=$true
            ready=$true; disconnected=$true; stdoutEof=$true; stderrEof=$true
            stdoutBytes=$app.stdoutBytes; stderrBytes=$app.stderrBytes
            exit=[ordered]@{code=0; signal=$null}; close=[ordered]@{code=0; signal=$null}
            forced=$false; stage=$null
        }
        Assert-OutputRecord $app $owner
        Assert-OutputBytes $native.stdoutHex '' $owner
        $receipt = [ordered]@{
            type='desktop-launcher-receipt'; protocol=1; complete=$true; normal=$true
            failure=0; creation=3; nodeSignaled=$true; nodeExitCode=0; activeProcesses=0
            stdoutEof=$true; stderrEof=$true; ownerReaderStopped=$true; writerStopped=$true
            watchdogStopped=$true; terminationRequested=$false; terminationSucceeded=$false
            totalProcesses=$native.totalProcesses; peakCommitBytes=$native.peakCommitBytes
            jobCommitLimit=2147483648L; imageLinks=1; imageSha256=$native.imageSha256
            nativeStageHex=''; nativeCode=0; stdoutHex=$native.stdoutHex; stderrHex=''
        }
        Assert-OutputRecord $native $receipt
        $ready = '{"type":"desktop-launcher-ready","protocol":1}' + "`n"
        Assert-OutputBytes $Run.stdoutHex $ready $receipt
    } catch { throw 'pilot-copy-output' }
}
