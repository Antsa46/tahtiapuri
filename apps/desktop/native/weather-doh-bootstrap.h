#pragma once
#include "weather-dns-bootstrap.h"
#include "weather-doh-policy.h"

namespace weather_dns::bootstrap {

// Distinct packet size and purpose. Keep the existing UDP record and all its
// owner, numeric loopback, interface, lifetime and lease checks intact.
struct DohLookup : Lookup {
    std::string uri;
};
inline constexpr std::array<BYTE,8> dohMagic{'T','H','F','M','I','E','0','1'};
inline constexpr size_t maxUri = 512;
using DohPacket = std::array<BYTE, Packet{}.size() + 2 + maxUri>;
static_assert(DohPacket{}.size() != weather_bootstrap::Packet{}.size());

inline DohPacket encodeDoh(const weather_bootstrap::Processes& processes, const DohLookup& value) {
    if (!doh::allowsQuestionType(value.queryType) || !doh::allowsPeer(value.resolver) || value.transaction || value.uri != doh::controlledTemplate)
        throw WinError("weather-doh-packet-policy", ERROR_INVALID_DATA);
    const auto base = encode(processes,value);
    DohPacket result{};
    std::copy(base.begin(),base.end(),result.begin());
    std::copy(dohMagic.begin(),dohMagic.end(),result.begin());
    weather_bootstrap::detail::encodeNumber(result,base.size(),value.uri.size(),2);
    std::copy(value.uri.begin(),value.uri.end(),result.begin()+base.size()+2);
    return result;
}

inline std::optional<DohLookup> decodeDoh(const DohPacket& bytes, const weather_bootstrap::Processes& owners, UINT64 now) {
    if (!std::equal(dohMagic.begin(),dohMagic.end(),bytes.begin())) return std::nullopt;
    Packet base{};
    std::copy_n(bytes.begin(),base.size(),base.begin());
    std::copy(magic.begin(),magic.end(),base.begin());
    auto value = detail::decodeLookup(base,owners,now,doh::allowsPeer);
    if (!value || !doh::allowsQuestionType(value->queryType) || value->transaction != 0) return std::nullopt;
    const auto length = weather_bootstrap::detail::decodeNumber(bytes,base.size(),2);
    const auto first = bytes.begin()+base.size()+2;
    if (!length || length > maxUri || !std::all_of(first+length,bytes.end(),[](BYTE b){ return !b; }))
        return std::nullopt;
    std::string uri(first,first+length);
    if (uri != doh::controlledTemplate) return std::nullopt;
    return DohLookup{*value,std::move(uri)};
}
}
