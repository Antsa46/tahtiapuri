#pragma once
#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>

namespace weather_endpoint {

struct Peer {
    std::uint8_t family;
    // Network octet order. IPv4 occupies the first four bytes.
    std::array<std::uint8_t, 16> address;
};

namespace detail {
struct Ipv4Range { std::uint32_t network; unsigned prefix; };
struct Ipv6Range { std::array<std::uint8_t, 16> network; unsigned prefix; };

constexpr bool matchesIpv6(const std::array<std::uint8_t, 16>& bytes, const Ipv6Range& range) {
    const auto whole = range.prefix / 8;
    for (std::size_t i = 0; i < whole; ++i) {
        if (bytes[i] != range.network[i]) return false;
    }
    const auto partial = range.prefix % 8;
    if (!partial) return true;
    const auto mask = static_cast<std::uint8_t>(0xffu << (8 - partial));
    return (bytes[whole] & mask) == (range.network[whole] & mask);
}
} // namespace detail

// Keep special-use exclusions aligned with the WFP filter and JS probe.
// The controller independently establishes the address's FMI provenance.
constexpr bool publicPeer(const Peer& peer) {
    constexpr detail::Ipv4Range excluded4[] = {
        {0x00000000, 8}, {0x0a000000, 8}, {0x64400000, 10}, {0x7f000000, 8},
        {0xa9fe0000, 16}, {0xac100000, 12}, {0xc0000000, 24}, {0xc0000200, 24},
        {0xc01fc400, 24}, {0xc034c100, 24}, {0xc0586300, 24}, {0xc0a80000, 16},
        {0xc0af3000, 24}, {0xc6120000, 15}, {0xc6336400, 24}, {0xcb007100, 24},
        {0xe0000000, 3},
    };
    constexpr detail::Ipv6Range excluded6[] = {
        {{0x20, 0x01}, 23}, {{0x20, 0x01, 0x0d, 0xb8}, 32}, {{0x20, 0x02}, 16},
        {{0x26, 0x20, 0x00, 0x4f, 0x80, 0x00}, 48}, {{0x3f, 0xff}, 20},
    };
    const auto& bytes = peer.address;
    if (peer.family == 4) {
        for (std::size_t i = 4; i < bytes.size(); ++i) {
            if (bytes[i]) return false;
        }
        const auto address = (std::uint32_t(bytes[0]) << 24) | (std::uint32_t(bytes[1]) << 16) |
            (std::uint32_t(bytes[2]) << 8) | std::uint32_t(bytes[3]);
        for (const auto& range : excluded4) {
            const auto mask = std::uint32_t{0xffffffffu} << (32 - range.prefix);
            if ((address & mask) == range.network) return false;
        }
        return true;
    }
    if (peer.family != 6 || (bytes[0] & 0xe0) != 0x20) return false;
    for (const auto& range : excluded6) {
        if (detail::matchesIpv6(bytes, range)) return false;
    }
    return true;
}

struct Admission {
    std::array<std::uint8_t, 16> lease;
    Peer peer;
    std::uint64_t end;
};

using AdmissionPacket = std::array<std::uint8_t, 41>;
inline constexpr std::uint64_t maxAdmissionMs = 2500;

// Offsets 0..15 hold the lease, byte 16 the family, 17..32 the address,
// and 33..40 an absolute shared monotonic deadline encoded little-endian.
// The caller supplies the shared monotonic clock.
constexpr std::optional<Admission> decode(const AdmissionPacket& packet, std::uint64_t now) {
    Admission value{};
    bool nonzeroLease = false;
    for (std::size_t i = 0; i < value.lease.size(); ++i) {
        value.lease[i] = packet[i];
        nonzeroLease |= packet[i] != 0;
    }
    if (!nonzeroLease) return std::nullopt;
    value.peer.family = packet[16];
    for (std::size_t i = 0; i < value.peer.address.size(); ++i) value.peer.address[i] = packet[17 + i];
    if (!publicPeer(value.peer)) return std::nullopt;
    for (unsigned i = 0; i < 8; ++i) value.end |= std::uint64_t(packet[33 + i]) << (8 * i);
    if (value.end <= now || value.end - now > maxAdmissionMs) return std::nullopt;
    return value;
}

// Admission also requires the exact independently approved endpoint and lease.
constexpr std::optional<Admission> decode(const AdmissionPacket& packet, const Admission& expected,
                                          std::uint64_t now) {
    const auto value = decode(packet, now);
    if (!value || value->peer.family != expected.peer.family || value->end != expected.end) {
        return std::nullopt;
    }
    for (std::size_t i = 0; i < value->lease.size(); ++i) {
        if (value->lease[i] != expected.lease[i] || value->peer.address[i] != expected.peer.address[i]) {
            return std::nullopt;
        }
    }
    return value;
}

} // namespace weather_endpoint
