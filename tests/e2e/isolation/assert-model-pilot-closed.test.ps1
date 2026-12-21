$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'assert-model-pilot-closed.ps1')

# No process, profile or file operations. Values mirror the driver and
# nested launcher, whose exit codes differ in the owner-loss control.
function New-Trial([string]$Mode, [switch]$Single, [switch]$Failed) {
    $trial = @{
        Cases=@(); Started=@(); Mode=$Mode
        Manifest='a'*64; Launcher='b'*64; Catalog='c'*64; Source='d'*64
    }
    foreach ($label in 'first','reopen') {
        $lost = $Mode -ceq 'owner-reopen' -and $label -ceq 'first'
        $exit = [int]($Failed -and $label -ceq 'reopen')
        $code = [int]($lost -or $exit)
        $failure = if ($lost) { 5 } elseif ($exit) { 9 } else { 0 }
        $scope = if ($lost) { 'owner-eof' } elseif ($Mode -ceq 'owner-reopen') { 'after-owner-eof' } else { $label }
        $choice = if ($Mode -clike 'ordinary-*') { $Mode } else { 'isolated-cuda' }
        $runner = @{
            schema=1; scope='packaged-saved-'+$scope; savedChoice=$choice
            buildManifestSha256=$trial.Manifest; launcherSha256=$trial.Launcher
            packagePinsSha256=$trial.Catalog; sourceManifestSha256=$trial.Source
            passed=(!$exit); jobCleanup='empty-observed'; forced=$false; cleanupUnknown=$false
            stdoutEof=$true; stderrEof=$true; nativeFailure=@{stage=$null;code=0}
            exit=@{signal=$null;code=$code}; close=@{signal=$null;code=$code}
            nativeReceipt=@{
                type='desktop-launcher-receipt'; protocol=1; imageSha256=$trial.Launcher; creation=3
                nativeStageHex=''; nativeCode=0; activeProcesses=0
                terminationRequested=$false; terminationSucceeded=$false
                complete=$true; nodeSignaled=$true; ownerReaderStopped=$true; writerStopped=$true
                watchdogStopped=$true; stdoutEof=$true; stderrEof=$true
                normal=(!$code); failure=$failure; nodeExitCode=$code
            }
        }
        $id = 101 + $trial.Started.Length
        $trial.Started += [ordered]@{label=$label;pid=$id;closed=$true;exit=$exit}
        $trial.Cases += [ordered]@{label=$label;runnerPid=$id;exit=$exit;runner=($runner | ConvertTo-Json -Depth 6 | ConvertFrom-Json)}
        if ($Single) { break }
    }
    return $trial
}

$accepted = 0
foreach ($mode in 'ordinary-cpu','ordinary-cuda','same-isolated-retry','owner-reopen') {
    foreach ($single in $true,$false) {
        $trial = New-Trial $mode -Single:$single
        Assert-ModelPilotClosed @trial
        $accepted++
    }
}
$trial = New-Trial 'same-isolated-retry' -Failed
Assert-ModelPilotClosed @trial
if ($trial.Cases[1].runner.passed -or $trial.Cases[1].exit -ne 1) { throw 'Changed failed result' }
$accepted++

$refused = 0
foreach ($mutate in @(
    { $trial.Cases = @() }, { $trial.Started = @() }, { $trial.Mode = 'other' },
    { $trial.Cases = @($trial.Cases[0]) }, { $trial.Started[1].closed = 'true' },
    { $trial.Started[0].closed = $false }, { $trial.Started[1].pid = 0 },
    { $trial.Cases[1].runnerPid = 101 }, { $trial.Cases[1].label = 'first' },
    { $trial.Cases[0].runner.forced = $true }, { $trial.Cases[0].exit = 1 },
    { $trial.Source = 'x'*64 }, { $run.sourceManifestSha256 = 'f'*64 },
    { $run.launcherSha256 = 'd'*64 }, { $run.buildManifestSha256 = 'b'*64 },
    { $run.packagePinsSha256 = 'd'*64 }, { $run.scope = 'packaged-saved-first' },
    { $run.savedChoice = 'ordinary-cpu' }, { $run.passed = $true },
    { $run.jobCleanup = 'unknown' }, { $run.cleanupUnknown = $true },
    { $run.stdoutEof = $false }, { $run.close.signal = 'signal' },
    { $run.exit.code = 0 }, { $run.nativeFailure.stage = 'failed' },
    { $run.nativeFailure.code = '0' }, { $native.complete = $false },
    { $native.imageSha256 = 'c'*64 }, { $native.creation = 1 },
    { $native.nodeSignaled = $false }, { $native.nodeExitCode = 0 },
    { $native.activeProcesses = 1 }, { $native.activeProcesses = $false },
    { $native.activeProcesses = '0' }, { $native.terminationRequested = $true },
    { $native.terminationSucceeded = $true }, { $native.stderrEof = $false },
    { $native.writerStopped = $false }, { $native.ownerReaderStopped = $false },
    { $native.watchdogStopped = $null }, { $native.normal = $true },
    { $native.failure = 5 }, { $native.nativeStageHex = '00' },
    { $run.close.PSObject.Properties.Remove('signal') }
)) {
    $trial = New-Trial 'same-isolated-retry' -Failed
    $run = $trial.Cases[1].runner
    $native = $run.nativeReceipt
    & $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*' -and
            $_.FullyQualifiedErrorId -notlike 'PropertyNotFoundStrict*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent closure: ' + $mutate)
}

