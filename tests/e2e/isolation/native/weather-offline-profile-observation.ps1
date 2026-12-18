# Included in the disconnected guest only. The driver owns the original
# attempt, enrolled SID and first disabled-account logon observation.
function Resolve-OfflineProfileObservation($Name,$Sid,$Logon,$Run,$First,$Last) {
    Set-StrictMode -Version Latest
    if ($Run -isnot [string] -or $Run -cnotmatch '\A[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}\z' -or
        $Name -isnot [string] -or $Name -cne ('TafX'+$Run.Substring(0,12)) -or
        $Sid -isnot [string] -or $Sid -cnotmatch '\AS-1-5-21-(?:[0-9]{1,10}-){3}[0-9]{4,10}\z' -or
        $Logon -isnot [datetime] -or $Logon -le [datetime]::MinValue) { throw 'profile-binding' }
    foreach ($sample in $First,$Last) {
        if ($sample -isnot [hashtable] -or $sample.Name -isnot [string] -or $sample.Name -cne $Name -or
            $sample.Sid -isnot [string] -or $sample.Sid -cne $Sid -or
            $sample.Description -isnot [string] -or $sample.Description -cne ('Tahtiapuri disposable trial '+$Run) -or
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

function Get-OfflineProfileObservation($AccountName,$AccountSid,$ExpectedLogon) {
    Set-StrictMode -Version Latest
    $ErrorActionPreference = 'Stop'
    if ($env:USERNAME -cne 'WDAGUtilityAccount' -or ![Environment]::Is64BitProcess -or
        $AccountSid -isnot [Security.Principal.SecurityIdentifier] -or
        $AccountName -isnot [string] -or $AccountName -cnotmatch '\ATafX[0-9a-f]{12}\z') { throw 'profile-context' }
    $runId = [guid]::ParseExact($Attempt,'D').ToString('N')
    if ($AccountName -cne ('TafX'+$runId.Substring(0,12))) { throw 'profile-attempt' }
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
    public static SafeFileHandle Pin(string path, bool optional) {
        var handle = CreateFileW(path,0x80,3,IntPtr.Zero,3,0x02200000,IntPtr.Zero);
        int error = Marshal.GetLastWin32Error();
        try {
            if (optional && handle.IsInvalid && error==2) { handle.Dispose(); return null; }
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
        Resolve-OfflineProfileObservation $AccountName $sid $ExpectedLogon $runId $first $last
    } finally {
        if ($directory) { $directory.Dispose() }
        if ($root) { $root.Dispose() }
        if ($list) { $list.Dispose() }
    }
}
