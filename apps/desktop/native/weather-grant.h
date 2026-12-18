#pragma once
#include "weather-endpoint.h"

namespace weather_grant {

// A single fixed packet, followed by end of the inherited grant pipe.
// A packet on an open pipe is provisional, even if all 41 bytes match.
class Collector {
public:
    constexpr bool push(const std::uint8_t* bytes, std::size_t size) {
        if (ended_ || rejected_ || size > packet_.size() - used_ || (size && !bytes)) {
            rejected_ = true;
            return false;
        }
        for (std::size_t index = 0; index < size; ++index) packet_[used_ + index] = bytes[index];
        used_ += size;
        return true;
    }

    constexpr std::optional<weather_endpoint::Admission> finish(const weather_endpoint::Admission& expected,
                                                               std::uint64_t now) {
        if (ended_ || rejected_ || used_ != packet_.size()) {
            ended_ = true;
            return std::nullopt;
        }
        ended_ = true;
        return weather_endpoint::decode(packet_, expected, now);
    }

private:
    weather_endpoint::AdmissionPacket packet_{};
    std::size_t used_ = 0;
    bool rejected_ = false;
    bool ended_ = false;
};

constexpr weather_endpoint::AdmissionPacket encode(const weather_endpoint::Admission& value) {
    weather_endpoint::AdmissionPacket bytes{};
    for (std::size_t index = 0; index < value.lease.size(); ++index) {
        bytes[index] = value.lease[index];
        bytes[17 + index] = value.peer.address[index];
    }
    bytes[16] = value.peer.family;
    for (unsigned index = 0; index < 8; ++index) bytes[33 + index] = static_cast<std::uint8_t>(value.end >> (8 * index));
    return bytes;
}

} // namespace weather_grant
