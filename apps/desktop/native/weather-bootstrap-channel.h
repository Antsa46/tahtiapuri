#pragma once
#include "weather-bootstrap.h"
#include "weather-grant-pipe.h"
#include "weather-owner.h"

namespace weather_bootstrap {

namespace routed { class Receiver; }

// Fixed 64-bit Windows offline pilot. The launcher duplicates these four
// handles directly into the original suspended process before sending values.
using ChildHandles = std::array<std::uint64_t, 4>; // file, controller, permit owner, cancellation
static_assert(sizeof(HANDLE) == sizeof(ChildHandles::value_type));

class Channel {
public:
    template<class Operation>
    static std::string withOriginals(HANDLE input, HANDLE output, HANDLE errors, Operation&& operate) {
        ChildHandles frame{};
        DWORD count = 0;
        if (!ReadFile(input, frame.data(), sizeof(frame), &count, nullptr) || count != sizeof(frame))
            throw WinError("weather-bootstrap-frame", ERROR_INVALID_DATA);
        std::array<HANDLE, 4> handles{};
        for (std::size_t index = 0; index < handles.size(); ++index) {
            const auto candidate = reinterpret_cast<HANDLE>(static_cast<ULONG_PTR>(frame[index]));
            DWORD flags = 0;
            if (!candidate || candidate == INVALID_HANDLE_VALUE || candidate == input || candidate == output ||
                candidate == errors || std::find(handles.begin(), handles.begin() + index, candidate) != handles.begin() + index ||
                !GetHandleInformation(candidate, &flags) || (flags & HANDLE_FLAG_INHERIT))
                throw WinError("weather-bootstrap-frame-handle", ERROR_INVALID_HANDLE);
            handles[index] = candidate;
        }
        const Handle file(handles[0]), controller(handles[1]), permit(handles[2]), cancel(handles[3]);
        const weather_grant::OriginalOwners owners(controller.value, permit.value,
            GetProcessId(controller.value), GetProcessId(permit.value));
        return operate(file.value, controller.value, permit.value, cancel.value, owners);
    }

    template<class Operation>
    static std::string https(HANDLE input, HANDLE file, HANDLE controller, HANDLE permit,
                             HANDLE cancel, const weather_grant::OriginalOwners& owners, Operation&& operate,
                             decltype(&decode) decodePacket = decode) {
        Reader bootstrap;
        const auto expected = bootstrap.readAs<Packet>(file, controller, permit, decodePacket);
        return withGrant(input, cancel, owners, expected, std::forward<Operation>(operate));
    }

private:
    friend class routed::Receiver;
    template<class Operation>
    static std::string withGrant(HANDLE input, HANDLE cancel, const weather_grant::OriginalOwners& owners,
                                 const weather_endpoint::Admission& expected, Operation&& operate) {
        const auto accepted = weather_grant::readPipe(input, cancel, expected, [&] { owners.requireLive(); });
        const weather_grant::ActiveGrant grant(accepted, cancel, owners);
        grant.requireLive();
        std::string result = operate(grant);
        grant.requireLive();
        return result;
    }

public:
    template<class Operation>
    static std::string run(HANDLE input, HANDLE output, HANDLE errors, Operation&& operate) {
        return withOriginals(input, output, errors, [&](HANDLE file, HANDLE controller, HANDLE permit,
                HANDLE cancel, const weather_grant::OriginalOwners& owners) {
            return https(input, file, controller, permit, cancel, owners, operate);
        });
    }
};

} // namespace weather_bootstrap
