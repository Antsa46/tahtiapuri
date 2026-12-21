    // Included only inside the disconnected pilot's existing OfflineRecoveryJob.
    // These samples confer no rights to release, stop, or clean anything.
    [DllImport("kernel32.dll", EntryPoint="QueryInformationJobObject", ExactSpelling=true)]
    static extern bool ReadPilotMembers(SafeFileHandle h, int kind, [Out] long[] list, int size, out int used);
    [DllImport("kernel32.dll", ExactSpelling=true)]
    static extern SafeProcessHandle OpenProcess(uint rights, bool inherit, uint id);
    [DllImport("kernel32.dll", ExactSpelling=true, CharSet=CharSet.Unicode)]
    static extern bool QueryFullProcessImageNameW(SafeProcessHandle process, uint flags,
        System.Text.StringBuilder path, ref int length);
    [DllImport("advapi32.dll", ExactSpelling=true)]
    static extern bool OpenProcessToken(SafeProcessHandle process, uint rights, out SafeAccessTokenHandle token);
    [DllImport("advapi32.dll", ExactSpelling=true)]
    static extern bool GetTokenInformation(SafeAccessTokenHandle token, int kind, IntPtr data, int length, out int used);
    [DllImport("userenv.dll", ExactSpelling=true, CharSet=CharSet.Unicode)]
    static extern int DeriveAppContainerSidFromAppContainerName(string name, out IntPtr sid);
    [DllImport("advapi32.dll", ExactSpelling=true)]
    static extern IntPtr FreeSid(IntPtr sid);

    // Compare SIDs as values. Neither the SID nor the stage, image or PID is exported.
    static System.Security.Principal.SecurityIdentifier PilotSid(SafeAccessTokenHandle token, int kind) {
        const int size = 128; // TOKEN_USER header and SECURITY_MAX_SID_SIZE on x64
        var data = Marshal.AllocHGlobal(size);
        try {
            int used;
            if (!GetTokenInformation(token, kind, data, size, out used) || used < 16 || used > size)
                throw new InvalidDataException("pilot-token");
            var sid = Marshal.ReadIntPtr(data);
            long start = checked(sid.ToInt64() - data.ToInt64());
            if (start < (kind == 1 ? 16 : 8) || start > used - 8)
                throw new InvalidDataException("pilot-sid");
            int count = Marshal.ReadByte(sid, 1);
            if (Marshal.ReadByte(sid) != 1 || count > 15 || start + 8 + count * 4 > used)
                throw new InvalidDataException("pilot-sid-length");
            return new System.Security.Principal.SecurityIdentifier(sid);
        } finally { Marshal.FreeHGlobal(data); }
    }

    static bool PilotProfile(string prefix, string stage, System.Security.Principal.SecurityIdentifier actual) {
        IntPtr sid;
        if (DeriveAppContainerSidFromAppContainerName(prefix + stage, out sid) != 0 || sid == IntPtr.Zero)
            throw new InvalidDataException("pilot-profile");
        try { return actual.Equals(new System.Security.Principal.SecurityIdentifier(sid)); }
        finally { FreeSid(sid); }
    }

    sealed class ModelSample {
        readonly string root;
        string stage;
        public SafeProcessHandle Broker, Worker;

        public ModelSample(string root) { this.root = root; }

        public void Add(string path, SafeProcessHandle process) {
            const string broker = @"\launcher\model-broker.exe", worker = @"\package\model-worker.exe";
            bool isBroker = path.EndsWith(@"\model-broker.exe", StringComparison.OrdinalIgnoreCase);
            if (!isBroker && !path.EndsWith(@"\model-worker.exe", StringComparison.OrdinalIgnoreCase)) return;
            string tail = isBroker ? broker : worker;
            if (!path.StartsWith(root, StringComparison.Ordinal) || path.Length != root.Length + 32 + tail.Length ||
                !path.EndsWith(tail, StringComparison.Ordinal))
                throw new InvalidDataException("pilot-image");
            string id = path.Substring(root.Length, 32);
            if (!System.Text.RegularExpressions.Regex.IsMatch(id, @"\A[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}\z") ||
                (stage != null && stage != id) || (isBroker ? Broker != null : Worker != null))
                throw new InvalidDataException("pilot-image-set");
            stage = id;
            if (isBroker) Broker = process;
            else Worker = process;
        }

        public bool IsCuda(System.Security.Principal.SecurityIdentifier profile) {
            if (PilotProfile("tahtiapuri.model.", stage, profile)) return false;
            if (PilotProfile("tahtiapuri.cuda.", stage, profile)) return true;
            throw new InvalidDataException("pilot-profile-stage");
        }
    }

    string modelRoot;
    System.Security.Principal.SecurityIdentifier modelAccount;
    bool expectCuda, inconclusive, cpuSeen, cudaSeen;
    public bool ModelCpuAccount { get { return cpuSeen && !inconclusive; } }
    public bool ModelCudaAccount { get { return cudaSeen && !inconclusive; } }

    public void BeginModelAccount(System.Security.Principal.SecurityIdentifier account,
                                  string name, string leaf, bool paired) {
        if (modelRoot != null || account == null || !account.IsAccountSid() ||
            !System.Text.RegularExpressions.Regex.IsMatch(name, @"\ATafX[0-9a-f]{12}\z") ||
            !System.Text.RegularExpressions.Regex.IsMatch(leaf, @"\Adesktop-app-[0-9a-f]{32}\z") ||
            InitialActive != 1 || InitialTotal != 1 || !LiveMember(supervisor.SafeHandle))
            throw new InvalidDataException("pilot-enrollment");
        modelRoot = @"C:\Users\" + name + @"\TahtiapuriNative\" + leaf + @"\data\native-model\";
        modelAccount = account;
        expectCuda = paired;
    }

    bool SameSnapshot(SafeProcessHandle process) {
        return LiveMember(process) && LiveMember(supervisor.SafeHandle);
    }

    // Only the assigned members of this unnamed Job. A concurrent process exit
    // can discard a poll. A conflicting identity invalidates the entire run.
    public void ObserveModelAccount() {
        if (inconclusive) return;
        var handles = new List<SafeProcessHandle>();
        try {
            if (modelAccount == null) throw new InvalidDataException("pilot-account");
            VerifyLimits();
            var before = Counts();
            if (before.Active < 3 || !LiveMember(supervisor.SafeHandle)) return;
            var ids = new long[65]; // two DWORDs followed by at most 64 ULONG_PTRs
            int used;
            if (!ReadPilotMembers(job, 3, ids, ids.Length * 8, out used) ||
                used < 8 || used > ids.Length * 8) throw new InvalidDataException("pilot-list");
            uint count = (uint)(ids[0] >> 32);
            if (count == 0 || count > 64 || count != (uint)ids[0] || used < 8 + count * 8)
                throw new InvalidDataException("pilot-list-size");
            if (count != before.Active) return;

            var sample = new ModelSample(modelRoot);
            var members = new HashSet<uint>();
            for (int i = 1; i <= count; i++) {
                uint id = checked((uint)ids[i]);
                if (id == 0 || !members.Add(id)) throw new InvalidDataException("pilot-list-member");
                if (id == (uint)supervisor.Id) continue;
                var process = OpenProcess(ObserveOnly, false, id);
                handles.Add(process);
                if (process.IsInvalid || GetProcessId(process) != id || !LiveMember(process)) return;
                var path = new System.Text.StringBuilder(512);
                int length = path.Capacity;
                if (!QueryFullProcessImageNameW(process, 0, path, ref length) ||
                    length <= 0 || path.Length != length || !LiveMember(process)) return;
                sample.Add(path.ToString(), process);
            }
            if (!members.Contains((uint)supervisor.Id) || sample.Broker == null || sample.Worker == null ||
                !SameSnapshot(sample.Broker) || !SameSnapshot(sample.Worker)) return;
            bool cuda;
            using (var broker = ModelToken(sample.Broker))
            using (var worker = ModelToken(sample.Worker)) {
                if (!modelAccount.Equals(PilotSid(broker, 1)) || !modelAccount.Equals(PilotSid(worker, 1)))
                    throw new InvalidDataException("pilot-account-mismatch");
                cuda = sample.IsCuda(PilotSid(worker, 31)); // TokenAppContainerSid
            }
            var after = Counts();
            if (before.Active != after.Active || before.Total != after.Total ||
                !SameSnapshot(sample.Broker) || !SameSnapshot(sample.Worker)) return;
            if (cuda) {
                if (!expectCuda || !cpuSeen) throw new InvalidDataException("pilot-cuda-order");
                cudaSeen = true;
            } else {
                if (cudaSeen) throw new InvalidDataException("pilot-cpu-order");
                cpuSeen = true;
            }
        } catch (Exception) {
            // No retries with more rights. The outer supervisor still owns cleanup.
            inconclusive = true;
        } finally {
            foreach (var handle in handles) handle.Dispose();
        }
    }

    static SafeAccessTokenHandle ModelToken(SafeProcessHandle process) {
        SafeAccessTokenHandle token;
        if (!OpenProcessToken(process, 8, out token) || token == null || token.IsInvalid) {
            if (token != null) token.Dispose();
            throw new InvalidDataException("pilot-query");
        }
        return token; // TOKEN_QUERY only
    }
