#pragma once
#include "weather-endpoint.h"

namespace weather_route {

using Lease = decltype(weather_endpoint::Admission::lease);
enum class Phase : std::uint8_t { doh = 1, forecast = 2 };

struct RouteInterface {
    // Windows GUID memory order (Data1, Data2 and Data3 little-endian).
    std::array<std::uint8_t, 16> guid;
    std::uint64_t luid;
    std::uint32_t index;

    bool matches(const RouteInterface& other) const {
        return guid == other.guid && luid == other.luid && index == other.index;
    }
};

// One field inside the protected bootstrap, never a grant or a route selector.
// The trusted owner retains the original observation for this lease. The
// recipient checks the field against the enclosing lease and its own fresh
// observation for the destination. Neither observation comes from the field.
struct RequestRoute {
    const Lease lease;
    const RouteInterface original;

    using Field = std::array<std::uint8_t, 48>;

    [[nodiscard]] std::optional<Field> encode(Phase phase) const {
        if ((phase != Phase::doh && phase != Phase::forecast) || lease == Lease{} ||
            original.guid == decltype(original.guid){} || !original.luid || !original.index)
            return std::nullopt;

        // Tag, version, phase, lease, GUID, then little-endian LUID and index.
        Field field{'T', 'R', 1, static_cast<std::uint8_t>(phase)};
        for (std::size_t i = 0; i < lease.size(); ++i) field[4+i] = lease[i];
        for (std::size_t i = 0; i < original.guid.size(); ++i) field[20+i] = original.guid[i];
        for (unsigned i = 0; i < 8; ++i) field[36+i] = static_cast<std::uint8_t>(original.luid >> (8*i));
        for (unsigned i = 0; i < 4; ++i) field[44+i] = static_cast<std::uint8_t>(original.index >> (8*i));
        return field;
    }

    template<std::size_t N>
    [[nodiscard]] bool matches(const std::array<std::uint8_t, N>& field, Phase expected,
                               const Lease& enclosing, const RouteInterface& fresh) const {
        if constexpr (N == Field{}.size()) {
            if (enclosing != lease || !original.matches(fresh)) return false;
            const auto canonical = encode(expected);
            return canonical && *canonical == field;
        }
        return false;
    }
};

} // namespace weather_route
