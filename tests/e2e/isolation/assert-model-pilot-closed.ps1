# Closure evidence only. No deletion authority and no change to the UI result.
# The driver supplies independent pins and observations from its original handles.
function Assert-ModelPilotClosed {
    [CmdletBinding(DefaultParameterSetName='Legacy', PositionalBinding=$false)]
    param(
        [Parameter(Position=0)][object[]]$Cases,
        [Parameter(Position=1)][object[]]$Started,
        [Parameter(Position=2)][string]$Mode,
        [Parameter(Position=3)][string]$Manifest,
        [Parameter(Position=4)][string]$Launcher,
        [Parameter(Position=5)][string]$Catalog,
        [Parameter(ParameterSetName='Legacy', Position=6)][string]$Source,
        [Parameter(ParameterSetName='OfflineRetry')][string]$SourceApproval,
        [Parameter(ParameterSetName='OfflineRetry')][string]$AppPayload,
        [Parameter(ParameterSetName='OfflineRetry')][string]$Attempt,
        [Parameter(ParameterSetName='OfflineRetry')][string]$GuestLeaf,
        [Parameter(ParameterSetName='OfflineRetry')][string]$Entry,
        [Parameter(ParameterSetName='OfflineRetry')][string]$Sdk,
        [Parameter(ParameterSetName='OfflineRetry')][object]$WeatherPin,
        [Parameter(ParameterSetName='OfflineRetry')][object]$ModelPin,
        [Parameter(ParameterSetName='OfflineRetry')][switch]$BeforeCpuReopen,
        [Parameter(ParameterSetName='OfflineRetry')][switch]$BeforeCudaReopen
    )
    Set-StrictMode -Version Latest
    function Assert-ExactField($Value, $Expected) {
        if ($Expected -is [int]) {
            if (($Value -is [int] -or $Value -is [long]) -and $Value -eq $Expected) { return }
        } elseif ([object]::Equals($Value, $Expected)) { return }
        throw 'pilot-copy-receipt'
    }

    function Assert-Count($Value, $Minimum, $Maximum) {
        if (($Value -isnot [int] -and $Value -isnot [long]) -or $Value -lt $Minimum -or
            $Value -gt $Maximum) { throw 'pilot-copy-range' }
    }

    $offline = $PSCmdlet.ParameterSetName -ceq 'OfflineRetry'
    $startClose = $offline -and $Mode -ceq 'isolated-start-close'
    $cpuReopen = $offline -and $Mode -ceq 'isolated-cpu-reopen'
    $cudaReopen = $offline -and $Mode -ceq 'isolated-cpu-cuda-reopen'
    $reopen = $cpuReopen -or $cudaReopen
    $cpuRetry = $reopen -or ($offline -and $Mode -ceq 'isolated-cpu-retry')
    $cpuFirst = $startClose -or $cpuRetry
    if (($PSBoundParameters.ContainsKey('BeforeCpuReopen') -and !$cpuReopen) -or
        ($PSBoundParameters.ContainsKey('BeforeCudaReopen') -and !$cudaReopen)) { throw 'pilot-copy-scope' }
    # The intermediate check covers only first. Final closure requires both receipts.
    $expectedCount = if ($reopen -and !$BeforeCpuReopen -and !$BeforeCudaReopen) { 2 } else { 1 }
    $pins = @($Manifest, $Launcher, $Catalog)
    if ($offline) {
        # Check completeness here instead of prompting for missing parameters.
        foreach ($name in 'SourceApproval','AppPayload','Attempt','GuestLeaf','Entry','Sdk','WeatherPin','ModelPin') {
            if (!$PSBoundParameters.ContainsKey($name)) { throw 'pilot-copy-binding' }
        }
        if ((!$cpuFirst -and $Mode -cne 'same-isolated-retry') -or
            $Attempt -cnotmatch '\A[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\z' -or
            $GuestLeaf -cnotmatch '\Adesktop-app-[a-f0-9]{32}\z' -or
            $ModelPin.path -isnot [string] -or $ModelPin.path -cnotmatch '\Amodel/[a-zA-Z0-9_-]+\.gguf\z') {
            throw 'pilot-copy-binding'
        }
        Assert-Count $ModelPin.bytes 1 ([long]::MaxValue)
        Assert-Count $WeatherPin.bytes 1 ([long]::MaxValue)
        $pins += @($SourceApproval, $AppPayload, $Entry, $Sdk, $WeatherPin.sha256, $ModelPin.sha256)
    } else {
        $pins += $Source
    }
    foreach ($pin in $pins) {
        if ($pin -isnot [string] -or $pin -cnotmatch '\A[a-f0-9]{64}\z') { throw 'pilot-copy-digest' }
    }
    if ((!$cpuFirst -and $Mode -cnotin @('ordinary-cpu','ordinary-cuda','same-isolated-retry','owner-reopen')) -or
        $null -eq $Started -or $null -eq $Cases -or $Cases.Length -notin @(1,2) -or
        ($cpuFirst -and $Cases.Length -ne $expectedCount) -or
        $Cases.Length -ne $Started.Length) { throw 'pilot-copy-attempts' }
    # Both receipts report the saved preference, including the first CPU run.
    $choice = if ($cpuFirst -and !$cudaReopen) { 'isolated-cpu' } elseif ($Mode -clike 'ordinary-*') { $Mode } else { 'isolated-cuda' }
    for ($i = 0; $i -lt $Started.Length; $i++) {
        $start = $Started[$i]
        $case = $Cases[$i]
        $label = @('first','reopen')[$i]
        Assert-ExactField $start.label $label
        Assert-ExactField $case.label $label
        Assert-ExactField $start.closed $true
        if ($start.pid -isnot [int] -or $start.pid -le 0 -or
            $start.exit -isnot [int] -or $start.exit -notin @(0,1)) { throw 'pilot-copy-process' }
        Assert-ExactField $case.runnerPid $start.pid
        Assert-ExactField $case.exit $start.exit

        $run = $case.runner
        $scope = if ($Mode -ceq 'owner-reopen') {
            @('packaged-saved-owner-eof','packaged-saved-after-owner-eof')[$i]
        } else { 'packaged-saved-' + $label }
        Assert-ExactField $run.schema 1
        Assert-ExactField $run.scope $scope
        Assert-ExactField $run.savedChoice $choice
        Assert-ExactField $run.buildManifestSha256 $Manifest
        Assert-ExactField $run.launcherSha256 $Launcher
        Assert-ExactField $run.packagePinsSha256 $Catalog
        $names = if ($run -is [Collections.IDictionary]) { $run.Keys } else { $run.PSObject.Properties.Name }
        if ($offline) {
            foreach ($unexpected in 'sourceManifestSha256','ownerEofRequestedMs','ownerInputFinishedMs',
                     'ownerStopRequestedMs','savedMcpSession','mcpPeer','weatherIntentMs','weatherReceiptMs','weatherConfirmedMs') {
                if ($names -contains $unexpected) { throw 'pilot-copy-scope' }
            }
            Assert-ExactField $start.forced $false
            Assert-ExactField $start.exit 0
            Assert-ExactField $run.sourceApprovalSha256 $SourceApproval
            Assert-ExactField $run.appPayloadSha256 $AppPayload
            $binding = $run.offlineGuest
            $expected = @{
                attempt=$Attempt; scenario=$Mode; leaf=$GuestLeaf; manifest=$Manifest
                launcher=$Launcher; packagePins=$Catalog; entry=$Entry; weather=$WeatherPin.sha256; sdk=$Sdk
            }
            $keys = if ($binding -is [Collections.IDictionary]) { $binding.Keys } else { $binding.PSObject.Properties.Name }
            if (@($keys).Count -ne $expected.Count) { throw 'pilot-copy-guest' }
            foreach ($name in $expected.Keys) {
                if ($keys -cnotcontains $name) { throw 'pilot-copy-guest' }
                Assert-ExactField $binding.$name $expected[$name]
            }
            Assert-ExactField $run.weatherPin.sha256 $WeatherPin.sha256
            Assert-ExactField $run.weatherPin.bytes $WeatherPin.bytes
            foreach ($name in 'path','bytes','sha256') {
                Assert-ExactField $run.modelPin.$name $ModelPin.$name
            }
            Assert-ExactField $run.operatorConfirmed $true
            if ($cpuFirst) {
                # Only the selected scenario. A false or null feature flag still
                # belongs to a different receipt shape.
                $allowed = @(
                    'schema','scope','offlineGuest','modelPin','savedChoice','operatorConfirmed','startedAt',
                    'buildManifestSha256','launcherSha256','packagePinsSha256','weatherPin',
                    'sourceApprovalSha256','appPayloadSha256','spawnedMs','firstStdoutMs','firstStderrMs',
                    'readyMs','nativeReceiptMs','firstFailure','frames','exit','close','stdoutEof','stderrEof',
                    'forced','killReturned','cleanupUnknown','jobCleanup','passed','application','data',
                    'stdoutHex','stderrHex','nativeReceipt','nativeFailure'
                )
                if ($cpuRetry) { $allowed += @('savedInference','savedInferenceRetry') }
                foreach ($name in $names) {
                    if ($name -cnotin $allowed) { throw 'pilot-copy-scope' }
                }
            }
            if (!$startClose) {
                Assert-ExactField $run.savedInference $true
                Assert-ExactField $run.savedInferenceRetry $true
            }
            Assert-ExactField $run.firstFailure $null
            Assert-ExactField $run.killReturned $null
            Assert-ExactField $run.firstStderrMs $null
            Assert-ExactField $run.stderrHex ''
            # Only the initial release and acknowledged heartbeats are allowed.
            # The stop operation is not an ordinary close, even after a UI error.
            Assert-Count $run.close.ms 0 309999
            Assert-Count $run.exit.ms 0 $run.close.ms
            $last = 0
            foreach ($name in 'spawnedMs','firstStdoutMs','readyMs','nativeReceiptMs') {
                Assert-Count $run.$name $last $run.close.ms
                $last = $run.$name
            }
            if ($run.frames -isnot [array]) { throw 'pilot-copy-frames' }
            Assert-Count $run.frames.Length 1 64
            $last = $run.readyMs
            $operation = 1
            for ($n = 0; $n -lt $run.frames.Length; $n++) {
                $frame = $run.frames[$n]
                Assert-ExactField $frame.sequence ($n + 1)
                Assert-ExactField $frame.operation $operation
                Assert-ExactField $frame.succeeded $true
                Assert-Count $frame.sentMs $last $run.nativeReceiptMs
                Assert-Count $frame.callbackMs $frame.sentMs $run.close.ms
                $last = $frame.sentMs
                $operation = 2
            }
            Assert-ExactField $run.data.backendPhase 'CLEAN'
            $clean = @('backendSessionsEmpty','mcpRootAbsent','browserProfileRemoved')
            if ($startClose) { $clean += 'modelStageAbsent' } else { $clean += 'modelWorkEmpty' }
            if ($cpuFirst) {
                $clean += 'observingEmpty'
                $data = $run.data
                $fields = if ($data -is [Collections.IDictionary]) { $data.Keys } else { $data.PSObject.Properties.Name }
                if (@($fields).Count -ne ($clean.Count + 1)) { throw 'pilot-copy-data' }
                foreach ($name in ($clean + 'backendPhase')) {
                    if ($fields -cnotcontains $name) { throw 'pilot-copy-data' }
                }
            }
            foreach ($name in $clean) {
                Assert-ExactField $run.data.$name $true
            }
            if ($null -ne $case.remaining -and
                ($case.remaining -isnot [array] -or $case.remaining.Length -ne 0)) { throw 'pilot-copy-residual' }
            $app = $run.application
            Assert-ExactField $app.type 'packaged-electron-owner'
            Assert-ExactField $app.protocol 1
            foreach ($name in 'spawned','admitted','ready','disconnected','stdoutEof','stderrEof') {
                Assert-ExactField $app.$name $true
            }
            Assert-ExactField $app.forced $false
            Assert-ExactField $app.stage $null
            foreach ($event in ($app.exit, $app.close)) {
                Assert-ExactField $event.signal $null
                Assert-ExactField $event.code 0
            }
            Assert-Count $app.stdoutBytes 0 65536
            Assert-Count $app.stderrBytes 0 65536
            Assert-ExactField $run.nativeReceipt.imageLinks 1
            Assert-ExactField $run.nativeReceipt.stderrHex ''
            Assert-ExactField $run.nativeReceipt.jobCommitLimit 2147483648L
            # validateNative requires totalProcesses strictly below the Job limit.
            $processLimit = if ($startClose) { 16 } else { 22 }
            Assert-Count $run.nativeReceipt.totalProcesses 1 ($processLimit - 1)
            Assert-Count $run.nativeReceipt.peakCommitBytes 1 1610612735
        } else {
            if ($names -contains 'sourceApprovalSha256' -or $names -contains 'appPayloadSha256' -or
                $names -contains 'offlineGuest') { throw 'pilot-copy-mixed' }
            Assert-ExactField $run.sourceManifestSha256 $Source
        }
        Assert-ExactField $run.passed ($start.exit -eq 0)
        Assert-ExactField $run.jobCleanup 'empty-observed'
        Assert-ExactField $run.forced $false
        Assert-ExactField $run.cleanupUnknown $false
        Assert-ExactField $run.nativeFailure.stage $null
        Assert-ExactField $run.nativeFailure.code 0

        $receipt = $run.nativeReceipt
        Assert-ExactField $receipt.type 'desktop-launcher-receipt'
        Assert-ExactField $receipt.protocol 1
        Assert-ExactField $receipt.imageSha256 $Launcher
        Assert-ExactField $receipt.creation 3
        Assert-ExactField $receipt.nativeStageHex ''
        Assert-ExactField $receipt.nativeCode 0
        Assert-ExactField $receipt.activeProcesses 0
        Assert-ExactField $receipt.terminationRequested $false
        Assert-ExactField $receipt.terminationSucceeded $false
        foreach ($field in 'complete','nodeSignaled','ownerReaderStopped','writerStopped','watchdogStopped') {
            Assert-ExactField $receipt.$field $true
        }
        foreach ($record in ($run, $receipt)) {
            Assert-ExactField $record.stdoutEof $true
            Assert-ExactField $record.stderrEof $true
        }
        # Distinguish an intentional owner EOF from an application failure.
        # Only the latter may have an unsuccessful driver result here.
        $failure = if ($Mode -ceq 'owner-reopen' -and !$i) {
                       Assert-ExactField $start.exit 0
                       5
                   }
                   elseif ($start.exit -eq 1) { 9 } else { 0 }
        $code = [int]($failure -ne 0)
        Assert-ExactField $receipt.failure $failure
        Assert-ExactField $receipt.normal ($failure -eq 0)
        Assert-ExactField $receipt.nodeExitCode $code
        foreach ($event in ($run.exit, $run.close)) {
            Assert-ExactField $event.signal $null
            Assert-ExactField $event.code $code
        }
    }
}