# Independent expected metadata and synthetic JSON receipts. The UI failure
# belongs to the case, even when both the application and its driver exited 0.
function New-OfflineTrial([switch]$Single, [switch]$StartClose, [switch]$CpuRetry,
                          [switch]$CpuReopen, [switch]$CudaReopen) {
    $trial = New-Trial 'same-isolated-retry' -Single:$Single
    if ($StartClose) { $trial.Mode = 'isolated-start-close' }
    if ($CpuRetry) { $trial.Mode = 'isolated-cpu-retry' }
    if ($CpuReopen) { $trial.Mode = 'isolated-cpu-reopen' }
    if ($CudaReopen) { $trial.Mode = 'isolated-cpu-cuda-reopen' }
    $trial.Remove('Source')
    $trial.SourceApproval = '1'*64
    $trial.AppPayload = '2'*64
    $trial.Attempt = '11111111-2222-4333-8444-555555555555'
    $trial.GuestLeaf = 'desktop-app-'+('3'*32)
    $trial.Entry = '4'*64
    $trial.Sdk = '5'*64
    $trial.WeatherPin = @{bytes=100;sha256='6'*64}
    $trial.ModelPin = @{path='model/test.gguf';bytes=3000000000L;sha256='7'*64}
    for ($i=0; $i -lt $trial.Cases.Length; $i++) {
        $trial.Started[$i].forced = $false
        $case = $trial.Cases[$i]
        $case.remaining = $null
        $case.uiError = $null
        $runner = $case.runner
        $runner.PSObject.Properties.Remove('sourceManifestSha256')
        $runner.exit | Add-Member -NotePropertyName ms -NotePropertyValue 60
        $runner.close | Add-Member -NotePropertyName ms -NotePropertyValue 61
        $runner.nativeReceipt | Add-Member -NotePropertyMembers @{
            imageLinks=1; stderrHex=''; jobCommitLimit=2147483648L
            totalProcesses=12; peakCommitBytes=123456
        }
        $runner | Add-Member -NotePropertyMembers @{
            offlineGuest=@{
                attempt=$trial.Attempt; leaf=$trial.GuestLeaf; scenario=$trial.Mode
                launcher=$trial.Launcher; packagePins=$trial.Catalog; manifest=$trial.Manifest
                entry=$trial.Entry; weather=$trial.WeatherPin.sha256; sdk=$trial.Sdk
            }
            sourceApprovalSha256=$trial.SourceApproval; appPayloadSha256=$trial.AppPayload
            weatherPin=$trial.WeatherPin; modelPin=$trial.ModelPin
            savedInference=$true; savedInferenceRetry=$true; operatorConfirmed=$true
            firstFailure=$null; killReturned=$null; firstStderrMs=$null; stderrHex=''
            spawnedMs=1; firstStdoutMs=2; readyMs=3; nativeReceiptMs=50
            frames=@(
                @{sequence=1;operation=1;sentMs=4;callbackMs=5;succeeded=$true}
                @{sequence=2;operation=2;sentMs=30;callbackMs=31;succeeded=$true}
            )
            data=@{backendPhase='CLEAN';backendSessionsEmpty=$true;mcpRootAbsent=$true
                   browserProfileRemoved=$true;modelWorkEmpty=$true}
            application=@{
                type='packaged-electron-owner';protocol=1;spawned=$true;admitted=$true;ready=$true
                disconnected=$true;stdoutEof=$true;stderrEof=$true;forced=$false;stage=$null
                exit=@{signal=$null;code=0};close=@{signal=$null;code=0};stdoutBytes=2;stderrBytes=0
            }
        }
        if ($StartClose) {
            $runner.savedChoice = 'isolated-cpu'
            $runner.PSObject.Properties.Remove('savedInference')
            $runner.PSObject.Properties.Remove('savedInferenceRetry')
            $runner.data.Remove('modelWorkEmpty')
            $runner.data.modelStageAbsent = $true
            $runner.data.observingEmpty = $true
            $runner.nativeReceipt.totalProcesses = 15
        } elseif ($CpuRetry -or $CpuReopen -or $CudaReopen) {
            $runner.savedChoice = if ($CudaReopen) { 'isolated-cuda' } else { 'isolated-cpu' }
            $runner.data.observingEmpty = $true
            $runner.nativeReceipt.totalProcesses = 21
        }
        $case.runner = $runner | ConvertTo-Json -Depth 8 | ConvertFrom-Json
    }
    return $trial
}

$trial = New-OfflineTrial
Assert-ModelPilotClosed @trial
$accepted++
$trial = New-OfflineTrial -Single
$trial.Cases[0].uiError = 'synthetic-ui-error'
$report = @{passed=$false;cases=$trial.Cases}
$before = $report | ConvertTo-Json -Depth 10 -Compress
if (@(Assert-ModelPilotClosed @trial).Count -ne 0 -or
    ($report | ConvertTo-Json -Depth 10 -Compress) -cne $before) { throw 'Changed failed UI result' }
$accepted++

