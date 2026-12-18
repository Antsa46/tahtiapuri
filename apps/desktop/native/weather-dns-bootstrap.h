#pragma once
#include "weather-bootstrap.h"
#include "weather-doh-policy.h"

namespace weather_dns::bootstrap {

struct Lookup {
    std::array<BYTE, 16> lease{};
    weather_endpoint::Peer resolver{};
    UINT64 interfaceLuid{};
    WORD transaction{};
    WORD queryType{};
    UINT64 end{};
};
inline constexpr std::array<BYTE,8> magic{'T','H','F','M','I','D','0','1'};
constexpr size_t offset = weather_bootstrap::grantOffset;
using Packet = std::array<BYTE, offset + 53>;
static_assert(Packet{}.size() != weather_bootstrap::Packet{}.size());

inline Packet encode(const weather_bootstrap::Processes& processes, const Lookup& value) {
    using weather_bootstrap::detail::encodeNumber;
    Packet bytes{};
    std::copy(magic.begin(), magic.end(), bytes.begin());
    weather_bootstrap::detail::writeProcesses(bytes, processes);
    std::copy(value.lease.begin(), value.lease.end(), bytes.begin()+offset);
    bytes[offset+16] = value.resolver.family;
    std::copy(value.resolver.address.begin(), value.resolver.address.end(), bytes.begin()+offset+17);
    encodeNumber(bytes,offset+33,value.interfaceLuid,8);
    encodeNumber(bytes,offset+41,value.transaction,2);
    encodeNumber(bytes,offset+43,value.queryType,2);
    encodeNumber(bytes,offset+45,value.end,8);
    return bytes;
}

namespace detail {
template<class PeerPolicy>
inline std::optional<Lookup> decodeLookup(const Packet& bytes, const weather_bootstrap::Processes& original,
                                          UINT64 now, PeerPolicy allowsPeer) {
    using weather_bootstrap::detail::decodeNumber;
    if (!std::equal(magic.begin(),magic.end(),bytes.begin()) ||
        !weather_bootstrap::detail::sameProcesses(bytes,original)) return std::nullopt;
    Lookup value{};
    std::copy_n(bytes.begin()+offset,value.lease.size(),value.lease.begin());
    value.resolver.family = bytes[offset+16];
    std::copy_n(bytes.begin()+offset+17,16,value.resolver.address.begin());
    value.interfaceLuid = decodeNumber(bytes,offset+33,8);
    value.transaction = static_cast<WORD>(decodeNumber(bytes,offset+41,2));
    value.queryType = static_cast<WORD>(decodeNumber(bytes,offset+43,2));
    value.end = decodeNumber(bytes,offset+45,8);
    if (!allowsPeer(value.resolver) || !value.interfaceLuid ||
        (value.queryType != 1 && value.queryType != 28) ||
        std::none_of(value.lease.begin(),value.lease.end(),[](BYTE b){ return b!=0; }) ||
        value.end <= now || value.end-now > weather_endpoint::maxAdmissionMs) return std::nullopt;
    return value;
}
} // namespace detail

inline std::optional<Lookup> decode(const Packet& bytes, const weather_bootstrap::Processes& original, UINT64 now) {
    return detail::decodeLookup(bytes,original,now,doh::loopback);
}
}
