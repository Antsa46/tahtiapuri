#pragma once
#include "common.h"
#include <cstddef>
#include <cstdint>
#include <cstring>

namespace weather_wfp {

struct TokenBuffer {
    const BYTE* data;
    size_t size;
};

namespace admin_token {

[[noreturn]] inline void rejected() {
    throw WinError("weather-wfp-admin-token", ERROR_ACCESS_DENIED);
}
[[noreturn]] inline void malformed() {
    throw WinError("weather-wfp-admin-token-buffer", ERROR_INVALID_DATA);
}

template<class T> T read(TokenBuffer buffer, size_t offset = 0) {
    if (!buffer.data || offset > buffer.size || sizeof(T) > buffer.size - offset) malformed();
    T value{};
    std::memcpy(&value, buffer.data + offset, sizeof(value));
    return value;
}

// GetTokenInformation returns absolute SID pointers into its own response.
// Check the complete extent before passing the SID to a Windows validator.
inline PSID boundedSid(TokenBuffer buffer, PSID sid, size_t recordsBytes) {
    constexpr size_t sidHeaderBytes = offsetof(SID, SubAuthority);
    const auto base = reinterpret_cast<std::uintptr_t>(buffer.data);
    const auto address = reinterpret_cast<std::uintptr_t>(sid);
    if (!buffer.data || !sid || address < base || address % alignof(SID)) malformed();
    const auto offset = address - base;
    if (offset < recordsBytes || offset > buffer.size || sidHeaderBytes > buffer.size - offset) malformed();
    const auto count = buffer.data[offset + offsetof(SID, SubAuthorityCount)];
    if (count > SID_MAX_SUB_AUTHORITIES || GetSidLengthRequired(count) > buffer.size - offset ||
            !IsValidSid(sid)) malformed();
    return sid;
}

template<class T> T fixedInformation(HANDLE token, TOKEN_INFORMATION_CLASS kind) {
    T value{};
    DWORD written = 0;
    const auto capacity = static_cast<DWORD>(sizeof(value));
    if (!GetTokenInformation(token, kind, &value, capacity, &written))
        throw WinError("weather-wfp-admin-token-query");
    if (written != capacity) malformed();
    return value;
}

struct Information {
    std::vector<std::max_align_t> storage;
    DWORD written = 0;

