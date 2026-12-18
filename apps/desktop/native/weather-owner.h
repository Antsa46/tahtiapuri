#pragma once
#include "../../../packages/windows-runtime/native/common.h"

namespace weather_grant {

struct OwnerWitnessApi {
    DWORD (WINAPI* processId)(HANDLE);
    DWORD (WINAPI* currentId)();
    DWORD (WINAPI* wait)(HANDLE, DWORD);
};

inline constexpr OwnerWitnessApi windowsOwnerWitness{GetProcessId, GetCurrentProcessId, WaitForSingleObject};

// The trusted launcher supplies independently verified process identities and
// original kernel handles (SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION).
// The owner of those handles must retain them without replacement for this
// object's lifetime. This checks liveness at each sample. Authentication,
// live WFP readback and the watchdog belong to the launcher.
class OriginalOwners {
public:
    explicit OriginalOwners(HANDLE controller, HANDLE permitOwner,
                            DWORD controllerPid, DWORD permitPid,
                            OwnerWitnessApi api = windowsOwnerWitness)
        : controller_(controller), permitOwner_(permitOwner), controllerPid_(controllerPid),
          permitPid_(permitPid), api_(api) {
        requireLive();
    }

    void requireLive() const {
        if (!api_.processId || !api_.currentId || !api_.wait ||
                !controller_ || controller_ == INVALID_HANDLE_VALUE || !permitOwner_ ||
                permitOwner_ == INVALID_HANDLE_VALUE || controller_ == permitOwner_ ||
                !controllerPid_ || !permitPid_ || controllerPid_ == permitPid_)
            throw WinError("weather-owner-identity", ERROR_INVALID_HANDLE);
        const auto self = api_.currentId();
        if (!self || self == controllerPid_ || self == permitPid_ ||
                api_.processId(controller_) != controllerPid_ || api_.processId(permitOwner_) != permitPid_)
            throw WinError("weather-owner-identity", ERROR_INVALID_HANDLE);
        checkRunning(controller_);
        checkRunning(permitOwner_);
    }

private:
    void checkRunning(HANDLE original) const {
        const auto state = api_.wait(original, 0);
        if (state == WAIT_TIMEOUT) return;
        if (state == WAIT_OBJECT_0) throw WinError("weather-owner-exited", ERROR_OPERATION_ABORTED);
        if (state == WAIT_FAILED) throw WinError("weather-owner-wait");
        throw WinError("weather-owner-wait", ERROR_INVALID_STATE);
    }

    const HANDLE controller_;
    const HANDLE permitOwner_;
    const DWORD controllerPid_;
    const DWORD permitPid_;
    const OwnerWitnessApi api_;
};

} // namespace weather_grant