foreach ($mutate in @(
    { $trial.Remove('SourceApproval') }, { $trial.Remove('AppPayload') },
    { $trial.Remove('Attempt') }, { $trial.Remove('GuestLeaf') },
    { $trial.Remove('WeatherPin') }, { $trial.Remove('ModelPin') },
    { $trial.Source = 'a'*64 }, { $trial.Mode = 'ordinary-cuda' },
    { $trial.GuestLeaf = $guest.leaf = 'desktop-app-invalid' },
    { $trial.Attempt = $guest.attempt = '11111111-2222-3333-8444-555555555555' },
    { $run | Add-Member -NotePropertyName sourceManifestSha256 -NotePropertyValue ('a'*64) },
    { $run.PSObject.Properties.Remove('appPayloadSha256') },
    { $run.PSObject.Properties.Remove('sourceApprovalSha256') },
    { $run.sourceApprovalSha256 = '2'*64 }, { $run.appPayloadSha256 = '1'*64 },
    { $guest.attempt = '22222222-2222-4333-8444-555555555555' },
    { $guest.leaf = 'desktop-app-'+('9'*32) }, { $guest.scenario = 'owner-reopen' },
    { $guest.manifest = '1'*64 }, { $guest.launcher = '1'*64 }, { $guest.packagePins = '1'*64 },
    { $guest.entry = '1'*64 }, { $guest.weather = '1'*64 }, { $guest.sdk = '1'*64 },
    { $guest | Add-Member -NotePropertyName other -NotePropertyValue $true },
    { $guest.PSObject.Properties.Remove('leaf') },
    { $run.weatherPin.bytes = 101 }, { $run.weatherPin.sha256 = '8'*64 },
    { $run.modelPin.bytes = '3000000000' }, { $run.modelPin.path = 'model/other.gguf' },
    { $run.modelPin.sha256 = '8'*64 }, { $run.savedInferenceRetry = $false },
    { $run | Add-Member -NotePropertyName savedMcpSession -NotePropertyValue $true },
    { $run | Add-Member -NotePropertyName ownerStopRequestedMs -NotePropertyValue 50 },
    { $trial.Cases[0].remaining = @('file') }, { $trial.Cases[0].runnerPid = 999 },
    { $trial.Started[0].forced = $true }, { $trial.Started[0].closed = $false },
    { $run.firstFailure = 'error' }, { $run.killReturned = $false }, { $run.forced = $true },
    { $run.frames = @() }, { $run.frames[1].operation = 3 }, { $run.frames[0].succeeded = $false },
    { $run.frames[1].sequence = 1 }, { $run.frames[1].callbackMs = $null }, { $run.frames[1].sentMs = 51 },
    { $run.close.ms = 59 }, { $run.nativeReceiptMs = 62 }, { $run.close.ms = 310000 },
    { $run.data.modelWorkEmpty = $false }, { $run.data.backendSessionsEmpty = $false },
    { $run.application.forced = $true }, { $run.application.close.code = 1 },
    { $run.application.exit.signal = 'signal' }, { $run.application.disconnected = $false },
    { $run.application.stdoutEof = $false }, { $run.application.stderrEof = $false },
    { $run.jobCleanup = 'unknown' }, { $run.close.signal = 'signal' }, { $run.stderrEof = $false },
    { $native.terminationRequested = $true }, { $native.terminationSucceeded = $true },
    { $native.totalProcesses = 22 }, { $native.activeProcesses = 1 }, { $native.complete = $false },
    { $native.ownerReaderStopped = $false }, { $native.imageLinks = 2 }, { $native.failure = 9 }
)) {
    $trial = New-OfflineTrial -Single
    $trial.Cases[0].uiError = 'synthetic-ui-error'
    $run = $trial.Cases[0].runner
    $guest = $run.offlineGuest
    $native = $run.nativeReceipt
    & $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*' -and
            $_.FullyQualifiedErrorId -notlike 'PropertyNotFoundStrict*' -and
            $_.FullyQualifiedErrorId -notlike 'AmbiguousParameterSet*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent offline closure: ' + $mutate)
}
$trial = New-Trial 'same-isolated-retry' -Single
$trial.Cases[0].runner | Add-Member -NotePropertyName sourceApprovalSha256 -NotePropertyValue ('a'*64)
try { Assert-ModelPilotClosed @trial; throw 'Mixed legacy receipt accepted' }
catch {
    if ($_.Exception.Message -ne 'pilot-copy-mixed') { throw }
    $refused++
}
$trial = New-OfflineTrial -Single -StartClose
Assert-ModelPilotClosed @trial
$accepted++

# A single failed initialization still used the model workspace. It must
# close cleanly, but it is neither an unused workspace nor a retry.
function New-StartupTrial {
    $trial = New-OfflineTrial -Single -StartClose
    $trial.Mode = 'isolated-cpu-startup'
    $run = $trial.Cases[0].runner
    $run.offlineGuest.scenario = $trial.Mode
    $run.data.PSObject.Properties.Remove('modelStageAbsent')
    $run.data | Add-Member -NotePropertyName modelWorkEmpty -NotePropertyValue $true
    return $trial
}
$trial = New-StartupTrial
Assert-ModelPilotClosed @trial
$accepted++
foreach ($mutate in @(
    { $trial.Mode = 'isolated-start-close' },
    { $trial.Mode = 'isolated-cpu-retry'; $run.offlineGuest.scenario = $trial.Mode },
    { $trial.Cases += $trial.Cases[0]; $trial.Started += $trial.Started[0] },
    { $trial.Attempt = '00000000-2222-4333-8444-555555555555' },
    { $run.offlineGuest.scenario = 'isolated-start-close' },
    { $run.savedChoice = 'isolated-cuda' }, { $run.jobCleanup = 'unknown' },
    { $run.nativeReceipt.totalProcesses = 16 }, { $run.nativeReceipt.activeProcesses = 1 },
    { $run.data.modelWorkEmpty = $false }, { $run.data.observingEmpty = $false },
    { $run.data.mcpRootAbsent = $false }, { $run.data.backendPhase = 'RUNNING' },
    { $run.data.PSObject.Properties.Remove('modelWorkEmpty')
      $run.data | Add-Member -NotePropertyName modelStageAbsent -NotePropertyValue $true },
    { $run | Add-Member -NotePropertyName savedInference -NotePropertyValue $true },
    { $run | Add-Member -NotePropertyName savedInferenceRetry -NotePropertyValue $false },
    { $run | Add-Member -NotePropertyName startup -NotePropertyValue $null }
)) {
    $trial = New-StartupTrial
    $run = $trial.Cases[0].runner
    & $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*' -and
            $_.FullyQualifiedErrorId -notlike 'PropertyNotFoundStrict*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent startup closure: ' + $mutate)
}

