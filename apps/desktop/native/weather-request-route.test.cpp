#include "weather-request-route.h"
#include "weather-grant.h"
#include <algorithm>
#include <cstdlib>

static void check(bool passed) {
    if (!passed) std::abort();
}

// Exercise the two existing checks together, using only in-memory inputs.
// In particular, two independently consistent records may belong to
// different leases even when the network interface did not change.
static void checkForecastPair(const weather_route::RequestRoute& first,
                              const weather_route::RequestRoute& second) {
    using weather_route::Phase;
    using weather_endpoint::Admission;
    // Same synthetic raw bytes as the portable admission tests. No I/O.
    constexpr weather_endpoint::Peer peer{4, {8, 8, 4, 4}};
    const Admission a{first.lease, peer, 2000}, b{second.lease, peer, 2000};
    const auto joined = [](const weather_route::RequestRoute& route, const auto& field,
                           const weather_route::RouteInterface& observed,
                           const Admission& expected, const Admission& sent, std::uint64_t now) {
        const auto packet = weather_grant::encode(sent);
        weather_grant::Collector reader;
        check(reader.push(packet.data(), packet.size()));
        const auto decoded = reader.finish(expected, now);
        return decoded && route.matches(field, Phase::forecast, decoded->lease, observed);
    };
    const auto one = first.encode(Phase::forecast).value();
    const auto two = second.encode(Phase::forecast).value();
    const auto current = first.original;
    check(joined(first, one, current, a, a, 1999));
    check(joined(second, two, second.original, b, b, 1999));
    check(!joined(first, one, current, b, b, 1999));
    check(!joined(second, two, second.original, a, a, 1999));
    check(!joined(first, two, current, a, a, 1999));
    check(!joined(first, one, current, a, b, 1999));
    check(!joined(first, one, current, a, a, 2000));
    auto changed = current;
    ++changed.luid;
    check(!joined(first, one, changed, a, a, 1999));
    auto other = a;
    ++other.peer.address[3];
    check(!joined(first, one, current, a, other, 1999));
    check(!joined(first, first.encode(Phase::doh).value(), current, a, a, 1999));
}

int main() {
    using namespace weather_route;
    constexpr Lease first{0x10, 0x20}, second{0x10, 0x21};
    constexpr RouteInterface a{{0xa0, 0x01}, 0x8877665544332211ULL, 0x12345678};
    constexpr RouteInterface b{{0xb0, 0x02}, 0x1020304050607080ULL, 9};
    constexpr RequestRoute route{first, a};
    const auto dns = route.encode(Phase::doh).value();
    const auto forecast = route.encode(Phase::forecast).value();
    check(dns.size() == 48 && dns[0] == 'T' && dns[1] == 'R' && dns[2] == 1 &&
          dns[3] == 1 && forecast[3] == 2 && dns[4] == 0x10 && dns[20] == 0xa0 &&
          dns[36] == 0x11 && dns[43] == 0x88 && dns[44] == 0x78 && dns[47] == 0x12);

    constexpr weather_endpoint::Admission grant{first, {4, {192, 0, 2, 1}}, 2000};
    constexpr auto legacy = weather_grant::encode(grant);
    check(!route.matches(legacy, Phase::forecast, grant.lease, a));
    check(!route.matches(std::array<std::uint8_t, 0>{}, Phase::doh, first, a));
    constexpr auto unknown = static_cast<Phase>(3);
    check(!route.encode(unknown));
    check(!route.matches(dns, unknown, first, a));
    check(!RequestRoute{{}, a}.encode(Phase::doh));
    for (const RouteInterface invalid : {
            RouteInterface{{}, a.luid, a.index},
            RouteInterface{a.guid, 0, a.index},
            RouteInterface{a.guid, a.luid, 0}}) {
        const RequestRoute missing{first, invalid};
        check(!missing.encode(Phase::forecast));
        check(!missing.matches(forecast, Phase::forecast, first, invalid));
    }

    constexpr RequestRoute next{second, b};
    checkForecastPair(route, next);
    checkForecastPair(route, RequestRoute{second, a});
    for (const auto phase : {Phase::doh, Phase::forecast}) {
        const auto field = route.encode(phase).value();
        check(route.matches(field, phase, grant.lease, a));
        check(!route.matches(field, phase == Phase::doh ? Phase::forecast : Phase::doh, first, a));
        check(!route.matches(field, phase, second, a));
        std::array<std::uint8_t, 47> truncated{};
        std::copy_n(field.begin(), truncated.size(), truncated.begin());
        check(!route.matches(truncated, phase, first, a));
        std::array<std::uint8_t, 49> extra{};
        std::copy(field.begin(), field.end(), extra.begin());
        check(!route.matches(extra, phase, first, a));
        for (std::size_t i = 0; i < field.size(); ++i) {
            auto changed = field;
            changed[i] ^= 1;
            check(!route.matches(changed, phase, first, a));
        }
        for (const RouteInterface changed : {
                RouteInterface{b.guid, a.luid, a.index},
                RouteInterface{a.guid, b.luid, a.index},
                RouteInterface{a.guid, a.luid, b.index}}) {
            check(!route.matches(field, phase, first, changed));
            const RequestRoute replacement{first, changed};
            check(!route.matches(replacement.encode(phase).value(), phase, first, changed));
        }
        check(next.matches(next.encode(phase).value(), phase, second, b));
        check(!next.matches(field, phase, second, b));
    }
}
