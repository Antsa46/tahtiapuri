#pragma once
#include "owned-job.h"

namespace weather_wfp {

// One synthetic traffic process. This object must remain the sole holder of
// its unnamed Job: do not inherit or duplicate its handle. A duplicate
// of the ORIGINAL process handle is retained for ownership and shutdown.
class TrafficJob {
public:
    static constexpr SIZE_T memoryBytes = SIZE_T(64) * 1024 * 1024;
    struct ProcessCounts { DWORD total; DWORD active; DWORD terminatedByLimit; };

    // Optional diagnostic port is borrowed, noninherited, and must outlive this
    // object. Its completion key is this object's address; no Job handle leaves.
    explicit TrafficJob(HANDLE diagnosticsPort = nullptr) {
        windows_runtime::LocalMemory descriptor;
        auto security = windows_runtime::jobAttributes(owner_, descriptor);
        job_.value = CreateJobObjectW(&security, nullptr);
        if (!job_.value) throw WinError("weather-job-create");
        limits_.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE |
            JOB_OBJECT_LIMIT_ACTIVE_PROCESS | JOB_OBJECT_LIMIT_AFFINITY |
            JOB_OBJECT_LIMIT_PRIORITY_CLASS | JOB_OBJECT_LIMIT_JOB_MEMORY;
        limits_.BasicLimitInformation.ActiveProcessLimit = 1;
        limits_.BasicLimitInformation.Affinity = 1;
        limits_.BasicLimitInformation.PriorityClass = BELOW_NORMAL_PRIORITY_CLASS;
        limits_.JobMemoryLimit = memoryBytes;
        if (!SetInformationJobObject(job_.value, JobObjectExtendedLimitInformation, &limits_, sizeof(limits_)))
            throw WinError("weather-job-set-limits");
        if (diagnosticsPort) {
            DWORD flags = 0;
            if (!GetHandleInformation(diagnosticsPort, &flags) || (flags & HANDLE_FLAG_INHERIT))
                throw WinError("weather-job-diagnostic-port", ERROR_INVALID_HANDLE);
            JOBOBJECT_ASSOCIATE_COMPLETION_PORT association{this, diagnosticsPort};
            if (!SetInformationJobObject(job_.value, JobObjectAssociateCompletionPortInformation,
                    &association, sizeof(association))) throw WinError("weather-job-associate-port");
        }
        verify();
    }
    TrafficJob(const TrafficJob&) = delete;
    TrafficJob& operator=(const TrafficJob&) = delete;

    // One attempt only, including API failure. The attribute references member
    // storage: this object must outlive the attribute list and suspended create.
    void installForCreation(LPPROC_THREAD_ATTRIBUTE_LIST attributes) {
        if (creationArmed_ || original_.value || terminationAttempted_ || !attributes)
            throw WinError("weather-job-creation-state", ERROR_INVALID_STATE);
        creationArmed_ = true;
        verify();
        if (!UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_JOB_LIST,
                &job_.value, sizeof(job_.value), nullptr, nullptr))
            throw WinError("weather-job-creation-attribute");
    }

    // Call immediately after CreateProcess(CREATE_SUSPENDED), before resume.
    // The caller retains its handle. Once duplicated, this class retains the
    // original process even if a subsequent admission check throws.
    void attachOriginalBeforeResume(HANDLE process) {
        if (!creationArmed_ || original_.value || terminationAttempted_ || !process || process == INVALID_HANDLE_VALUE)
            throw WinError("weather-job-original-state", ERROR_INVALID_STATE);
        verify();
        BOOL member = FALSE;
        if (!IsProcessInJob(process, job_.value, &member) || !member)
            throw WinError("weather-job-original-member", ERROR_ACCESS_DENIED);
        if (!DuplicateHandle(GetCurrentProcess(), process, GetCurrentProcess(), &original_.value,
                SYNCHRONIZE | PROCESS_QUERY_INFORMATION, FALSE, 0))
            throw WinError("weather-job-original-handle");
        const auto state = accounting();
        DWORD flags = 0;
        if (!GetHandleInformation(original_.value, &flags) || (flags & HANDLE_FLAG_INHERIT) ||
                WaitForSingleObject(original_.value, 0) != WAIT_TIMEOUT ||
                state.ActiveProcesses != 1 || state.TotalProcesses != 1)
            throw WinError("weather-job-before-resume", ERROR_INVALID_DATA);
        DWORD_PTR affinity = 0, system = 0;
        if (!GetProcessAffinityMask(original_.value, &affinity, &system) || affinity != 1 ||
                GetPriorityClass(original_.value) != BELOW_NORMAL_PRIORITY_CLASS)
            throw WinError("weather-job-original-limits", ERROR_INVALID_DATA);
        admitted_ = true;
    }

    DWORD active() const {
        return accounting().ActiveProcesses;
    }

    ProcessCounts processCounts() const {
        const auto state = accounting();
        return {state.TotalProcesses, state.ActiveProcesses, state.TotalTerminatedProcesses};
    }