# Both receipts are internally consistent. This mode permits only the first.
$trial = New-OfflineTrial -StartClose
try { Assert-ModelPilotClosed @trial; throw 'Reopen accepted' }
catch {
    if ($_.Exception.Message -ne 'pilot-copy-attempts') { throw }
    $refused++
}
$trial = New-Trial 'isolated-start-close' -Single
try { Assert-ModelPilotClosed @trial; throw 'Legacy start-close accepted' }
catch {
    if ($_.Exception.Message -ne 'pilot-copy-attempts') { throw }
    $refused++
}
foreach ($mutate in @(
    { $trial.Cases[0].label = $trial.Started[0].label = 'reopen' },
    { $run.scope = 'packaged-saved-reopen' }, { $run.savedChoice = 'isolated-cuda' },
    { $run.offlineGuest.scenario = 'same-isolated-retry' }, { $run.operatorConfirmed = $false },
    { $run.sourceApprovalSha256 = '2'*64 }, { $run.modelPin.sha256 = '8'*64 },
    { $run | Add-Member -NotePropertyName savedInference -NotePropertyValue $false },
    { $run | Add-Member -NotePropertyName savedInferenceRetry -NotePropertyValue $true },
    { $run | Add-Member -NotePropertyName savedMcpSession -NotePropertyValue $false },
    { $run | Add-Member -NotePropertyName mcpPeer -NotePropertyValue $null },
    { $run | Add-Member -NotePropertyName weatherRequestMs -NotePropertyValue 0 },
    { $run | Add-Member -NotePropertyName modelResult -NotePropertyValue $true },
    { $run.data | Add-Member -NotePropertyName observingSha256 -NotePropertyValue ('8'*64) },
    { $run.data | Add-Member -NotePropertyName modelWorkEmpty -NotePropertyValue $true },
    { $run.data | Add-Member -NotePropertyName modelResult -NotePropertyValue $true },
    { $run.data.PSObject.Properties.Remove('modelStageAbsent') },
    { $run.data.modelStageAbsent = $false }, { $run.data.observingEmpty = 'true' },
    { $run.data.observingEmpty = $false },
    { $run.data.backendPhase = 'ACTIVE' }, { $run.data.backendSessionsEmpty = $false },
    { $run.data.mcpRootAbsent = $false }, { $run.data.browserProfileRemoved = $false },
    { $trial.Started[0].forced = $true }, { $run.forced = $true },
    { $run.frames[1].operation = 3 }, { $run.application.forced = $true },
    { $run.nativeReceipt.totalProcesses = 16 }, { $run.nativeReceipt.terminationRequested = $true }
)) {
    $trial = New-OfflineTrial -Single -StartClose
    $run = $trial.Cases[0].runner
    & $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*' -and
            $_.FullyQualifiedErrorId -notlike 'PropertyNotFoundStrict*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent start-close receipt: ' + $mutate)
}
# Both UI interruptions ended in Stop with an empty Job and no data proof.
# Also isolate the data check so an earlier exit-code rejection cannot mask it.
$copy = @{calls=0}
$removeCopy = { $copy.calls++ }
foreach ($scenario in 'window-owner','window-uia-pid','missing-data','contradictory-data') {
    $trial = New-OfflineTrial -Single -StartClose
    $case = $trial.Cases[0]
    $run = $case.runner
    if ($scenario -ceq 'contradictory-data') {
        $run.data.backendPhase = 'RUNNING'
    } else {
        $run.PSObject.Properties.Remove('data')
    }
    if ($scenario -clike 'window-*') {
        $case.uiError = $scenario
        $trial.Started[0].exit = $case.exit = $run.exit.code = $run.close.code = 1
        $run.passed = $false
        $run.firstFailure = @{stage='launcher-terminal-observation';ms=61}
        $run.frames += @{sequence=3;operation=3;sentMs=40;callbackMs=41;succeeded=$true}
        $run.PSObject.Properties.Remove('application')
        $native = $run.nativeReceipt
        $native.normal = $false
        $native.failure = 6
        $native.nodeExitCode = 42
        $native.terminationRequested = $native.terminationSucceeded = $true
    }
    try {
        Assert-ModelPilotClosed @trial
        & $removeCopy
    } catch {
        if ($scenario -ceq 'missing-data') {
            if ($_.FullyQualifiedErrorId -notlike 'PropertyNotFoundStrict*') { throw }
        } elseif ($_.Exception.Message -cne 'pilot-copy-receipt') { throw }
        $refused++
    }
    if ($copy.calls -ne 0) { throw ('Copy removal reached: ' + $scenario) }
}
$trial = New-OfflineTrial -Single -CpuRetry
Assert-ModelPilotClosed @trial
$accepted++
foreach ($mutate in @(
    { $trial = New-OfflineTrial -CpuRetry },
    { $trial = New-Trial 'isolated-cpu-retry' -Single },
    { $trial.Remove('SourceApproval') }, { $run.appPayloadSha256 = '1'*64 },
    { $run.offlineGuest.scenario = 'same-isolated-retry' }, { $run.offlineGuest.entry = '1'*64 },
    { $run.savedChoice = 'isolated-cuda' }, { $run.scope = 'packaged-saved-reopen' },
    { $run.PSObject.Properties.Remove('savedInference') },
    { $run.PSObject.Properties.Remove('savedInferenceRetry') },
    { $run.savedInference = 'true' }, { $run.savedInferenceRetry = $false },
    { $run | Add-Member -NotePropertyName weatherRequestMs -NotePropertyValue 0 },
    { $run | Add-Member -NotePropertyName savedMcpSession -NotePropertyValue $false },
    { $run.data.modelWorkEmpty = $false }, { $run.data.observingEmpty = $false },
    { $run.data.mcpRootAbsent = $false }, { $run.data.browserProfileRemoved = $false },
    { $run.data | Add-Member -NotePropertyName modelStageAbsent -NotePropertyValue $true },
    { $run.data.PSObject.Properties.Remove('modelWorkEmpty')
      $run.data | Add-Member -NotePropertyName modelStageAbsent -NotePropertyValue $true },
    { $run.frames[1].operation = 3 }, { $run.nativeReceipt.terminationRequested = $true },
    { $run.nativeReceipt.totalProcesses = 22 }
)) {
    $trial = New-OfflineTrial -Single -CpuRetry
    $run = $trial.Cases[0].runner
    . $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*' -and
            $_.FullyQualifiedErrorId -notlike 'PropertyNotFoundStrict*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent CPU retry receipt: ' + $mutate)
}
# A verified first pair permits an intermediate check only. Reusing the
# same arguments without the switch must still fail final closure.
$trial = New-OfflineTrial -CpuReopen -Single
Assert-ModelPilotClosed @trial -BeforeCpuReopen
$accepted++
try { Assert-ModelPilotClosed @trial; throw 'Single CPU receipt accepted as final' }
catch {
    if ($_.Exception.Message -cne 'pilot-copy-attempts') { throw }
    $refused++
}
$trial = New-OfflineTrial -CpuReopen
Assert-ModelPilotClosed @trial
$accepted++
foreach ($mutate in @(
    { $trial.BeforeCpuReopen = $true },
    { $trial = New-Trial 'isolated-cpu-reopen' },
    { $trial = New-OfflineTrial -Single -CpuRetry; $trial.BeforeCpuReopen = $true },
    { $trial = New-OfflineTrial -Single -StartClose; $trial.BeforeCpuReopen = $true },
    { $trial = New-OfflineTrial -Single; $trial.BeforeCpuReopen = $true },
    { $trial = New-OfflineTrial -Single -CpuReopen; $trial.BeforeCpuReopen = $false },
    { $trial.BeforeCpuReopen = $true
      $trial.Cases = @($trial.Cases[1]); $trial.Started = @($trial.Started[1]) },
    { $trial = New-OfflineTrial -Single -CpuReopen; $trial.BeforeCpuReopen = $true
      $trial.Cases[0].runner.data.modelWorkEmpty = $false },
    { $trial.Started = @($trial.Started[0]) },
    { $trial.Cases[0].runner.savedInference = $false },
    { $trial.Cases[0].runner.nativeReceipt.activeProcesses = 1 },
    { $trial.Started[1].label = $trial.Cases[1].label = 'first' },
    { $trial.Started[1].forced = $true }, { $trial.Cases[1].runnerPid = 101 },
    { $run.scope = 'packaged-saved-first' }, { $run.savedChoice = 'isolated-cuda' },
    { $run.offlineGuest.scenario = 'isolated-cpu-retry' }, { $run.offlineGuest.entry = '1'*64 },
    { $run.savedInferenceRetry = $false }, { $run.data.observingEmpty = $false },
    { $run.data.mcpRootAbsent = $false }, { $run.data.modelWorkEmpty = $false },
    { $run | Add-Member -NotePropertyName weatherRequestMs -NotePropertyValue 0 },
    { $run.nativeReceipt.totalProcesses = 22 }, { $run.nativeReceipt.terminationRequested = $true }
)) {
    $trial = New-OfflineTrial -CpuReopen
    $run = $trial.Cases[1].runner
    . $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent CPU reopen receipt: ' + $mutate)
}
$trial = New-OfflineTrial -CudaReopen -Single
Assert-ModelPilotClosed @trial -BeforeCudaReopen
$accepted++
try { Assert-ModelPilotClosed @trial; throw 'Single CUDA preference receipt accepted as final' }
catch {
    if ($_.Exception.Message -cne 'pilot-copy-attempts') { throw }
    $refused++
}
$trial = New-OfflineTrial -CudaReopen
Assert-ModelPilotClosed @trial
$accepted++
foreach ($mutate in @(
    { $trial.BeforeCudaReopen = $true },
    { $trial = New-Trial 'isolated-cpu-cuda-reopen' },
    { $trial = New-OfflineTrial -Single -CpuReopen; $trial.BeforeCudaReopen = $true },
    { $trial = New-OfflineTrial -Single -CudaReopen; $trial.BeforeCpuReopen = $true },
    { $trial = New-OfflineTrial -Single -CudaReopen; $trial.BeforeCudaReopen = $false },
    { $trial = New-OfflineTrial -Single -CudaReopen
      $trial.BeforeCudaReopen = $trial.BeforeCpuReopen = $true },
    { $trial.BeforeCudaReopen = $true
      $trial.Cases = @($trial.Cases[1]); $trial.Started = @($trial.Started[1]) },
    { $trial.Cases[0].runner.savedChoice = 'isolated-cpu' }, { $run.savedChoice = 'isolated-cpu' },
    { $trial.Cases[0].runner.offlineGuest.scenario = 'isolated-cpu-reopen' },
    { $run.offlineGuest.scenario = 'same-isolated-retry' }, { $run.offlineGuest.entry = '1'*64 },
    { $run.savedInferenceRetry = $false }, { $run.data.observingEmpty = $false },
    { $run.data.mcpRootAbsent = $false }, { $run.data.modelWorkEmpty = $false },
    { $run | Add-Member -NotePropertyName weatherRequestMs -NotePropertyValue 0 },
    { $run.nativeReceipt.totalProcesses = 22 }, { $run.nativeReceipt.terminationRequested = $true }
)) {
    $trial = New-OfflineTrial -CudaReopen
    $run = $trial.Cases[1].runner
    . $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent CPU to CUDA reopen receipt: ' + $mutate)
}
function New-StopTrial {
    $trial = New-OfflineTrial -Single
    $trial.Mode = 'forced-stop'
    $run = $trial.Cases[0].runner
    $run.offlineGuest.scenario = $trial.Mode
    $run.scope = 'packaged-saved-forced-stop'
    $run.PSObject.Properties.Remove('savedInferenceRetry')
    $run | Add-Member -NotePropertyMembers @{
        startedAt='2026-01-01T10:00:00.000Z'; stdoutHex='00'
        originalCpuStage='8'*64; ownerStopRequestedMs=33; residualState='no-retained-stage'
    }
    $run.frames += [pscustomobject]@{sequence=3;operation=3;sentMs=34;callbackMs=35;succeeded=$true}
    $run.application = [pscustomobject]@{ownerStop=$true;originalJobEmpty=$true}
    $run.data = [pscustomobject]@{
        backendPhase='CLEAN'; backendSessionsEmpty=$true; backendSessionSha256=$null
        backendJournalSha256='9'*64; backendOwnerSha256='a'*64
        mcpRootAbsent=$true; browserProfileRemoved=$true; sessionLockRemoved=$true
        retainedModelStages=0; stageIdentity=$null; cpuProfileReceipt='absent'
    }
    $run.exit.code = $run.close.code = 1
    $native = $run.nativeReceipt
    $native | Add-Member -NotePropertyName stdoutHex -NotePropertyValue ''
    $native.normal = $false
    $native.failure = 6
    $native.nodeExitCode = 42
    $native.terminationRequested = $native.terminationSucceeded = $true
    return $trial
}

