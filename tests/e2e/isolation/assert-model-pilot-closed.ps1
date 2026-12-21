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
        [Parameter(ParameterSetName='OfflineRetry')][switch]$BeforeCudaReopen,
        [Parameter(ParameterSetName='OfflineRetry')][switch]$BeforeStopReopen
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

    function Assert-McpFields($Record, $ExpectedNames) {
        if ($Record -is [Collections.IDictionary]) {
            $fields = @($Record.psbase.Keys)
        } elseif ($Record -is [System.Management.Automation.PSCustomObject]) {
            $fields = @($Record.PSObject.Properties.Name)
        } else { throw 'pilot-copy-mcp' }
        if ($fields.Count -ne $ExpectedNames.Count) { throw 'pilot-copy-mcp' }
        foreach ($name in $ExpectedNames) {
            if ([Array]::IndexOf($fields, $name) -lt 0) { throw 'pilot-copy-mcp' }
        }
    }

    # verifyMcpThroughClose observes the same broker through the close marker,
    # natural exit and both EOFs. The UI driver separately observes the switch.
    function Assert-McpPeer($Peer) {
        Assert-McpFields $Peer @('toolsVerified','connectedBeforeClose','initialEngineVersion',
                                'observed','stdoutEof','stderrEof','stderrBytes','model')
        foreach ($name in 'toolsVerified','connectedBeforeClose','stdoutEof','stderrEof') {
            Assert-ExactField $Peer.$name $true
        }
        Assert-ExactField $Peer.initialEngineVersion $null
        Assert-ExactField $Peer.stderrBytes 0
        Assert-McpFields $Peer.observed @('code','signal')
        Assert-ExactField $Peer.observed.code 0
        Assert-ExactField $Peer.observed.signal $null

        $model = $Peer.model
        Assert-McpFields $model @('jobId','completed','modelId','computingObserved','cancelledJobId',
                                 'cancelledWhileRunning','engineVersionAfterCancellation','engineVersion')
        foreach ($id in $model.cancelledJobId,$model.jobId) {
            if ($id -isnot [string] -or $id -cnotmatch '\A[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}\z') {
                throw 'pilot-copy-mcp'
            }
        }
        # A fast second job may finish between two status polls.
        if ($model.jobId -ceq $model.cancelledJobId -or $model.computingObserved -isnot [bool]) {
            throw 'pilot-copy-mcp'
        }
        Assert-ExactField $model.cancelledWhileRunning $true
        Assert-ExactField $model.engineVersionAfterCancellation $null
        Assert-ExactField $model.completed $true
        Assert-ExactField $model.modelId 'qwen3-4b-q4-k-m'
        Assert-ExactField $model.engineVersion 'llama.cpp-v0.9.0-cpu'
    }

    $offline = $PSCmdlet.ParameterSetName -ceq 'OfflineRetry'
    $mcpSession = $offline -and $Mode -ceq 'mcp-session'
    $cudaStop = $offline -and $Mode -ceq 'forced-stop-cuda'
    $ownerStop = $offline -and $Mode -ceq 'forced-stop' -or $cudaStop
    # The saved preference is CUDA in both Stop cases. Only the caller's
    # scenario selects the active worker and its required evidence names.
    $stageField = if ($cudaStop) { 'originalCudaStage' } else { 'originalCpuStage' }
    $profileField = if ($cudaStop) { 'cudaProfileReceipt' } else { 'cpuProfileReceipt' }
    $startClose = $offline -and $Mode -ceq 'isolated-start-close'
    # One attempted CPU load, without a successful reply or retry. This
    # gate only proves closure. The independent startup sample is separate.
    $cpuStartup = $offline -and $Mode -ceq 'isolated-cpu-startup'
    $cpuReopen = $offline -and $Mode -ceq 'isolated-cpu-reopen'
    $cudaReopen = $offline -and $Mode -ceq 'isolated-cpu-cuda-reopen'
    $stopReopen = $offline -and $Mode -ceq 'forced-stop-reopen'
    $reopen = $cpuReopen -or $cudaReopen -or $stopReopen
    $cpuRetry = $reopen -or ($offline -and $Mode -ceq 'isolated-cpu-retry')
    $cpuFirst = $startClose -or $cpuStartup -or $cpuRetry
    $strictCase = $cpuFirst -or $ownerStop -or $mcpSession
    if (($PSBoundParameters.ContainsKey('BeforeCpuReopen') -and !$cpuReopen) -or
        ($PSBoundParameters.ContainsKey('BeforeCudaReopen') -and !$cudaReopen) -or
        ($PSBoundParameters.ContainsKey('BeforeStopReopen') -and !$stopReopen)) { throw 'pilot-copy-scope' }
    # The intermediate check covers only first. Final closure requires both receipts.
    $expectedCount = if ($reopen -and !$BeforeCpuReopen -and !$BeforeCudaReopen -and !$BeforeStopReopen) { 2 } else { 1 }
    $pins = @($Manifest, $Launcher, $Catalog)
    if ($offline) {
        # Check completeness here instead of prompting for missing parameters.
        foreach ($name in 'SourceApproval','AppPayload','Attempt','GuestLeaf','Entry','Sdk','WeatherPin','ModelPin') {
            if (!$PSBoundParameters.ContainsKey($name)) { throw 'pilot-copy-binding' }
        }
        if ((!$strictCase -and $Mode -cne 'same-isolated-retry') -or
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
    if ((!$strictCase -and $Mode -cnotin @('ordinary-cpu','ordinary-cuda','same-isolated-retry','owner-reopen')) -or
        $null -eq $Started -or $null -eq $Cases -or $Cases.Length -notin @(1,2) -or
        ($strictCase -and $Cases.Length -ne $expectedCount) -or
        $Cases.Length -ne $Started.Length) { throw 'pilot-copy-attempts' }
    # Both receipts report the saved preference, including the first CPU run.
    $choice = if ($cpuFirst -and !$cudaReopen -and !$stopReopen) { 'isolated-cpu' } elseif ($Mode -clike 'ordinary-*') { $Mode } else { 'isolated-cuda' }
    for ($i = 0; $i -lt $Started.Length; $i++) {
        # A pending Stop is evidence for only the first slot of this pair.
        $retryPending = $stopReopen -and $i -eq 0
        if ($stopReopen) { $ownerStop = $retryPending }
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
        } elseif ($cudaStop) { 'packaged-saved-forced-stop-cuda' }
        elseif ($ownerStop) { 'packaged-saved-forced-stop' } else { 'packaged-saved-' + $label }
        Assert-ExactField $run.schema 1
        Assert-ExactField $run.scope $scope
        Assert-ExactField $run.savedChoice $choice
        Assert-ExactField $run.buildManifestSha256 $Manifest
        Assert-ExactField $run.launcherSha256 $Launcher
        Assert-ExactField $run.packagePinsSha256 $Catalog
        $names = if ($run -is [Collections.IDictionary]) { $run.Keys } else { $run.PSObject.Properties.Name }
        if (!$mcpSession -and ($names -contains 'savedMcpSession' -or $names -contains 'mcpPeer')) {
            throw 'pilot-copy-scope'
        }
        if ($offline) {
            if (!$ownerStop -and $names -contains 'ownerStopRequestedMs') { throw 'pilot-copy-scope' }
            foreach ($unexpected in 'sourceManifestSha256','ownerEofRequestedMs','ownerInputFinishedMs',
                     'weatherIntentMs','weatherReceiptMs','weatherConfirmedMs') {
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
            if ($strictCase) {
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
                if ($cpuRetry -and !$ownerStop) { $allowed += @('savedInference','savedInferenceRetry') }
                if ($mcpSession) {
                    $allowed += @('savedMcpSession','mcpPeer')
                    Assert-McpFields $run $allowed
                    Assert-McpFields $run.modelPin @('path','bytes','sha256')
                    Assert-McpFields $run.weatherPin @('bytes','sha256')
                    Assert-McpFields $run.nativeFailure @('stage','code')
                    Assert-McpFields $run.exit @('code','signal','ms')
                    Assert-McpFields $run.close @('code','signal','ms')
                    Assert-ExactField $run.savedMcpSession $true
                    Assert-McpPeer $run.mcpPeer
                }
                if ($ownerStop) {
                    $allowed += @('savedInference','ownerStopRequestedMs',$stageField,'residualState')
                    if (@($names).Count -ne $allowed.Count) { throw 'pilot-copy-scope' }
                }
                foreach ($name in $names) {
                    if ($name -cnotin $allowed) { throw 'pilot-copy-scope' }
                }
            }
            if (!$startClose -and !$cpuStartup -and !$mcpSession) {
                Assert-ExactField $run.savedInference $true
                if (!$ownerStop) { Assert-ExactField $run.savedInferenceRetry $true }
            }
            Assert-ExactField $run.firstFailure $null
            Assert-ExactField $run.killReturned $null
            Assert-ExactField $run.firstStderrMs $null
            Assert-ExactField $run.stderrHex ''
            # Only the explicit stop case ends with one acknowledged Stop.
            Assert-Count $run.close.ms 0 309999
            Assert-Count $run.exit.ms 0 $run.close.ms
            $last = 0
            foreach ($name in 'spawnedMs','firstStdoutMs','readyMs','nativeReceiptMs') {
                Assert-Count $run.$name $last $run.close.ms
                $last = $run.$name
            }
            if ($run.frames -isnot [array]) { throw 'pilot-copy-frames' }
            Assert-Count $run.frames.Length (1 + [int]$ownerStop) 64
            $last = $run.readyMs
            $operation = 1
            for ($n = 0; $n -lt $run.frames.Length; $n++) {
                $frame = $run.frames[$n]
                if ($mcpSession) { Assert-McpFields $frame @('sequence','operation','sentMs','callbackMs','succeeded') }
                if ($ownerStop -and $n -eq ($run.frames.Length - 1)) {
                    $operation = 3
                    Assert-Count $run.ownerStopRequestedMs $last $run.nativeReceiptMs
                    $last = $run.ownerStopRequestedMs
                }
                Assert-ExactField $frame.sequence ($n + 1)
                Assert-ExactField $frame.operation $operation
                Assert-ExactField $frame.succeeded $true
                Assert-Count $frame.sentMs $last $run.nativeReceiptMs
                Assert-Count $frame.callbackMs $frame.sentMs $run.close.ms
                $last = $frame.sentMs
                $operation = 2
            }
            $clean = @('backendSessionsEmpty','browserProfileRemoved')
            $extraFields = @('backendPhase')
            if ($mcpSession) {
                $clean += 'mcpReleaseFilesVerified'
                $extraFields += 'observingSha256'
                if ($run.data.observingSha256 -isnot [string] -or
                    $run.data.observingSha256 -cnotmatch '\A[a-f0-9]{64}\z') { throw 'pilot-copy-data' }
            } else { $clean += 'mcpRootAbsent' }
            if ($strictCase) {
                $data = $run.data
                $fields = if ($data -is [Collections.IDictionary]) { $data.psbase.Keys } else { $data.PSObject.Properties.Name }
            }
            if (!$retryPending) { Assert-ExactField $run.data.backendPhase 'CLEAN' }
            if ($ownerStop) {
                $clean += 'sessionLockRemoved'
                if ($fields -cnotcontains $profileField) { throw 'pilot-copy-data' }
                $extraFields += @('retainedModelStages',$profileField,'stageIdentity',
                    'backendSessionSha256','backendJournalSha256','backendOwnerSha256')
                $hashes = @($run.$stageField, $run.data.backendJournalSha256, $run.data.backendOwnerSha256)
                if ($retryPending) {
                    $clean = @('mcpRootAbsent','sessionLockRemoved','observingEmpty')
                    $extraFields += @('backendSessionsEmpty','browserProfileRemoved','backendProfile','backendProcess',
                                     'markerSha256','markerIdentity','stageSha256','stopSha256','browserIdentity')
                    Assert-ExactField $run.residualState 'retry-pending'
                    Assert-ExactField $case.remaining $null
                    Assert-ExactField $run.data.backendSessionsEmpty $false
                    Assert-ExactField $run.data.browserProfileRemoved $false
                    Assert-ExactField $run.data.backendPhase 'PROFILE_DELETED'
                    Assert-ExactField $run.data.backendProfile 'DELETED'
                    Assert-ExactField $run.data.backendProcess 'RECORDED'
                    Assert-ExactField $run.data.retainedModelStages 1
                    Assert-ExactField $run.data.cpuProfileReceipt 'recorded'
                    Assert-ExactField $run.data.stageIdentity $run.originalCpuStage
                    $hashes += @($run.data.backendSessionSha256, $run.data.markerSha256, $run.data.markerIdentity,
                                 $run.data.stageSha256, $run.data.stopSha256, $run.data.browserIdentity)
                } else {
                    Assert-ExactField $run.residualState 'no-retained-stage'
                    Assert-ExactField $run.data.retainedModelStages 0
                    Assert-ExactField $run.data.$profileField 'absent'
                    Assert-ExactField $run.data.stageIdentity $null
                    Assert-ExactField $run.data.backendSessionSha256 $null
                }
                foreach ($hash in $hashes) {
                    if ($hash -isnot [string] -or $hash -cnotmatch '\A[a-f0-9]{64}\z') { throw 'pilot-copy-data' }
                }
            } elseif ($startClose) { $clean += 'modelStageAbsent' } else { $clean += 'modelWorkEmpty' }
            if ($strictCase) {
                if ($cudaStop -or ($cpuFirst -and !$ownerStop)) { $clean += 'observingEmpty' }
                if (@($fields).Count -ne ($clean.Count + $extraFields.Count)) { throw 'pilot-copy-data' }
                foreach ($name in ($clean + $extraFields)) {
                    if ($fields -cnotcontains $name) { throw 'pilot-copy-data' }
                }
            }
            foreach ($name in $clean) {
                Assert-ExactField $run.data.$name $true
            }
            if ($null -ne $case.remaining -and
                ($case.remaining -isnot [array] -or $case.remaining.Length -ne 0)) { throw 'pilot-copy-residual' }
            $app = $run.application
            if ($ownerStop) {
                Assert-ExactField $app.ownerStop $true
                Assert-ExactField $app.originalJobEmpty $true
                Assert-ExactField $run.nativeReceipt.stdoutHex ''
            } else {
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
            }
            Assert-ExactField $run.nativeReceipt.imageLinks 1
            Assert-ExactField $run.nativeReceipt.stderrHex ''
            Assert-ExactField $run.nativeReceipt.jobCommitLimit 2147483648L
            # validateNative requires totalProcesses strictly below the Job limit.
            $processLimit = if ($mcpSession) { 40 } elseif ($startClose -or $cpuStartup -or $ownerStop) { 16 } else { 22 }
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
        if ($retryPending) {
            $failureFields = if ($run.nativeFailure -is [Collections.IDictionary]) {
                $run.nativeFailure.psbase.Keys
            } else { $run.nativeFailure.PSObject.Properties.Name }
            if (@($failureFields).Count -ne 2 -or $failureFields -cnotcontains 'stage' -or
                $failureFields -cnotcontains 'code') { throw 'pilot-copy-receipt' }
            Assert-ExactField $run.nativeFailure.stage 'session-remove'
            Assert-ExactField $run.nativeFailure.code 32
        } else {
            Assert-ExactField $run.nativeFailure.stage $null
            Assert-ExactField $run.nativeFailure.code 0
        }

        $receipt = $run.nativeReceipt
        Assert-ExactField $receipt.type 'desktop-launcher-receipt'
        Assert-ExactField $receipt.protocol 1
        Assert-ExactField $receipt.imageSha256 $Launcher
        Assert-ExactField $receipt.creation 3
        if ($retryPending) {
            Assert-ExactField $receipt.nativeStageHex '73657373696f6e2d72656d6f7665'
            Assert-ExactField $receipt.nativeCode 32
        } else {
            Assert-ExactField $receipt.nativeStageHex ''
            Assert-ExactField $receipt.nativeCode 0
        }
        Assert-ExactField $receipt.activeProcesses 0
        Assert-ExactField $receipt.terminationRequested $ownerStop
        Assert-ExactField $receipt.terminationSucceeded $ownerStop
        foreach ($field in 'complete','nodeSignaled','ownerReaderStopped','writerStopped','watchdogStopped') {
            Assert-ExactField $receipt.$field $true
        }
        foreach ($record in ($run, $receipt)) {
            Assert-ExactField $record.stdoutEof $true
            Assert-ExactField $record.stderrEof $true
        }
        # Distinguish an intentional owner EOF from an application failure.
        # Only the latter may have an unsuccessful driver result here.
        $failure = if ($ownerStop) { 6 }
                   elseif ($Mode -ceq 'owner-reopen' -and !$i) {
                       Assert-ExactField $start.exit 0
                       5
                   }
                   elseif ($start.exit -eq 1) { 9 } else { 0 }
        $code = [int]($failure -ne 0)
        Assert-ExactField $receipt.failure $failure
        Assert-ExactField $receipt.normal ($failure -eq 0)
        $nodeCode = if ($ownerStop) { 42 } else { $code }
        Assert-ExactField $receipt.nodeExitCode $nodeCode
        foreach ($event in ($run.exit, $run.close)) {
            Assert-ExactField $event.signal $null
            Assert-ExactField $event.code $code
        }
    }
}
