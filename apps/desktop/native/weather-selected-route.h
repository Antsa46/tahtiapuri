#pragma once
#include "weather-request-route.h"
#include "common.h"
#include <iphlpapi.h>
#include <cstring>
#pragma comment(lib, "iphlpapi.lib")

namespace weather_route {

// Read the destination-specific Windows choice without opening a socket or
// supplying an interface preference. A missing identity is never a route.
inline RouteInterface observeSelected(const weather_endpoint::Peer& peer) {
    if (peer.family != 4 || !weather_endpoint::publicPeer(peer))
        throw WinError("weather-route-peer", ERROR_INVALID_PARAMETER);
    SOCKADDR_INET destination{}, source{};
    destination.Ipv4.sin_family = AF_INET;
    std::memcpy(&destination.Ipv4.sin_addr, peer.address.data(), sizeof(IN_ADDR));
    DWORD bestIndex = 0;
    const auto indexStatus = GetBestInterfaceEx(reinterpret_cast<SOCKADDR*>(&destination), &bestIndex);
    if (indexStatus) throw WinError("weather-best-interface", indexStatus);
    if (!bestIndex) throw WinError("weather-route-unavailable", ERROR_INVALID_DATA);
    MIB_IPFORWARD_ROW2 route{};
    const auto status = GetBestRoute2(nullptr, bestIndex, nullptr, &destination, 0, &route, &source);
    if (status) throw WinError("weather-route-selection", status);
    if (route.Loopback || !route.InterfaceLuid.Value || route.InterfaceIndex != bestIndex ||
        source.si_family != AF_INET || !source.Ipv4.sin_addr.s_addr)
        throw WinError("weather-route-unavailable", ERROR_ACCESS_DENIED);
    MIB_IF_ROW2 adapter{};
    adapter.InterfaceLuid = route.InterfaceLuid;
    const auto adapterStatus = GetIfEntry2(&adapter);
    if (adapterStatus) throw WinError("weather-route-adapter", adapterStatus);
    if (adapter.OperStatus != IfOperStatusUp || adapter.Type == IF_TYPE_SOFTWARE_LOOPBACK ||
        adapter.InterfaceIndex != route.InterfaceIndex || adapter.InterfaceLuid.Value != route.InterfaceLuid.Value)
        throw WinError("weather-route-identity", ERROR_ACCESS_DENIED);
    RouteInterface result{{}, route.InterfaceLuid.Value, route.InterfaceIndex};
    static_assert(sizeof(adapter.InterfaceGuid) == sizeof(result.guid));
    std::memcpy(result.guid.data(), &adapter.InterfaceGuid, sizeof(adapter.InterfaceGuid));
    if (result.guid == decltype(result.guid){})
        throw WinError("weather-route-identity", ERROR_INVALID_DATA);
    return result;
}

inline RouteInterface observePinned(const weather_endpoint::Peer& peer, const GUID& expected) {
    const auto observed = observeSelected(peer);
    if (std::memcmp(observed.guid.data(), &expected, sizeof(expected)) != 0)
        throw WinError("weather-route-identity", ERROR_ACCESS_DENIED);
    return observed;
}

inline NET_IFINDEX requireSelected(const weather_endpoint::Peer& peer, const GUID& expected, NET_IFINDEX requested = 0) {
    const auto observed = observePinned(peer, expected);
    if (requested && requested != observed.index)
        throw WinError("weather-route-unavailable", ERROR_ACCESS_DENIED);
    return observed.index;
}
}
