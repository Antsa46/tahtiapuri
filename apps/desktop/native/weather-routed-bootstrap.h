#pragma once
#include "weather-doh-bootstrap.h"
#include "weather-request-route.h"
#include <algorithm>
#include <utility>

namespace weather_bootstrap::routed {

namespace detail {

using Field = weather_route::RequestRoute::Field;
// Mark the prefix as version 02 too. Removing the suffix must not produce
// a valid version 01 bootstrap for either legacy reader.
constexpr std::size_t version = weather_bootstrap::magic.size() - 1;
static_assert(weather_dns::bootstrap::dohMagic[version] == '1' && requestMagic[version] == '1');

template<class Base>
using Frame = std::array<std::uint8_t, Base{}.size() + Field{}.size()>;

template<class Base>
inline Frame<Base> join(const Base& base, const Processes& owners, const weather_route::Lease& lease,
                        const weather_route::RequestRoute& retained, weather_route::Phase phase) {
    const auto field = retained.encode(phase);
    if (!field || retained.lease != lease || !weather_bootstrap::detail::sameProcesses(base, owners))
        throw WinError("weather-bootstrap-route", ERROR_INVALID_DATA);
    Frame<Base> frame{};
    const auto tail = std::copy(base.begin(), base.end(), frame.begin());
    frame[version] = '2';
    std::copy(field->begin(), field->end(), tail);
    return frame;
}

template<class Base>
inline std::pair<Base, Field> split(const Frame<Base>& frame) {
    std::pair<Base, Field> parts{};
    std::copy_n(frame.begin(), parts.first.size(), parts.first.begin());
    std::copy_n(frame.begin() + parts.first.size(), parts.second.size(), parts.second.begin());
    return parts;
}

} // namespace detail

// Use Reader::readAs with the exact frame type. No fallback to a shorter packet.
using DohFrame = detail::Frame<weather_dns::bootstrap::DohPacket>;
using ForecastFrame = detail::Frame<Packet>;
static_assert(DohFrame{}.size() == 659 && ForecastFrame{}.size() == 133);

[[nodiscard]] inline DohFrame encodeDoh(const Processes& owners,
        const weather_dns::bootstrap::DohLookup& expected, const weather_route::RequestRoute& retained) {
    if (!expected.end || expected.interfaceLuid != retained.original.luid)
        throw WinError("weather-bootstrap-doh-route", ERROR_INVALID_DATA);
    return detail::join(weather_dns::bootstrap::encodeDoh(owners, expected), owners, expected.lease,
                        retained, weather_route::Phase::doh);
}

[[nodiscard]] inline ForecastFrame encodeForecast(const Processes& owners,
        const weather_endpoint::Admission& expected, const weather_route::RequestRoute& retained) {
    if (!expected.end || !weather_endpoint::publicPeer(expected.peer))
        throw WinError("weather-bootstrap-forecast-target", ERROR_INVALID_DATA);
    auto packet = weather_bootstrap::encode(owners, expected);
    std::copy(requestMagic.begin(), requestMagic.end(), packet.begin());
    return detail::join(packet, owners, expected.lease, retained, weather_route::Phase::forecast);
}

// The controller retains the request and original route. The recipient samples
// the route to the expected destination independently of both frame components.
[[nodiscard]] inline std::optional<weather_dns::bootstrap::DohLookup> decodeDoh(
        const DohFrame& frame, const Processes& live, UINT64 now,
        const weather_dns::bootstrap::DohLookup& expected, const weather_route::RequestRoute& retained,
        const weather_route::RouteInterface& fresh) {
    if (frame[detail::version] != '2') return std::nullopt;
    auto [packet, field] = detail::split<weather_dns::bootstrap::DohPacket>(frame);
    packet[detail::version] = '1';
    auto value = weather_dns::bootstrap::decodeDoh(packet, live, now);
    if (!value || value->lease != expected.lease || value->end != expected.end ||
        value->resolver.family != expected.resolver.family || value->resolver.address != expected.resolver.address ||
        value->transaction != expected.transaction || value->queryType != expected.queryType ||
        value->uri != expected.uri || value->interfaceLuid != expected.interfaceLuid ||
        value->interfaceLuid != fresh.luid ||
        !retained.matches(field, weather_route::Phase::doh, value->lease, fresh)) return std::nullopt;
    return value;
}

// The forecast still needs the independent grant pipe and live owner checks.
[[nodiscard]] inline std::optional<weather_endpoint::Admission> decodeForecast(
        const ForecastFrame& frame, const Processes& live, UINT64 now,
        const weather_endpoint::Admission& expected, const weather_route::RequestRoute& retained,
        const weather_route::RouteInterface& fresh) {
    if (frame[detail::version] != '2') return std::nullopt;
    auto [packet, field] = detail::split<Packet>(frame);
    packet[detail::version] = '1';
    const auto value = weather_bootstrap::decodeFixedRequest(packet, live, now);
    if (!value || value->lease != expected.lease || value->end != expected.end ||
        value->peer.family != expected.peer.family || value->peer.address != expected.peer.address ||
        !retained.matches(field, weather_route::Phase::forecast, value->lease, fresh)) return std::nullopt;
    return value;
}

} // namespace weather_bootstrap::routed