    // One best-effort witness for the fixed diagnostic fixture. The caller
    // retains the query-only handle and never signals a process by PID.
    HANDLE openOnlyUnexpectedMember() const {
        if(!original_.value||!admitted_||terminationAttempted_)
            throw WinError("weather-job-member-state",ERROR_INVALID_STATE);
        verify();
        struct Members {
            DWORD assigned;
            DWORD listed;
            ULONG_PTR ids[2];
        } members{};
        static_assert(offsetof(Members,ids)==offsetof(JOBOBJECT_BASIC_PROCESS_ID_LIST,ProcessIdList));
        if(!QueryInformationJobObject(job_.value,JobObjectBasicProcessIdList,&members,sizeof(members),nullptr))
            throw WinError("weather-job-member-list");
        if(members.assigned!=2||members.listed!=2)
            throw WinError("weather-job-member-count",ERROR_NOT_FOUND);
        const DWORD originalPid=GetProcessId(original_.value);
        if(!originalPid) throw WinError("weather-job-member-original");
        if((members.ids[0]==originalPid)==(members.ids[1]==originalPid))
            throw WinError("weather-job-member-original",ERROR_INVALID_DATA);
        const ULONG_PTR other=members.ids[members.ids[0]==originalPid?1:0];
        if(!other||other>MAXDWORD) throw WinError("weather-job-member-pid",ERROR_INVALID_DATA);
        Handle candidate(OpenProcess(SYNCHRONIZE|PROCESS_QUERY_LIMITED_INFORMATION,FALSE,static_cast<DWORD>(other)));
        if(!candidate.value) throw WinError("weather-job-member-open");
        BOOL isMember=FALSE;
        if(!IsProcessInJob(candidate.value,job_.value,&isMember))
            throw WinError("weather-job-member-job-query");
        if(!isMember||WaitForSingleObject(candidate.value,0)!=WAIT_TIMEOUT)
            throw WinError("weather-job-member-unconfirmed",ERROR_NOT_FOUND);
        const HANDLE result=candidate.value;
        candidate.value=nullptr;
        return result;
    }

    // Physical normal closure only; the caller separately validates exit code,
    // protocol receipts and pipe EOF. Missing admission never proves closure.
    DWORD requireNormalClose() const {
        if (!original_.value || !admitted_ || terminationAttempted_)
            throw WinError("weather-job-normal-state", ERROR_INVALID_STATE);
        const auto state = accounting();
        const DWORD wait = WaitForSingleObject(original_.value, 0);
        if (wait != WAIT_OBJECT_0)
            throw WinError("weather-job-original-unsignaled", wait == WAIT_FAILED ? GetLastError() : wait);
        if (state.ActiveProcesses != 0)
            throw WinError("weather-job-active-after-exit", state.ActiveProcesses);
        if (state.TotalProcesses != 1)
            throw WinError("weather-job-total-after-exit", state.TotalProcesses);
        DWORD exit = 0;
        if (!GetExitCodeProcess(original_.value, &exit)) throw WinError("weather-job-exit-code");
        return exit;
    }

    // Emergency closure can never become normal success. Even when attachment
    // failed, terminate/drain the owned Job, then reject absent original proof.
    void terminateAndWait(windows_runtime::TerminationBudget& budget) {
        terminationAttempted_ = true;
        budget.check();
        verify();
        budget.check();
        if (active() != 0) {
            budget.check();
            if (!TerminateJobObject(job_.value, 42)) throw WinError("weather-job-terminate");
        }
        for (;;) {
            budget.check();
            const DWORD count = active();
            budget.check();
            if (!original_.value) {
                if (count == 0) throw WinError("weather-job-original-missing", ERROR_INVALID_STATE);
            } else {
                const DWORD state = WaitForSingleObject(original_.value, 0);
                if (state != WAIT_OBJECT_0 && state != WAIT_TIMEOUT)
                    throw WinError("weather-job-original-wait", state == WAIT_FAILED ? GetLastError() : ERROR_INVALID_STATE);
                budget.check();
                if (count == 0 && state == WAIT_OBJECT_0) return;
            }
            budget.pause();
        }
    }

    void verify() const {
        windows_runtime::verifyJobSecurity(job_.value, owner_);
        DWORD flags = 0;
        if (!GetHandleInformation(job_.value, &flags) || (flags & HANDLE_FLAG_INHERIT))
            throw WinError("weather-job-inherited", ERROR_INVALID_DATA);
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION actual{};
        if (!QueryInformationJobObject(job_.value, JobObjectExtendedLimitInformation,
                &actual, sizeof(actual), nullptr)) throw WinError("weather-job-query-limits");
        const auto& basic = actual.BasicLimitInformation;
        if (basic.LimitFlags != limits_.BasicLimitInformation.LimitFlags ||
                basic.ActiveProcessLimit != 1 || basic.Affinity != 1 ||
                basic.PriorityClass != BELOW_NORMAL_PRIORITY_CLASS ||
                basic.PerProcessUserTimeLimit.QuadPart || basic.PerJobUserTimeLimit.QuadPart ||
                basic.MinimumWorkingSetSize || basic.MaximumWorkingSetSize ||
                actual.ProcessMemoryLimit || actual.JobMemoryLimit != memoryBytes)
            throw WinError("weather-job-limits", ERROR_INVALID_DATA);
    }

private:
    JOBOBJECT_BASIC_ACCOUNTING_INFORMATION accounting() const {
        verify();
        JOBOBJECT_BASIC_ACCOUNTING_INFORMATION state{};
        if (!QueryInformationJobObject(job_.value, JobObjectBasicAccountingInformation,
                &state, sizeof(state), nullptr)) throw WinError("weather-job-accounting");
        return state;
    }

    windows_runtime::Owner owner_;
    Handle job_;
    Handle original_;
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits_{};
    bool creationArmed_ = false;
    bool admitted_ = false;
    bool terminationAttempted_ = false;
};

} // namespace weather_wfp
