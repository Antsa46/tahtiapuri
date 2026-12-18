#pragma once
#include "owner-security.h"
#include <array>
#include <bcrypt.h>
#include <cstdint>

#pragma comment(lib,"bcrypt.lib")

namespace windows_runtime {

// This read-only primitive holds a file object and forbids pathname replacement
// through ordinary sharing. Callers separately supply the trusted ACL policy.
inline void requireLocalLaunchPath(const std::wstring& path) {
    if (path.size() < 3 || path.size() > 1800 || path[0] < L'A' || path[0] > L'Z'
        || path[1] != L':' || path[2] != L'\\'
        || GetDriveTypeW(path.substr(0,3).c_str()) != DRIVE_FIXED)
        throw WinError("launch-local-path", ERROR_INVALID_NAME);
    for (size_t first = 3; first < path.size();) {
        const auto next = path.find(L'\\', first);
        const auto component = path.substr(first, next == std::wstring::npos ? next : next - first);
        if (component.empty() || component == L"." || component == L".."
            || component.back() == L'.' || component.back() == L' ')
            throw WinError("launch-path-component", ERROR_INVALID_NAME);
        for (const auto ch : component) {
            if (ch < 32 || ch == L'/' || ch == L':' || ch == L'"' || ch == L'<'
                || ch == L'>' || ch == L'|' || ch == L'?' || ch == L'*')
                throw WinError("launch-path-character", ERROR_INVALID_NAME);
        }
        auto stem = component.substr(0, component.find(L'.'));
        while (!stem.empty() && stem.back() == L' ') stem.pop_back();
        for (auto& ch : stem) if (ch >= L'a' && ch <= L'z') ch -= L'a' - L'A';
        const bool port = stem.size() == 4 && (stem.compare(0,3,L"COM") == 0 || stem.compare(0,3,L"LPT") == 0)
            && ((stem[3] >= L'1' && stem[3] <= L'9') || stem[3] == L'\u00b9'
                || stem[3] == L'\u00b2' || stem[3] == L'\u00b3');
        if (stem == L"CON" || stem == L"PRN" || stem == L"AUX" || stem == L"NUL" || port)
            throw WinError("launch-path-device", ERROR_INVALID_NAME);
        if (next == std::wstring::npos) break;
        first = next + 1;
        if (first == path.size()) throw WinError("launch-path-trailing-separator", ERROR_INVALID_NAME);
    }
}

class LaunchFilePin {
    BY_HANDLE_FILE_INFORMATION identity{};
    const bool requireSingleLink;
    const char* const linkFailureStage;
    BY_HANDLE_FILE_INFORMATION inspect() const {
        SetLastError(ERROR_SUCCESS);
        const DWORD type = GetFileType(handle.value);
        if (type != FILE_TYPE_DISK) {
            const DWORD error = type == FILE_TYPE_UNKNOWN ? GetLastError() : ERROR_SUCCESS;
            throw WinError("launch-pin-file-type", error ? error : ERROR_INVALID_DATA);
        }
        BY_HANDLE_FILE_INFORMATION value{};
        SetLastError(ERROR_SUCCESS);
        if (!GetFileInformationByHandle(handle.value, &value)) {
            const DWORD error = GetLastError();
            throw WinError("launch-pin-file-info", error ? error : ERROR_INVALID_DATA);
        }
        if (value.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)
            throw WinError("launch-pin-reparse", ERROR_INVALID_DATA);
        if (bool(value.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) != directory)
            throw WinError("launch-pin-kind", ERROR_INVALID_DATA);
        if (!directory && !value.nNumberOfLinks)
            throw WinError("launch-pin-no-links", ERROR_INVALID_DATA);
        if (!directory && requireSingleLink && value.nNumberOfLinks != 1)
            throw WinError(linkFailureStage, ERROR_INVALID_DATA);
        return value;
    }
    void verifyPath() const {
        const auto expected = L"\\\\?\\" + path;
        std::vector<wchar_t> actual(expected.size() + 1);
        const auto count = GetFinalPathNameByHandleW(handle.value,actual.data(),
            static_cast<DWORD>(actual.size()),FILE_NAME_NORMALIZED | VOLUME_NAME_DOS);
        if (count != expected.size() || expected != actual.data())
            throw WinError("launch-pin-final-name",ERROR_INVALID_NAME);
    }
public:
    const std::wstring path;
    const bool directory;
    Handle handle;
    LaunchFilePin(const std::wstring& name,bool isDirectory,DWORD access,bool singleLink = true,
        const char* linkStage = "launch-pin-links")
        : requireSingleLink(singleLink),linkFailureStage(linkStage),path(name),directory(isDirectory) {
        requireLocalLaunchPath(path);
        handle.value = CreateFileW((L"\\\\?\\" + path).c_str(),access,
            directory ? FILE_SHARE_READ | FILE_SHARE_WRITE : FILE_SHARE_READ,
            nullptr,OPEN_EXISTING,FILE_FLAG_OPEN_REPARSE_POINT | (directory ? FILE_FLAG_BACKUP_SEMANTICS : 0),nullptr);
        if (handle.value == INVALID_HANDLE_VALUE) throw WinError("launch-pin-open");
        identity = inspect();
        verify();
    }
    DWORD linkCount() const { return inspect().nNumberOfLinks; }
    void verify() const {
        const auto value = inspect();
        DWORD flags = 0;
        if (value.dwVolumeSerialNumber != identity.dwVolumeSerialNumber
            || value.nFileIndexHigh != identity.nFileIndexHigh || value.nFileIndexLow != identity.nFileIndexLow
            || !GetHandleInformation(handle.value,&flags) || (flags & HANDLE_FLAG_INHERIT))
            throw WinError("launch-pin-identity",ERROR_INVALID_DATA);
        verifyPath();
    }
};

inline std::string hashPinnedLaunchFile(const LaunchFilePin& file,std::uint64_t expected) {
    file.verify();
    LARGE_INTEGER size{}, begin{};
    if (file.directory || !GetFileSizeEx(file.handle.value,&size) || size.QuadPart < 0
        || static_cast<std::uint64_t>(size.QuadPart) != expected
        || !SetFilePointerEx(file.handle.value,begin,nullptr,FILE_BEGIN))
        throw WinError("launch-pin-size",ERROR_INVALID_DATA);
    struct Hash {
        BCRYPT_ALG_HANDLE algorithm = nullptr;
        BCRYPT_HASH_HANDLE hash = nullptr;
        ~Hash() {
            if (hash) BCryptDestroyHash(hash);
            if (algorithm) BCryptCloseAlgorithmProvider(algorithm,0);
        }
    } context;
    if (BCryptOpenAlgorithmProvider(&context.algorithm,BCRYPT_SHA256_ALGORITHM,nullptr,0) < 0
        || BCryptCreateHash(context.algorithm,&context.hash,nullptr,0,nullptr,0,0) < 0)
        throw WinError("launch-pin-hash-create",ERROR_INVALID_DATA);
    std::array<BYTE,65536> buffer{};
    std::uint64_t total = 0;
    while (true) {
        DWORD read = 0;
        if (!ReadFile(file.handle.value,buffer.data(),static_cast<DWORD>(buffer.size()),&read,nullptr))
            throw WinError("launch-pin-read");
        if (!read) break;
        total += read;
        if (total > expected || BCryptHashData(context.hash,buffer.data(),read,0) < 0)
            throw WinError("launch-pin-hash-update",ERROR_INVALID_DATA);
    }
    std::array<BYTE,32> digest{};
    if (total != expected || BCryptFinishHash(context.hash,digest.data(),static_cast<ULONG>(digest.size()),0) < 0)
        throw WinError("launch-pin-hash-finish",ERROR_INVALID_DATA);
    file.verify();
    std::string hex;
    for (const auto value : digest) {
        hex += "0123456789abcdef"[value >> 4];
        hex += "0123456789abcdef"[value & 15];
    }
    return hex;
}

} // namespace windows_runtime