    TokenBuffer view() const { return {reinterpret_cast<const BYTE*>(storage.data()), written}; }
};

inline Information variableInformation(HANDLE token, TOKEN_INFORMATION_CLASS kind) {
    constexpr DWORD maxInformation = 1024 * 1024;
    DWORD needed = 0;
    if (GetTokenInformation(token, kind, nullptr, 0, &needed) ||
            GetLastError() != ERROR_INSUFFICIENT_BUFFER || !needed || needed > maxInformation) malformed();

    Information result;
    result.storage.resize((needed + sizeof(std::max_align_t) - 1) / sizeof(std::max_align_t));
    if (!GetTokenInformation(token, kind, result.storage.data(), needed, &result.written))
        throw WinError("weather-wfp-admin-token-query");
    if (!result.written || result.written > needed) malformed();
    return result;
}

// Compare kernel-returned token users while both response buffers are live.
inline void requireSameUser(TokenBuffer expected, TokenBuffer actual) {
    const auto left = boundedSid(expected, read<TOKEN_USER>(expected).User.Sid, sizeof(TOKEN_USER));
    const auto right = boundedSid(actual, read<TOKEN_USER>(actual).User.Sid, sizeof(TOKEN_USER));
    if (!EqualSid(left, right)) throw WinError("weather-child-account", ERROR_ACCESS_DENIED);
}

inline void requireOriginalUser(HANDLE expectedToken, HANDLE originalProcess) {
    Handle childToken;
    if (!OpenProcessToken(originalProcess, TOKEN_QUERY, &childToken.value)) throw WinError("weather-child-token");
    const auto expected = variableInformation(expectedToken, TokenUser);
    const auto actual = variableInformation(childToken.value, TokenUser);
    requireSameUser(expected.view(), actual.view());
}

} // namespace admin_token

// Check an already returned primary-token response; no token is created,
// duplicated or modified. The caller supplies live, readable response buffers.
inline void requireElevatedAdminToken(DWORD elevated, DWORD appContainer, TokenBuffer user,
                                     TokenBuffer integrity, TokenBuffer groups) {
    using namespace admin_token;
    if (!elevated || appContainer != 0) rejected();

    const auto account = read<TOKEN_USER>(user);
    if (IsWellKnownSid(boundedSid(user, account.User.Sid, sizeof(TOKEN_USER)), WinLocalSystemSid)) rejected();

    const auto label = read<TOKEN_MANDATORY_LABEL>(integrity);
    const auto labelSid = boundedSid(integrity, label.Label.Sid, sizeof(TOKEN_MANDATORY_LABEL));
    const SID_IDENTIFIER_AUTHORITY mandatory = SECURITY_MANDATORY_LABEL_AUTHORITY;
    constexpr DWORD integrityAttributes = SE_GROUP_INTEGRITY | SE_GROUP_INTEGRITY_ENABLED;
    if ((label.Label.Attributes & integrityAttributes) != integrityAttributes ||
            (label.Label.Attributes & SE_GROUP_USE_FOR_DENY_ONLY) ||
            *GetSidSubAuthorityCount(labelSid) != 1 ||
            std::memcmp(GetSidIdentifierAuthority(labelSid), &mandatory, sizeof(mandatory)) != 0 ||
            *GetSidSubAuthority(labelSid, 0) != SECURITY_MANDATORY_HIGH_RID) rejected();

    constexpr size_t groupOffset = offsetof(TOKEN_GROUPS, Groups);
    const auto count = read<DWORD>(groups);
    if (groups.size < groupOffset || count > (groups.size - groupOffset) / sizeof(SID_AND_ATTRIBUTES)) malformed();
    const auto recordsBytes = groupOffset + static_cast<size_t>(count) * sizeof(SID_AND_ATTRIBUTES);
    bool administrator = false;
    for (DWORD index = 0; index < count; ++index) {
        const auto group = read<SID_AND_ATTRIBUTES>(groups, groupOffset + static_cast<size_t>(index) * sizeof(SID_AND_ATTRIBUTES));
        const auto sid = boundedSid(groups, group.Sid, recordsBytes);
        if (!IsWellKnownSid(sid, WinBuiltinAdministratorsSid)) continue;
        if (administrator || !(group.Attributes & SE_GROUP_ENABLED) || (group.Attributes & SE_GROUP_USE_FOR_DENY_ONLY))
            rejected();
        administrator = true;
    }
    if (!administrator) rejected();
}

// Keep privileged operations on this checked thread. Reject impersonation
// before checking the process primary token. Neither check changes the token.
inline void requireCurrentElevatedAdminToken() {
    using namespace admin_token;
    Handle thread;
    if (OpenThreadToken(GetCurrentThread(), TOKEN_QUERY, TRUE, &thread.value)) {
        throw WinError("weather-wfp-admin-thread-impersonating", ERROR_ACCESS_DENIED);
    }
    const DWORD threadError = GetLastError();
    if (threadError != ERROR_NO_TOKEN) throw WinError("weather-wfp-admin-thread-token", threadError);

    Handle token;
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &token.value))
        throw WinError("weather-wfp-admin-token-open");
    const auto elevated = fixedInformation<TOKEN_ELEVATION>(token.value, TokenElevation);
    const auto appContainer = fixedInformation<DWORD>(token.value, TokenIsAppContainer);
    if (!elevated.TokenIsElevated || appContainer != 0) rejected();
    const auto user = variableInformation(token.value, TokenUser);
    const auto integrity = variableInformation(token.value, TokenIntegrityLevel);
    const auto groups = variableInformation(token.value, TokenGroups);
    requireElevatedAdminToken(elevated.TokenIsElevated, appContainer, user.view(), integrity.view(), groups.view());
}

} // namespace weather_wfp
