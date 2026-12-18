#pragma once
#include "../../../../apps/desktop/native/weather-routed-bootstrap.h"
#include <stdexcept>

namespace routed_cases {

inline unsigned check() {
    namespace routed = weather_bootstrap::routed;
    using weather_route::Phase;
    using weather_route::RequestRoute;
    using weather_route::RouteInterface;
    const weather_bootstrap::Processes owners{{{10, 100}, {20, 200}, {30, 300}}};
    constexpr UINT64 now = 5000;
    constexpr UINT64 end = 6500;
    const RouteInterface first{{1, 2}, 0x100000001ULL, 11};
    const RouteInterface second{{3, 4}, 0x200000001ULL, 12};
    const RequestRoute original{{1}, first};
    const RequestRoute moved{{2}, second};
    const RequestRoute repeated{{3}, first};

    unsigned rejected = 0;
    const auto require = [](bool ok) {
        if (!ok) throw std::runtime_error("routed-bootstrap-case");
    };
    const auto reject = [&](const auto& result) {
        require(!result);
        ++rejected;
    };
    const auto rejectWrite = [&](const auto& write) {
        try {
            (void)write();
        } catch (const WinError& error) {
            require(error.code == ERROR_INVALID_DATA);
            ++rejected;
            return;
        }
        throw std::runtime_error("routed-bootstrap-write");
    };

    const auto exercise = [&](const auto& expected, const auto& next, const auto& badTarget,
                              auto encode, auto decode, const auto& wrongMagic, Phase wrongPhase) {
        const auto roundTrip = [&](const auto& request, const RequestRoute& route, const RouteInterface& fresh) {
            const auto frame = encode(owners, request, route);
            const auto value = decode(frame, owners, now, request, route, fresh);
            require(value && encode(owners, *value, route) == frame);
            return frame;
        };
        const auto frame = roundTrip(expected, original, first);
        auto legacy = frame;
        legacy[routed::detail::version] = '1';
        require(!decode(legacy, owners, now, expected, original, first));
        roundTrip(next, moved, second);
        auto sameRoute = expected;
        sameRoute.lease = repeated.lease;
        roundTrip(sameRoute, repeated, first);

        for (std::size_t i = 0; i < frame.size(); ++i) {
            auto changed = frame;
            changed[i] ^= 1;
            reject(decode(changed, owners, now, expected, original, first));
        }

        // Change each trusted observation independently, then both. Keep the lease.
        const RequestRoute changedRoute{original.lease, second};
        reject(decode(frame, owners, now, expected, changedRoute, first));
        reject(decode(frame, owners, now, expected, original, second));
        reject(decode(frame, owners, now, expected, changedRoute, second));
        reject(decode(frame, owners, now, sameRoute, original, first));
        reject(decode(frame, owners, now, expected, repeated, first));
        reject(decode(frame, owners, now, sameRoute, repeated, first));

        auto shifted = expected;
        ++shifted.end;
        reject(decode(frame, owners, now, shifted, original, first));
        reject(decode(frame, owners, end, expected, original, first));
        reject(decode(frame, owners, end - weather_endpoint::maxAdmissionMs - 1, expected, original, first));
        for (std::size_t i = 0; i < owners.size(); ++i) {
            auto changed = owners;
            ++changed[i].id;
            reject(decode(frame, changed, now, expected, original, first));
            changed = owners;
            ++changed[i].created;
            reject(decode(frame, changed, now, expected, original, first));
        }

        auto purpose = frame;
        std::copy(wrongMagic.begin(), wrongMagic.end(), purpose.begin());
        purpose[routed::detail::version] = '2';
        reject(decode(purpose, owners, now, expected, original, first));
        auto phase = frame;
        const auto field = original.encode(wrongPhase);
        require(field.has_value());
        std::copy(field->begin(), field->end(), phase.end() - field->size());
        reject(decode(phase, owners, now, expected, original, first));
        reject(decode(frame, owners, now, badTarget, original, first));

        auto emptyGuid = first;
        emptyGuid.guid = {};
        auto unbound = expected;
        unbound.lease = {};
        auto duplicate = owners;
        duplicate[2] = duplicate[1];
        auto undated = expected;
        undated.end = 0;
        rejectWrite([&] { return encode(owners, expected, repeated); });
        rejectWrite([&] { return encode(owners, expected, RequestRoute{original.lease, emptyGuid}); });
        rejectWrite([&] { return encode(owners, unbound, RequestRoute{{}, first}); });
        rejectWrite([&] { return encode(duplicate, expected, original); });
        rejectWrite([&] { return encode(owners, undated, original); });
        rejectWrite([&] { return encode(owners, badTarget, original); });
    };

    const weather_dns::bootstrap::DohLookup lookup{
        {original.lease, weather_dns::doh::controlledPeer, first.luid, 0, 1, end},
        std::string(weather_dns::doh::controlledTemplate)};
    auto otherLookup = lookup;
    otherLookup.lease = moved.lease;
    otherLookup.interfaceLuid = second.luid;
    auto badLookup = lookup;
    badLookup.resolver = {};
    weather_dns::bootstrap::DohPacket legacyDns{};
    const auto dns = routed::encodeDoh(owners, lookup, original);
    std::copy_n(dns.begin(), legacyDns.size(), legacyDns.begin());
    require(!weather_dns::bootstrap::decodeDoh(legacyDns, owners, now));
    exercise(lookup, otherLookup, badLookup, routed::encodeDoh, routed::decodeDoh,
             weather_dns::bootstrap::magic, Phase::forecast);

    const weather_endpoint::Admission forecast{original.lease, {4, {11, 22, 33, 44}}, end};
    weather_bootstrap::Packet legacyForecast{};
    const auto fmi = routed::encodeForecast(owners, forecast, original);
    std::copy_n(fmi.begin(), legacyForecast.size(), legacyForecast.begin());
    require(!weather_bootstrap::decodeFixedRequest(legacyForecast, owners, now));
    auto otherForecast = forecast;
    otherForecast.lease = moved.lease;
    auto badForecast = forecast;
    badForecast.peer = {4, {127, 0, 0, 1}};
    exercise(forecast, otherForecast, badForecast, routed::encodeForecast, routed::decodeForecast,
             weather_bootstrap::magic, Phase::doh);

    // Keep the new lease and both new observations. Only the inner LUID is stale,
    // even in the expected lookup. The two LUIDs share their low 32 bits.
    auto stale = otherLookup;
    stale.interfaceLuid = first.luid;
    auto inner = weather_dns::bootstrap::encodeDoh(owners, stale);
    inner[routed::detail::version] = '2';
    auto mixed = routed::encodeDoh(owners, otherLookup, moved);
    std::copy(inner.begin(), inner.end(), mixed.begin());
    reject(routed::decodeDoh(mixed, owners, now, stale, moved, second));
    rejectWrite([&] { return routed::encodeDoh(owners, stale, moved); });

    // Per phase: 6 route/lease, 3 time, 6 owner, 3 purpose/target, 6 write.
    require(rejected == 659 + 133 + 2 * 24 + 2);
    return rejected;
}

} // namespace routed_cases