$trial = New-StopTrial
Assert-ModelPilotClosed @trial
$accepted++
$run = $trial.Cases[0].runner
$run.frames = @($run.frames[0], $run.frames[2])
$run.frames[1].sequence = 2
Assert-ModelPilotClosed @trial
$accepted++
foreach ($mutate in @(
    { $trial.Mode = 'same-isolated-retry' }, { $trial = New-Trial 'forced-stop' -Single },
    { $trial.BeforeCpuReopen = $true }, { $trial.Cases *= 2; $trial.Started *= 2 },
    { $run.offlineGuest.scenario = 'owner-reopen' }, { $run.scope = 'packaged-saved-first' },
    { $run.savedChoice = 'isolated-cpu' }, { $run.savedInference = $false },
    { $run | Add-Member -NotePropertyName savedInferenceRetry -NotePropertyValue $false },
    { $run | Add-Member -NotePropertyName ownerEofRequestedMs -NotePropertyValue 33 },
    { $run.PSObject.Properties.Remove('originalCpuStage') }, { $run.originalCpuStage = '0'*63 },
    { $run.frames = @($run.frames[0]) }, { $run.frames[1].operation = 3 },
    { $run.frames[2].operation = 2 }, { $run.frames[2].succeeded = $false },
    { $run.ownerStopRequestedMs = 29 }, { $run.ownerStopRequestedMs = 35 },
    { $run.nativeReceiptMs = 33 }, { $run.application.originalJobEmpty = $false },
    { $run.application.ownerStop = $false }, { $run.residualState = 'requires-review' },
    { $run.data.backendPhase = 'RUNNING' }, { $run.data.backendSessionsEmpty = $false },
    { $run.data.backendSessionSha256 = '1'*64 }, { $run.data.backendJournalSha256 = $null },
    { $run.data.backendOwnerSha256 = 'A'*64 }, { $run.data.sessionLockRemoved = $false },
    { $run.data.browserProfileRemoved = $false }, { $run.data.mcpRootAbsent = $false },
    { $run.data.retainedModelStages = 1 }, { $run.data.cpuProfileReceipt = 'recorded' },
    { $run.data.stageIdentity = $run.originalCpuStage }, { $run.data | Add-Member -NotePropertyName extra -NotePropertyValue 0 },
    { $run.nativeReceipt.normal = $true }, { $run.nativeReceipt.failure = 5 },
    { $run.nativeReceipt.nodeExitCode = 1 }, { $run.nativeReceipt.stdoutHex = '00' },
    { $run.nativeReceipt.terminationRequested = $false }, { $run.nativeReceipt.terminationSucceeded = $false },
    { $run.nativeReceipt.totalProcesses = 16 }, { $run.nativeReceipt.activeProcesses = 1 },
    { $run.exit.code = 0 }, { $run.close.code = 42 }, { $run.passed = $false }
)) {
    $trial = New-StopTrial
    $run = $trial.Cases[0].runner
    . $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent Stop receipt: ' + $mutate)
}
function New-CudaStopTrial {
    $trial = New-StopTrial
    $trial.Mode = 'forced-stop-cuda'
    $run = $trial.Cases[0].runner
    $run.offlineGuest.scenario = $trial.Mode
    $run.scope = 'packaged-saved-forced-stop-cuda'
    $run.PSObject.Properties.Remove('originalCpuStage')
    $run | Add-Member -NotePropertyName originalCudaStage -NotePropertyValue ('8'*64)
    $run.data.PSObject.Properties.Remove('cpuProfileReceipt')
    $run.data | Add-Member -NotePropertyMembers @{cudaProfileReceipt='absent'; observingEmpty=$true}
    return $trial
}

