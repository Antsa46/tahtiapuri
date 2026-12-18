#pragma once
#include "../../../packages/windows-runtime/native/common.h"
#include "weather-grant.h"
#include "weather-owner.h"
#include <type_traits>

namespace weather_bootstrap { class Channel; }

namespace weather_grant {
namespace detail {

inline void waitForCancel(HANDLE cancel, DWORD milliseconds) {
    const auto status = WaitForSingleObject(cancel, milliseconds);
    if (status == WAIT_TIMEOUT) return;
    if (status == WAIT_OBJECT_0) throw WinError("weather-grant-pipe-cancelled", ERROR_CANCELLED);
    if (status == WAIT_FAILED) throw WinError("weather-grant-pipe-wait");
    throw WinError("weather-grant-pipe-wait", ERROR_INVALID_STATE);
}

inline DWORD remaining(HANDLE cancel, std::uint64_t end) {
    waitForCancel(cancel, 0);
    const auto now = GetTickCount64();
    if (end <= now) throw WinError("weather-grant-pipe-deadline", ERROR_TIMEOUT);
    if (end - now > weather_endpoint::maxAdmissionMs)
        throw WinError("weather-grant-pipe-packet", ERROR_INVALID_DATA);
    return static_cast<DWORD>(end - now);
}

} // namespace detail

// A synchronous borrow from the verified bootstrap channel. The channel owns
// the kernel handles until the operation and its final validity check finish.
class ActiveGrant final {
    friend class weather_bootstrap::Channel;
    ActiveGrant(const weather_endpoint::Admission& admission, HANDLE cancel, const OriginalOwners& owners)
        : admission_(admission), cancel_(cancel), owners_(owners) {}
    const weather_endpoint::Admission& admission_;
    HANDLE cancel_;
    const OriginalOwners& owners_;
public:
    ActiveGrant(const ActiveGrant&) = delete;
    ActiveGrant& operator=(const ActiveGrant&) = delete;
    const weather_endpoint::Admission& admission() const { return admission_; }
    HANDLE cancellation() const { return cancel_; }
    void requireLive() const {
        detail::remaining(cancel_, admission_.end);
        owners_.requireLive();
        detail::remaining(cancel_, admission_.end);
    }
};

// The launcher owns both ends of a private anonymous pipe before transferring
// the sole read handle. Both borrowed handles and the expected grant stay
// stable for the call. The caller keeps an independent process deadline.
template<class RequireOwners>
weather_endpoint::Admission readPipe(HANDLE input, HANDLE cancel,
                                    const weather_endpoint::Admission& expected,
                                    RequireOwners&& requireOwners) {
    static_assert(std::is_void_v<std::invoke_result_t<RequireOwners&>>,
        "Grant ownership checks must fail by throwing.");
    if (!input || input == INVALID_HANDLE_VALUE || !cancel || cancel == INVALID_HANDLE_VALUE ||
        input == cancel || GetFileType(input) != FILE_TYPE_PIPE)
        throw WinError("weather-grant-pipe-invalid", ERROR_INVALID_HANDLE);
    const auto check = [&] {
        detail::remaining(cancel, expected.end);
        requireOwners();
        return detail::remaining(cancel, expected.end);
    };

    Collector collector;
    weather_endpoint::AdmissionPacket pending{};
    for (;;) {
        check();
        DWORD available = 0;
        if (!PeekNamedPipe(input, nullptr, 0, nullptr, &available, nullptr)) {
            const auto error = GetLastError();
            check();
            if (error != ERROR_BROKEN_PIPE) throw WinError("weather-grant-pipe-peek", error);
            const auto grant = collector.finish(expected, GetTickCount64());
            check();
            if (!grant) throw WinError("weather-grant-pipe-packet", ERROR_INVALID_DATA);
            return *grant;
        }

        const auto budget = check();
        if (!available) {
            detail::waitForCancel(cancel, std::min<DWORD>(budget, 5));
            continue;
        }
        if (available > pending.size()) throw WinError("weather-grant-pipe-packet", ERROR_INVALID_DATA);

        DWORD received = 0;
        const BOOL read = ReadFile(input, pending.data(), available, &received, nullptr);
        const auto error = read ? ERROR_SUCCESS : GetLastError();
        check();
        if (!read) throw WinError("weather-grant-pipe-read", error);
        if (!received || received > available || !collector.push(pending.data(), received))
            throw WinError("weather-grant-pipe-packet", ERROR_INVALID_DATA);
    }
}

// The currently shipped offline fixtures use no external owner process.
inline weather_endpoint::Admission readPipe(HANDLE input, HANDLE cancel,
                                            const weather_endpoint::Admission& expected) {
    return readPipe(input, cancel, expected, [] {});
}

} // namespace weather_grant
