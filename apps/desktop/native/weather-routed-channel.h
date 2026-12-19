#pragma once
#include "weather-bootstrap-channel.h"
#include "weather-dns-release.h"
#include "weather-routed-bootstrap.h"

namespace weather_bootstrap::routed {

// One original handle set from Channel::withOriginals, one phase, no fallback.
// Both observations come from outside the frame. The trusted route sampler
// receives only the destination from the independently retained request.
class Receiver final {
    Reader reader_;
    HANDLE file_, controller_, permit_, cancel_;
    weather_grant::OriginalOwners owners_;
    const weather_route::RequestRoute retained_;

    template<class Sample>
    weather_route::RouteInterface observe(const weather_endpoint::Peer& target, UINT64 end, Sample& sample) const {
        weather_grant::detail::remaining(cancel_, end);
        owners_.requireLive();
        const auto fresh = sample(target);
        if (!retained_.original.matches(fresh))
            throw WinError("weather-bootstrap-route-changed", ERROR_INVALID_DATA);
        owners_.requireLive();
        weather_grant::detail::remaining(cancel_, end);
        return fresh;
    }

public:
    Receiver(HANDLE file, HANDLE controller, HANDLE permit, HANDLE cancel, const weather_route::RequestRoute& retained)
        : file_(file), controller_(controller), permit_(permit), cancel_(cancel),
          owners_(controller, permit, GetProcessId(controller), GetProcessId(permit)), retained_(retained) {}

    // The release pipe contains the lease and EOF only. Relay handles, role
    // verification and external network policy remain the caller's responsibility.
    template<class Sample>
    void doh(HANDLE release, const weather_dns::bootstrap::DohLookup& expected, Sample&& sample) {
        const auto request = reader_.readAs<DohFrame>(file_, controller_, permit_,
            [&](const DohFrame& bytes, const Processes& live, UINT64 now) {
                // Authenticate the full request against retained state before
                // consulting Windows. Neither input can replace the other.
                const auto decoded = decodeDoh(bytes, live, now, expected, retained_, retained_.original);
                if (decoded) (void)observe(expected.resolver, expected.end, sample);
                return decoded;
            });
        weather_dns::worker::awaitRelease(release, request, cancel_, [&] {
            owners_.requireLive();
            weather_grant::detail::remaining(cancel_, request.end);
        });
        (void)observe(request.resolver, request.end, sample);
    }

    template<class Sample, class Operation>
    std::string forecast(HANDLE input, const weather_endpoint::Admission& expected,
                         Sample&& sample, Operation&& operate) {
        const auto request = reader_.readAs<ForecastFrame>(file_, controller_, permit_,
            [&](const ForecastFrame& bytes, const Processes& live, UINT64 now) {
                const auto decoded = decodeForecast(bytes, live, now, expected, retained_, retained_.original);
                if (decoded) (void)observe(expected.peer, expected.end, sample);
                return decoded;
            });
        return Channel::withGrant(input, cancel_, owners_, request, [&](const weather_grant::ActiveGrant& grant) {
            (void)observe(request.peer, request.end, sample);
            std::string result = operate(grant);
            (void)observe(request.peer, request.end, sample);
            return result;
        });
    }
};

} // namespace weather_bootstrap::routed
