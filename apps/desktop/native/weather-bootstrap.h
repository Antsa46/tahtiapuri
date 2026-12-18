#pragma once
#include "weather-bootstrap-security.h"
#include "weather-grant.h"
#include "../../../packages/windows-runtime/native/launch-file.h"
#include "../../../packages/windows-runtime/native/process-witness.h"
#include <cstring>
#include <string_view>
#include <utility>

namespace weather_bootstrap {

struct Process {
    std::uint32_t id;
    std::uint64_t created;
};
using Processes = std::array<Process, 3>; // worker, controller, permit owner

inline constexpr std::array<std::uint8_t, 8> magic = {'T', 'H', 'F', 'M', 'I', 'B', '0', '1'};
inline constexpr std::array<std::uint8_t, 8> requestMagic = {'T', 'H', 'F', 'M', 'I', 'H', '0', '1'};
inline constexpr std::size_t processBytes = 12;
inline constexpr std::size_t grantOffset = magic.size() + processBytes * Processes{}.size();
using Packet = std::array<std::uint8_t, grantOffset + weather_endpoint::AdmissionPacket{}.size()>;

namespace detail {

template<class Bytes>
constexpr void encodeNumber(Bytes& packet, std::size_t offset, std::uint64_t number, std::size_t length) {
    for (std::size_t i = 0; i < length; ++i)
        packet[offset + i] = static_cast<std::uint8_t>(number >> (8 * i));
}

template<class Bytes>
constexpr std::uint64_t decodeNumber(const Bytes& packet, std::size_t offset, std::size_t length) {
    std::uint64_t number = 0;
    for (std::size_t i = 0; i < length; ++i)
        number |= static_cast<std::uint64_t>(packet[offset + i]) << (8 * i);
    return number;
}

template<class Bytes>
constexpr void writeProcesses(Bytes& packet, const Processes& processes) {
    for (std::size_t i = 0; i < processes.size(); ++i) {
        const auto offset = magic.size() + processBytes * i;
        encodeNumber(packet, offset, processes[i].id, 4);
        encodeNumber(packet, offset + 4, processes[i].created, 8);
    }
}

template<class Bytes>
constexpr bool sameProcesses(const Bytes& packet, const Processes& live) {
    for (std::size_t i = 0; i < live.size(); ++i) {
        const auto offset = magic.size() + processBytes * i;
        if (!live[i].id || !live[i].created || decodeNumber(packet, offset, 4) != live[i].id ||
            decodeNumber(packet, offset + 4, 8) != live[i].created) return false;
        for (std::size_t j = 0; j < i; ++j)
            if (live[i].id == live[j].id) return false;
    }
    return true;
}

} // namespace detail

constexpr Packet encode(const Processes& processes, const weather_endpoint::Admission& approval) {
    Packet packet{};
    for (std::size_t i = 0; i < magic.size(); ++i) packet[i] = magic[i];
    detail::writeProcesses(packet, processes);
    const auto grant = weather_grant::encode(approval);
    for (std::size_t i = 0; i < grant.size(); ++i) packet[grantOffset + i] = grant[i];
    return packet;
}

// This checks the contents against independently sampled kernel identities.
// The bytes themselves convey no authority before protected-file validation.
constexpr std::optional<weather_endpoint::Admission> decodePurpose(const Packet& packet, const Processes& live,
        std::uint64_t now, const std::array<std::uint8_t, 8>& purpose) {
    for (std::size_t i = 0; i < magic.size(); ++i)
        if (packet[i] != purpose[i]) return std::nullopt;
    if (!detail::sameProcesses(packet, live)) return std::nullopt;
    weather_endpoint::AdmissionPacket grant{};
    for (std::size_t i = 0; i < grant.size(); ++i) grant[i] = packet[grantOffset + i];
    return weather_endpoint::decode(grant, now);
}

constexpr auto decode(const Packet& packet, const Processes& live, std::uint64_t now) {
    return decodePurpose(packet, live, now, magic);
}

constexpr auto decodeFixedRequest(const Packet& packet, const Processes& live, std::uint64_t now) {
    return decodePurpose(packet, live, now, requestMagic);
}

namespace detail {

struct FileSnapshot {
    FILE_ID_INFO id;
    FILETIME written;
    std::wstring path;
};

inline FileSnapshot inspectFile(HANDLE file, size_t expectedSize = Packet{}.size()) {
    DWORD flags = 0;
    if (!file || file == INVALID_HANDLE_VALUE || GetFileType(file) != FILE_TYPE_DISK ||
        !GetHandleInformation(file, &flags) || (flags & HANDLE_FLAG_INHERIT))
        throw WinError("weather-bootstrap-handle", ERROR_INVALID_HANDLE);

    BY_HANDLE_FILE_INFORMATION info{};
    FILE_ID_INFO id{};
    if (!GetFileInformationByHandle(file, &info) ||
        !GetFileInformationByHandleEx(file, FileIdInfo, &id, sizeof(id)))
        throw WinError("weather-bootstrap-file-info");
    if ((info.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT)) ||
        info.nNumberOfLinks != 1 || info.nFileSizeHigh != 0 || info.nFileSizeLow != expectedSize)
        throw WinError("weather-bootstrap-file-shape", ERROR_INVALID_DATA);

