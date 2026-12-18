#pragma once
#include "weather-dns-bootstrap.h"
#include "weather-grant-pipe.h"

namespace weather_dns::worker {

// The owner releases this private input only after independent WFP readback.
// Early EOF, trailing data and an open pipe all fail before Winsock starts.
template<class Guard>
void awaitRelease(HANDLE input, const bootstrap::Lookup& permission, HANDLE cancel, Guard&& guard) {
    size_t read = 0;
    for (;;) {
        guard();
        DWORD available = 0;
        if (!PeekNamedPipe(input,nullptr,0,nullptr,&available,nullptr)) {
            const DWORD error = GetLastError();
            if (error != ERROR_BROKEN_PIPE || read != permission.lease.size())
                throw WinError("dns-release-eof",ERROR_INVALID_DATA);
            guard();
            return;
        }
        if (!available) {
            weather_grant::detail::waitForCancel(cancel, 1);
            continue;
        }
        if (available > permission.lease.size()-read) throw WinError("dns-release-size",ERROR_INVALID_DATA);
        std::array<BYTE,16> bytes{};
        DWORD got = 0;
        if (!ReadFile(input, bytes.data(), available, &got, nullptr))
            throw WinError("dns-release-read");
        if (!got || got > available)
            throw WinError("dns-release-count", ERROR_INVALID_DATA);
        if (!std::equal(bytes.begin(), bytes.begin()+got, permission.lease.begin()+read))
            throw WinError("dns-release-bytes", ERROR_INVALID_DATA);
        read += got;
    }
}

} // namespace weather_dns::worker
