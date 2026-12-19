# Included in the disconnected guest only. The driver owns the original
# attempt, enrolled SID and first disabled-account logon observation.
# New-LocalUser limits the description to 48 characters. Both drivers
# bind the full attempt. The caller picks one format before observation.
function Get-OfflineTrialDescription($Run,[switch]$PowerShellTrial) {
    if ($Run -isnot [string] -or $Run -cnotmatch '\A[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}\z') {
        throw 'profile-binding'
    }
    if ($PowerShellTrial) { return 'T09 trial '+$Run }
    return 'Tahtiapuri disposable trial '+$Run
}

function Resolve-OfflineProfileObservation($Name,$Sid,$Logon,$Run,$First,$Last,[switch]$PowerShellTrial) {
    Set-StrictMode -Version Latest
    $description = Get-OfflineTrialDescription $Run -PowerShellTrial:$PowerShellTrial
    if ($Name -isnot [string] -or $Name -cne ('TafX'+$Run.Substring(0,12)) -or
        $Sid -isnot [string] -or $Sid -cnotmatch '\AS-1-5-21-(?:[0-9]{1,10}-){3}[0-9]{4,10}\z' -or
        $Logon -isnot [datetime] -or $Logon -le [datetime]::MinValue) { throw 'profile-binding' }
    foreach ($sample in $First,$Last) {
        if ($sample -isnot [hashtable] -or $sample.Name -isnot [string] -or $sample.Name -cne $Name -or
            $sample.Sid -isnot [string] -or $sample.Sid -cne $Sid -or
            $sample.Description -isnot [string] -or $sample.Description -cne $description -or
            $sample.Logon -isnot [datetime] -or $sample.Logon -ne $Logon -or
            $sample.Enabled -isnot [bool] -or $sample.Enabled -or
            $sample.Loaded -isnot [bool] -or $sample.Loaded -or
            $sample.Root -isnot [string] -or $sample.Root -cne 'C:\Users' -or
            !$sample.ContainsKey('Path') -or !$sample.ContainsKey('ProfileSid') -or
            $sample.Registered -isnot [bool] -or $sample.Present -isnot [bool] -or
            $sample.Registered -ne $sample.Present) { throw 'profile-inconsistent' }
        if ($sample.Present) {
            if ($sample.Path -isnot [string] -or $sample.Path -cne ('C:\Users\'+$Name) -or
                $sample.ProfileSid -isnot [string] -or $sample.ProfileSid -cne $Sid) { throw 'profile-identity' }
        } elseif ($null -ne $sample.Path -or $null -ne $sample.ProfileSid) { throw 'profile-residue' }
    }
    if ($First.Present -ne $Last.Present) { throw 'profile-changed' }
    if ($Last.Present) { return 'retained-unloaded' }
    return 'absent'
}

function Read-OfflineProfileSample($Name,$Sid,$List) {
    $user = Get-LocalUser -Name $Name -ErrorAction Stop
    $keys = $List.GetSubKeyNames()
    if ($keys -like ($Sid+'.*')) { throw 'profile-backup' }
    $registered = $keys -contains $Sid
    $path = $profileSid = $null
    if ($registered) {
        $key = $List.OpenSubKey($Sid,$false)
        try {
            $path = $key.GetValue('ProfileImagePath')
            $bytes = $key.GetValue('Sid')
            if ($bytes -isnot [byte[]]) { throw 'profile-sid' }
            $identity = [Security.Principal.SecurityIdentifier]::new($bytes,0)
            if ($identity.BinaryLength -ne $bytes.Length) { throw 'profile-sid' }
            $profileSid = $identity.Value
        } finally { if ($key) { $key.Dispose() } }
    }
    # Enumeration propagates access errors. Exists() could silently report absence.
    $entries = [IO.Directory]::GetFileSystemEntries('C:\Users',$Name+'*')
    if ($entries.Length -gt 1 -or ($entries.Length -eq 1 -and $entries[0] -cne ('C:\Users\'+$Name))) {
        throw 'profile-copy'
    }
    $hives = [Microsoft.Win32.Registry]::Users.GetSubKeyNames()
    return @{
        Name=$user.Name; Sid=$user.SID.Value; Description=$user.Description
        Logon=$user.LastLogon; Enabled=$user.Enabled; Root=$List.GetValue('ProfilesDirectory')
        Loaded=($hives -contains $Sid -or $hives -contains ($Sid+'_Classes'))
        Registered=$registered; Path=$path; ProfileSid=$profileSid; Present=($entries.Length -eq 1)
    }
}

function Initialize-OfflineProfileDirectory {
    # Pin directories against rename/deletion without following links.
    if (!('OfflineProfileDirectory' -as [type])) {
        Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class OfflineProfileDirectory {
    [DllImport("kernel32", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    static extern SafeFileHandle CreateFileW(string path,uint access,uint share,IntPtr sd,uint mode,uint flags,IntPtr t);
    [DllImport("kernel32")]
    static extern bool GetFileInformationByHandle(SafeFileHandle h,[Out] uint[] info);
    [DllImport("kernel32", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern uint GetFinalPathNameByHandleW(SafeFileHandle h,System.Text.StringBuilder path,uint size,uint flags);
    public static string Identity(SafeFileHandle handle) {
        var info = new uint[13];
        if (!GetFileInformationByHandle(handle,info) || (info[0]&0x410)!=0x10 ||
            (info[11]==0 && info[12]==0)) throw new InvalidOperationException("profile-id");
        return info[7].ToString("x8")+info[11].ToString("x8")+info[12].ToString("x8");
    }
    public static SafeFileHandle Pin(string path, bool optional) {
        var handle = CreateFileW(path,0x80,3,IntPtr.Zero,3,0x02200000,IntPtr.Zero);
        int error = Marshal.GetLastWin32Error();
        try {
            if (optional && handle.IsInvalid && error==2) { handle.Dispose(); return null; }
            if (handle.IsInvalid && error==5) throw new UnauthorizedAccessException("profile-directory");
            var info = new uint[13];
            var name = new System.Text.StringBuilder(512);
            if (handle.IsInvalid || !GetFileInformationByHandle(handle,info) || (info[0]&0x410)!=0x10 ||
                GetFinalPathNameByHandleW(handle,name,512,0)!=path.Length+4 || name.ToString()!=@"\\?\"+path)
                throw new InvalidOperationException("profile-directory");
            return handle;
        } catch { handle.Dispose(); throw; }
    }
}
'@
    }
}

function Get-OfflineProfileObservation($AccountName,$AccountSid,$ExpectedLogon,[switch]$PowerShellTrial) {
    Set-StrictMode -Version Latest
    $ErrorActionPreference = 'Stop'
    if ($env:USERNAME -cne 'WDAGUtilityAccount' -or ![Environment]::Is64BitProcess -or
        $AccountSid -isnot [Security.Principal.SecurityIdentifier] -or
        $AccountName -isnot [string] -or $AccountName -cnotmatch '\ATafX[0-9a-f]{12}\z') { throw 'profile-context' }
    $runId = [guid]::ParseExact($Attempt,'D').ToString('N')
    if ($AccountName -cne ('TafX'+$runId.Substring(0,12))) { throw 'profile-attempt' }
    Initialize-OfflineProfileDirectory
    $list = $root = $directory = $null
    try {
        $list = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey('SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList',$false)
        $root = [OfflineProfileDirectory]::Pin('C:\Users',$false)
        $directory = [OfflineProfileDirectory]::Pin('C:\Users\'+$AccountName,$true)
        $sid = $AccountSid.Value
        $first = Read-OfflineProfileSample $AccountName $sid $list
        if ($first.Present -ne ($null -ne $directory)) { throw 'profile-changed' }
        if ($directory) {
            $acl = [IO.Directory]::GetAccessControl('C:\Users\'+$AccountName)
            $rules = $acl.GetAccessRules($true,$false,[Security.Principal.SecurityIdentifier])
            if (!($rules | Where-Object { $_.IdentityReference.Value -ceq $sid -and
                    $_.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow })) {
                throw 'profile-access'
            }
        }
        $last = Read-OfflineProfileSample $AccountName $sid $list
        Resolve-OfflineProfileObservation $AccountName $sid $ExpectedLogon $runId $first $last -PowerShellTrial:$PowerShellTrial
    } finally {
        if ($directory) { $directory.Dispose() }
        if ($root) { $root.Dispose() }
        if ($list) { $list.Dispose() }
    }
}

# Read only the fixed trial root. Pin() returns null only for ERROR_FILE_NOT_FOUND.
function Open-OfflineCopyDirectory($Path,$Optional) {
    [OfflineProfileDirectory]::Pin($Path,$Optional)
}

function Get-OfflineCopyIdentity($Handle) {
    [OfflineProfileDirectory]::Identity($Handle)
}

# Exact name only. No wildcard, descent, or opening the entry to infer its owner.
function Read-OfflineCopyEntry($ProfilePath) {
    [IO.Directory]::GetFileSystemEntries($ProfilePath,'TahtiapuriNative')
}

function Get-OfflineCopyName($ProfilePath) {
    $entries = @(Read-OfflineCopyEntry $ProfilePath)
    if ($entries.Length -eq 0) { return 'missing' }
    if ($entries.Length -eq 1 -and $entries[0] -ceq ($ProfilePath+'\TahtiapuriNative')) { return 'visible' }
    throw 'copy-name'
}

function Assert-OfflineCopyOwner($Path,$Sid) {
    $acl = [IO.Directory]::GetAccessControl($Path)
    if (!$acl.AreAccessRulesProtected -or
        $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -cne $Sid) { throw 'copy-owner' }
}

function Assert-OfflineCopyAccount($Name,$Sid,$Logon,$Description) {
    $user = Get-LocalUser -Name $Name -ErrorAction Stop
    $hives = [Microsoft.Win32.Registry]::Users.GetSubKeyNames()
    if ($hives -contains $Sid -or $hives -contains ($Sid+'_Classes') -or
        $user.Name -cne $Name -or $user.SID.Value -cne $Sid -or
        $user.Description -isnot [string] -or $user.Description -cne $Description -or
        $user.Enabled -isnot [bool] -or $user.Enabled -or
        $user.LastLogon -isnot [datetime] -or $user.LastLogon -ne $Logon) { throw 'copy-account' }
}

# The original profile must be established while registered. After release the
# registry key may be gone. Compare the pinned directories, never a path alone.
function Read-OfflineCopyState($Name,$AccountSid,$Logon,$Run,$AfterRelease,$Before,[switch]$PowerShellTrial) {
    Set-StrictMode -Version Latest
    $ErrorActionPreference = 'Stop'
    $root = $directory = $copy = $null
    try {
        $sid = $AccountSid.Value
        $description = Get-OfflineTrialDescription $Run -PowerShellTrial:$PowerShellTrial
        $profilePath = 'C:\Users\'+$Name
        $copyPath = $profilePath+'\TahtiapuriNative'
        if ($AfterRelease) {
            if ($Before -isnot [hashtable] -or $Before.State -isnot [string] -or
                $Before.State -cnotin 'present','absent','unknown' -or
                ![object]::Equals($Before.ProfileState,'present') -or
                $Before.NameState -isnot [string] -or $Before.NameState -cnotin 'visible','missing' -or
                (($Before.NameState -ceq 'missing') -ne ($Before.State -ceq 'absent')) -or
                ![object]::Equals($Before.Description,$description) -or
                ![object]::Equals($Before.Run,$Run) -or ![object]::Equals($Before.Sid,$sid) -or
                ![object]::Equals($Before.Logon,$Logon) -or
                $Before.RootId -isnot [string] -or $Before.RootId -cnotmatch '\A[0-9a-f]{24}\z' -or
                ($Before.State -ceq 'present' -and ($Before.CopyId -isnot [string] -or
                    $Before.CopyId -cnotmatch '\A[0-9a-f]{24}\z')) -or
                ($Before.State -cne 'present' -and $null -ne $Before.CopyId) -or
                $Before.ProfileId -isnot [string] -or $Before.ProfileId -cnotmatch '\A[0-9a-f]{24}\z') {
                throw 'copy-binding'
            }
            Assert-OfflineCopyAccount $Name $sid $Logon $description
        }
        $root = Open-OfflineCopyDirectory 'C:\Users' $false
        $rootId = Get-OfflineCopyIdentity $root
        if ($AfterRelease -and ![object]::Equals($Before.RootId,$rootId)) { throw 'copy-root' }
        $directory = Open-OfflineCopyDirectory $profilePath $AfterRelease
        $observation = @{State='unknown'; NameState='unknown'; ProfileState='unknown'}
        $copyId = $null
        $nameOnly = $AfterRelease -and $Before.State -ceq 'unknown'
        if ($null -eq $directory) {
            if (!$AfterRelease) { throw 'copy-profile' }
            Assert-OfflineCopyAccount $Name $sid $Logon $description
            $observation.ProfileState = 'absent'
            $observation.NameState = 'missing'
            if (!$nameOnly) { $observation.State = 'absent' }
            return $observation
        }
        $profileId = Get-OfflineCopyIdentity $directory
        if ($AfterRelease) {
            if ($Before.ProfileId -cne $profileId) { throw 'copy-profile' }
        } elseif ((Get-OfflineProfileObservation $Name $AccountSid $Logon -PowerShellTrial:$PowerShellTrial) -cne 'retained-unloaded') {
            throw 'copy-profile'
        }
        $observation.ProfileState = 'present'
        try {
            $firstName = Get-OfflineCopyName $profilePath
            $state = 'unknown'
            $denied = $false
            if (!$nameOnly) {
                try {
                    $copy = Open-OfflineCopyDirectory $copyPath $true
                    if ($null -ne $copy) { Assert-OfflineCopyOwner $copyPath $sid }
                } catch [UnauthorizedAccessException] { $denied = $true }
                catch { $state = 'invalid' }
                if (!$denied -and $state -cne 'invalid') {
                    if ($null -eq $copy) { $state = 'absent' }
                    else {
                        $copyId = Get-OfflineCopyIdentity $copy
                        $state = 'present'
                        if ($AfterRelease -and ($Before.State -cne 'present' -or
                            ![object]::Equals($Before.CopyId,$copyId))) { $state = 'invalid' }
                    }
                }
            }
            if ((Get-OfflineCopyName $profilePath) -cne $firstName) { throw 'copy-name-changed' }
        } catch { return $observation }
        Assert-OfflineCopyAccount $Name $sid $Logon $description
        if (!$nameOnly -and $state -cne 'invalid' -and
            (($firstName -ceq 'missing') -ne ($state -ceq 'absent'))) { return $observation }
        $observation.NameState = $firstName
        if ($state -ceq 'invalid') { return $observation }
        $observation.State = $state
        if (!$AfterRelease) {
            # Only a verified profile with a matching name sample can cross
            # release. Access denied allows a second name check only.
            $observation += @{Run=$Run; Sid=$sid; Logon=$Logon; Description=$description;
                RootId=$rootId; ProfileId=$profileId; CopyId=$copyId}
        }
        return $observation
    } finally {
        try { if ($null -ne $copy) { $copy.Dispose() } }
        finally {
            try { if ($null -ne $directory) { $directory.Dispose() } }
            finally { if ($null -ne $root) { $root.Dispose() } }
        }
    }
}

function Initialize-OfflineCopyObservation($AccountSid) {
    if ($env:USERNAME -cne 'WDAGUtilityAccount' -or ![Environment]::Is64BitProcess -or
        $AccountSid -isnot [Security.Principal.SecurityIdentifier]) { throw 'copy-context' }
    Initialize-OfflineProfileDirectory
}

# Keep the entire first result in the driver only. Export just State, NameState
# and ProfileState. Neither this observation nor an absence authorizes deletion.
function Get-OfflineCopyObservation($AccountName,$AccountSid,$ExpectedLogon,[switch]$AfterRelease,$Before,[switch]$PowerShellTrial) {
    Set-StrictMode -Version Latest
    $ErrorActionPreference = 'Stop'
    try {
        $run = [guid]::ParseExact($Attempt,'D').ToString('N')
        if ($run -cnotmatch '\A[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}\z' -or
            $AccountName -isnot [string] -or $AccountName -cne ('TafX'+$run.Substring(0,12)) -or
            $ExpectedLogon -isnot [datetime] -or $ExpectedLogon -le [datetime]::MinValue -or
            $AfterRelease.IsPresent -ne $PSBoundParameters.ContainsKey('Before')) { throw 'copy-context' }
        Initialize-OfflineCopyObservation $AccountSid
        $result = Read-OfflineCopyState $AccountName $AccountSid $ExpectedLogon $run $AfterRelease.IsPresent $Before -PowerShellTrial:$PowerShellTrial
        return $result
    } catch { return @{State='unknown'; NameState='unknown'; ProfileState='unknown'} }
}