$trial = New-CudaStopTrial
Assert-ModelPilotClosed @trial
$accepted++
foreach ($mutate in @(
    { $trial = New-Trial 'forced-stop-cuda' -Single },
    { $trial.BeforeStopReopen = $true }, { $trial.BeforeCudaReopen = $true },
    { $trial.Cases *= 2; $trial.Started *= 2 },
    { $trial.Mode = 'forced-stop' }, { $run.offlineGuest.scenario = 'forced-stop' },
    { $run.scope = 'packaged-saved-forced-stop' }, { $run.savedChoice = 'isolated-cpu' },
    { $run.originalCudaStage = 'A'*64 }, { $run.originalCudaStage = $null },
    { $run | Add-Member -NotePropertyName originalCpuStage -NotePropertyValue $run.originalCudaStage },
    { $run.PSObject.Properties.Remove('originalCudaStage')
      $run | Add-Member -NotePropertyName originalCpuStage -NotePropertyValue ('8'*64) },
    { $run.data.cudaProfileReceipt = 'recorded' }, { $run.data.observingEmpty = $false },
    { $run.data | Add-Member -NotePropertyName cpuProfileReceipt -NotePropertyValue 'absent' },
    { $run.data.PSObject.Properties.Remove('cudaProfileReceipt')
      $run.data | Add-Member -NotePropertyName cpuProfileReceipt -NotePropertyValue 'absent' },
    { $run.data.stageIdentity = $run.originalCudaStage }, { $run.data.retainedModelStages = 1 },
    { $run.residualState = 'retry-pending' }, { $run.nativeReceipt.totalProcesses = 16 },
    { $run.nativeReceipt.failure = 5 }, { $run.frames[2].operation = 2 },
    { $trial = New-StopTrial; $cpu = $trial.Cases[0].runner
      $cpu.PSObject.Properties.Remove('originalCpuStage')
      $cpu | Add-Member -NotePropertyName originalCudaStage -NotePropertyValue ('8'*64) }
)) {
    $trial = New-CudaStopTrial
    $run = $trial.Cases[0].runner
    . $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent CUDA Stop receipt: ' + $mutate)
}