    std::array<wchar_t, 1805> name{};
    const auto length = GetFinalPathNameByHandleW(file, name.data(), static_cast<DWORD>(name.size()),
                                                FILE_NAME_NORMALIZED | VOLUME_NAME_DOS);
    constexpr std::size_t prefixLength = 4;
    if (length <= prefixLength || length >= name.size() || std::wstring_view(name.data(), prefixLength) != L"\\\\?\\")
        throw WinError("weather-bootstrap-file-name", ERROR_INVALID_NAME);
    std::wstring path(name.data() + prefixLength, length - prefixLength);
    windows_runtime::requireLocalLaunchPath(path);

    windows_runtime::LocalMemory descriptor;
    const auto status = GetSecurityInfo(file, SE_FILE_OBJECT, OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION,
                                       nullptr, nullptr, nullptr, nullptr, &descriptor.value);
    if (status != ERROR_SUCCESS) throw WinError("weather-bootstrap-file-acl", status);
    requireAdminFileSecurity(descriptor.value);
    return {id, info.ftLastWriteTime, std::move(path)};
}

inline bool sameFile(const FileSnapshot& first, const FileSnapshot& last) {
    return first.id.VolumeSerialNumber == last.id.VolumeSerialNumber &&
        std::memcmp(first.id.FileId.Identifier, last.id.FileId.Identifier, sizeof(first.id.FileId.Identifier)) == 0 &&
        CompareFileTime(&first.written, &last.written) == 0 && first.path == last.path;
}

inline Process sampleProcess(HANDLE handle) {
    const auto id = GetProcessId(handle);
    if (!id || WaitForSingleObject(handle, 0) != WAIT_TIMEOUT)
        throw WinError("weather-bootstrap-process", ERROR_ACCESS_DENIED);
    const auto created = windows_runtime::windowsProcessWitnessApi().creationTime(handle);
    if (!created || WaitForSingleObject(handle, 0) != WAIT_TIMEOUT)
        throw WinError("weather-bootstrap-process", ERROR_ACCESS_DENIED);
    return {id, created};
}

} // namespace detail

// The privileged producer must create a fresh local file under a protected
// ancestor with its final ACL already applied. It closes the writer before
// transferring a noninheritable read-only handle with an exclusive file offset.
// The original process handles remain owned by the caller. This class cannot
// certify the producer's history or the live WFP policy.
class Reader {
    bool used_ = false;
public:
    Reader() = default;
    Reader(const Reader&) = delete;
    Reader& operator=(const Reader&) = delete;

    template<class Bytes, class Decoder>
    auto readAs(HANDLE file, HANDLE controller, HANDLE permitOwner, Decoder decodePacket) {
        if (used_) throw WinError("weather-bootstrap-used", ERROR_INVALID_STATE);
        used_ = true;

        const auto before = detail::inspectFile(file, Bytes{}.size());
        LARGE_INTEGER start{};
        if (!SetFilePointerEx(file, start, nullptr, FILE_BEGIN))
            throw WinError("weather-bootstrap-rewind");
        Bytes packet{};
        DWORD count = 0;
        if (!ReadFile(file, packet.data(), static_cast<DWORD>(packet.size()), &count, nullptr))
            throw WinError("weather-bootstrap-read");
        if (count != packet.size() || !detail::sameFile(before, detail::inspectFile(file, Bytes{}.size())))
            throw WinError("weather-bootstrap-file-changed", ERROR_INVALID_DATA);

        const Processes actual{detail::sampleProcess(GetCurrentProcess()), detail::sampleProcess(controller),
                               detail::sampleProcess(permitOwner)};
        const auto grant = decodePacket(packet, actual, GetTickCount64());
        if (!grant) throw WinError("weather-bootstrap-content", ERROR_INVALID_DATA);
        return *grant;
    }

    weather_endpoint::Admission read(HANDLE file, HANDLE controller, HANDLE permitOwner) {
        return readAs<Packet>(file, controller, permitOwner, decode);
    }
};

} // namespace weather_bootstrap
