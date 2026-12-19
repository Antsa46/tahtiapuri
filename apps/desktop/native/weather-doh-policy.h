#pragma once
#include "weather-endpoint.h"
#include <string_view>

namespace weather_dns::doh {
#if defined(TAHTIAPURI_FMI_CLOUDFLARE_FIELD) && defined(TAHTIAPURI_FMI_PRIVATE_DOH_FIXTURE)
#error Select exactly one DNS field policy.
#endif

#ifdef TAHTIAPURI_FMI_CLOUDFLARE_FIELD
inline constexpr std::string_view controlledTemplate = "https://cloudflare-dns.com/dns-query";
#else
inline constexpr std::string_view controlledTemplate = "https://resolver.example.invalid/dns-query";
#endif

// DNS wire types A and AAAA. The external field permits one IPv4 lookup.
constexpr bool allowsQuestionType(std::uint16_t type) {
#ifdef TAHTIAPURI_FMI_CLOUDFLARE_FIELD
    return type == 1;
#else
    return type == 1 || type == 28;
#endif
}

inline bool loopback(const weather_endpoint::Peer& peer) {
    constexpr weather_endpoint::Peer v4{4,{127,0,0,1}};
    constexpr weather_endpoint::Peer v6{6,{0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1}};
    return (peer.family == 4 && peer.address == v4.address) ||
           (peer.family == 6 && peer.address == v6.address);
}

// Endpoints are selected at build time. IPC cannot supply another resolver.
// The standalone route test uses only the numeric address for local OS
// lookups. Its URI stays .invalid and the real worker excludes this build.
#if defined(TAHTIAPURI_FMI_CLOUDFLARE_FIELD) || defined(TAHTIAPURI_FMI_PRIVATE_DOH_FIXTURE) || defined(TAHTIAPURI_OFFLINE_ROUTE_MESSAGES)
#if defined(TAHTIAPURI_FMI_CLOUDFLARE_FIELD) || defined(TAHTIAPURI_OFFLINE_ROUTE_MESSAGES)
inline constexpr weather_endpoint::Peer controlledPeer{4,{1,1,1,1}};
#else
inline constexpr weather_endpoint::Peer controlledPeer{4,{192,0,2,53}};
#endif
inline bool allowsPeer(const weather_endpoint::Peer& peer) {
    return peer.family == 4 && peer.address == controlledPeer.address;
}
#else
inline constexpr weather_endpoint::Peer controlledPeer{4,{127,0,0,1}};
inline bool allowsPeer(const weather_endpoint::Peer& peer) { return loopback(peer); }
#endif
}