function New-StopReopenTrial([switch]$Single) {
    $trial = New-StopTrial
    $trial.Mode = 'forced-stop-reopen'
    $first = $trial.Cases[0].runner
    $first.offlineGuest.scenario = $trial.Mode
    $first.residualState = 'retry-pending'
    $first.nativeFailure.stage = 'session-remove'
    $first.nativeFailure.code = 32
    $first.nativeReceipt.nativeStageHex = '73657373696f6e2d72656d6f7665'
    $first.nativeReceipt.nativeCode = 32
    $first.data = [pscustomobject]@{
        mcpRootAbsent=$true; browserProfileRemoved=$false; sessionLockRemoved=$true
        observingEmpty=$true; backendSessionsEmpty=$false; retainedModelStages=1
        cpuProfileReceipt='recorded'; stageIdentity=$first.originalCpuStage
        backendPhase='PROFILE_DELETED'; backendProfile='DELETED'; backendProcess='RECORDED'
        backendJournalSha256='9'*64; backendOwnerSha256='a'*64; backendSessionSha256='b'*64
        markerSha256='c'*64; markerIdentity='d'*64; stageSha256='e'*64
        stopSha256='f'*64; browserIdentity='0'*64
    }
    if (!$Single) {
        $pair = New-OfflineTrial -CudaReopen
        $trial.Started += ,$pair.Started[1]
        $trial.Cases += ,$pair.Cases[1]
        $trial.Cases[1].runner.offlineGuest.scenario = $trial.Mode
    }
    return $trial
}

$trial = New-StopReopenTrial -Single
Assert-ModelPilotClosed @trial -BeforeStopReopen
$accepted++
$trial = New-StopReopenTrial
Assert-ModelPilotClosed @trial
$accepted++
foreach ($mutate in @(
    { $trial = New-StopReopenTrial -Single },
    { $trial = New-StopReopenTrial -Single; $trial.BeforeCudaReopen = $true },
    { $trial = New-StopTrial; $trial.BeforeStopReopen = $true },
    { $trial = New-OfflineTrial -Single -CudaReopen; $trial.BeforeStopReopen = $true },
    { $trial.BeforeStopReopen = $true }, { $trial.BeforeCpuReopen = $false },
    { $trial.Mode = 'forced-stop' }, { $trial.Mode = 'isolated-cpu-cuda-reopen' },
    { $trial.Cases[0].remaining = @() }, { $trial.Cases[0].remaining = @('browser') },
    { $first.offlineGuest.scenario = 'forced-stop' }, { $first.scope = 'packaged-saved-first' },
    { $first.savedChoice = 'isolated-cpu' }, { $first.residualState = 'no-retained-stage' },
    { $first.frames[2].operation = 2 }, { $first.application.originalJobEmpty = $false },
    { $first.nativeFailure.stage = $null }, { $first.nativeFailure.code = '32' },
    { $first.nativeFailure | Add-Member -NotePropertyName extra -NotePropertyValue 0 },
    { $first.nativeReceipt.nativeStageHex = '' }, { $first.nativeReceipt.nativeCode = 0 },
    { $first.nativeReceipt.terminationSucceeded = $false }, { $first.nativeReceipt.failure = 0 },
    { $first.data.mcpRootAbsent = $false }, { $first.data.browserProfileRemoved = $true },
    { $first.data.sessionLockRemoved = $false }, { $first.data.observingEmpty = $false },
    { $first.data.backendSessionsEmpty = $true }, { $first.data.retainedModelStages = 0 },
    { $first.data.cpuProfileReceipt = 'absent' }, { $first.data.stageIdentity = '7'*64 },
    { $first.data.backendPhase = 'CLEAN' }, { $first.data.backendProfile = 'RECORDED' },
    { $first.data.backendProcess = 'DELETED' }, { $first.data.backendJournalSha256 = 'a'*65 },
    { $first.data.backendOwnerSha256 = $null }, { $first.data.backendSessionSha256 = 'b'*63 },
    { $first.data.markerSha256 = 'A'*64 }, { $first.data.markerIdentity = 'g'*64 },
    { $first.data.stageSha256 = 1 }, { $first.data.stopSha256 = '' }, { $first.data.browserIdentity = $null },
    { $first.data | Add-Member -NotePropertyName extra -NotePropertyValue $false },
    { $second.offlineGuest.scenario = 'isolated-cpu-cuda-reopen' }, { $second.scope = $first.scope },
    { $second.savedChoice = 'isolated-cpu' }, { $second.savedInferenceRetry = $false },
    { $second.nativeReceipt.nativeCode = 32 }, { $second.nativeFailure.stage = 'session-remove' },
    { $second.data.backendPhase = 'PROFILE_DELETED' }, { $second.data.browserProfileRemoved = $false },
    { $second.data.modelWorkEmpty = $false }, { $second.data.backendSessionsEmpty = $false },
    { $second | Add-Member -NotePropertyName residualState -NotePropertyValue 'retry-pending' }
)) {
    $trial = New-StopReopenTrial
    $first = $trial.Cases[0].runner
    $second = $trial.Cases[1].runner
    . $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent Stop and reopen receipt: ' + $mutate)
}

# The first UI run saves CUDA for next time while the MCP worker uses CPU.
# The output checker separately verifies both nested stdout byte strings.
function New-McpTrial {
    $trial = New-OfflineTrial -Single
    $trial.Mode = 'mcp-session'
    $run = $trial.Cases[0].runner
    $run.offlineGuest.scenario = $trial.Mode
    $run.PSObject.Properties.Remove('savedInference')
    $run.PSObject.Properties.Remove('savedInferenceRetry')
    $run | Add-Member -NotePropertyMembers @{
        startedAt='2026-01-01T10:00:00.000Z'; stdoutHex='00'; savedMcpSession=$true
        mcpPeer=[pscustomobject]@{
            toolsVerified=$true; connectedBeforeClose=$true; initialEngineVersion=$null
            observed=[pscustomobject]@{code=0; signal=$null}
            stdoutEof=$true; stderrEof=$true; stderrBytes=0
            model=[pscustomobject]@{
                jobId='22222222-3333-4444-8555-666666666666'; completed=$true
                modelId='qwen3-4b-q4-k-m'; computingObserved=$true
                cancelledJobId='33333333-4444-4555-8666-777777777777'; cancelledWhileRunning=$true
                engineVersionAfterCancellation=$null; engineVersion='llama.cpp-v0.9.0-cpu'
            }
        }
    }
    $run.data.PSObject.Properties.Remove('mcpRootAbsent')
    $run.data | Add-Member -NotePropertyMembers @{mcpReleaseFilesVerified=$true; observingSha256='8'*64}
    $run.nativeReceipt.totalProcesses = 39
    $run.nativeReceipt | Add-Member -NotePropertyName stdoutHex -NotePropertyValue '00'
    return $trial
}

$trial = New-McpTrial
Assert-ModelPilotClosed @trial
$accepted++
$trial.Cases[0].runner.mcpPeer.model.computingObserved = $false
$trial.Cases[0].runner.nativeReceipt.totalProcesses = 36
Assert-ModelPilotClosed @trial
$accepted++
foreach ($mutate in @(
    { $trial = New-Trial 'mcp-session' -Single },
    { $trial.BeforeCpuReopen = $true },
    { $trial.Cases += $trial.Cases[0]; $trial.Started += $trial.Started[0] },
    { $trial.Cases[0].label = $trial.Started[0].label = 'reopen' },
    { $trial.Cases[0].runnerPid++ }, { $trial.Started[0].closed = $false },
    { $trial.Cases[0].remaining = @('file') },
    { $trial.Mode = $run.offlineGuest.scenario = 'same-isolated-retry' },
    { $run.offlineGuest.scenario = 'isolated-cpu-retry' }, { $run.offlineGuest.entry = 'a'*64 },
    { $run.scope = 'packaged-saved-reopen' }, { $run.savedChoice = 'isolated-cpu' },
    { $run.modelPin.sha256 = 'f'*64 }, { $run.weatherPin.bytes++ },
    { $run.savedMcpSession = 1 }, { $run.PSObject.Properties.Remove('savedMcpSession') },
    { $run | Add-Member -NotePropertyName savedInference -NotePropertyValue $false },
    { $run | Add-Member -NotePropertyName savedInferenceRetry -NotePropertyValue $null },
    { $run | Add-Member -NotePropertyName weatherIntentMs -NotePropertyValue 0 },
    { $run | Add-Member -NotePropertyName mcpFailure -NotePropertyValue $null },
    { $run.frames[1].operation = 3 }, { $run.stderrHex = '00' }, { $run.close.ms = 310000 },
    { $run.PSObject.Properties.Remove('mcpPeer') }, { $run.mcpPeer = @($peer) },
    { $peer.connectedBeforeClose = $false }, { $peer.toolsVerified = 'true' },
    { $peer.initialEngineVersion = $model.engineVersion }, { $peer.observed.code = 1 },
    { $peer.observed.signal = 'signal' }, { $peer.observed.PSObject.Properties.Remove('signal') },
    { $peer.stdoutEof = $false }, { $peer.stderrEof = $false }, { $peer.stderrBytes = 1 },
    { $peer | Add-Member -NotePropertyName forced -NotePropertyValue $true },
    { $model.cancelledJobId = $model.jobId }, { $model.jobId = 'bad' },
    { $model.cancelledJobId = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA' },
    { $model.cancelledWhileRunning = $false }, { $model.completed = $false },
    { $model.computingObserved = 'false' }, { $model.engineVersionAfterCancellation = $model.engineVersion },
    { $model.PSObject.Properties.Remove('engineVersionAfterCancellation') },
    { $model.engineVersion = 'llama.cpp-v0.9.0-cuda' }, { $model.modelId = 'other' },
    { $model | Add-Member -NotePropertyName backend -NotePropertyValue 'cuda' },
    { $run.data.mcpReleaseFilesVerified = $false }, { $run.data.modelWorkEmpty = $false },
    { $run.data.observingSha256 = 'A'*64 }, { $run.data.observingSha256 = 'a'*63 },
    { $run.data | Add-Member -NotePropertyName mcpRootAbsent -NotePropertyValue $true },
    { $run.data | Add-Member -NotePropertyName observingEmpty -NotePropertyValue $true },
    { $run.data.backendPhase = 'ACTIVE' }, { $run.data.backendSessionsEmpty = $false },
    { $run.data.browserProfileRemoved = $false }, { $run.application.disconnected = $false },
    { $run.jobCleanup = 'unknown' }, { $native.activeProcesses = 1 }, { $native.totalProcesses = 40 },
    { $native.totalProcesses = 0 }, { $native.peakCommitBytes = 1610612736 },
    { $native.jobCommitLimit = 4294967296L }, { $native.terminationRequested = $true }
)) {
    $trial = New-McpTrial
    $run = $trial.Cases[0].runner
    $native = $run.nativeReceipt
    $peer = $run.mcpPeer
    $model = $peer.model
    . $mutate
    try { Assert-ModelPilotClosed @trial }
    catch {
        if ($_.Exception.Message -notlike 'pilot-copy-*') { throw }
        $refused++
        continue
    }
    throw ('Accepted inconsistent MCP session receipt: ' + $mutate)
}
[ordered]@{accepted=$accepted;refused=$refused} | ConvertTo-Json -Compress
