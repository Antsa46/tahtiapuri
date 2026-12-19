#pragma once
#include "../../../packages/windows-runtime/native/common.h"
#include <array>
#include <string_view>

#pragma comment(lib, "userenv.lib")

namespace weather_profile {

// Both the launcher and the WFP reader derive the identity from the original
// attempt. Derivation neither creates a profile nor grants network access.
enum class Role { forecast, dns, verifier };

class Profile {
public:
    explicit Profile(std::string_view nonce, Role role = Role::forecast) : role_(role) {
        if (nonce.size() != 32 || !std::all_of(nonce.begin(), nonce.end(), [](char c) {
                return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f');
            })) throw WinError("weather-profile-attempt", ERROR_INVALID_PARAMETER);
        switch (role) {
        case Role::forecast: name_ = L"Tahtiapuri.Weather."; break;
        case Role::dns: name_ = L"Tahtiapuri.Weather.Dns."; break;
        case Role::verifier: name_ = L"Tahtiapuri.Weather.Verifier."; break;
        default: throw WinError("weather-profile-role",ERROR_INVALID_PARAMETER);
        }
        name_.append(nonce.begin(), nonce.end());
        const HRESULT result = DeriveAppContainerSidFromAppContainerName(name_.c_str(), &sid_);
        if (FAILED(result)) throw WinError("weather-profile-derive", static_cast<DWORD>(result));
    }
    ~Profile() { if (sid_) FreeSid(sid_); }
    Profile(const Profile&) = delete;
    Profile& operator=(const Profile&) = delete;

    Role role() const { return role_; }
    const std::wstring& name() const { return name_; }
    SID* sid() const { return static_cast<SID*>(sid_); }

    void requireProcess(HANDLE original) const {
        const auto token = inspectToken(original);
        if (!token.app || token.integrity != SECURITY_MANDATORY_LOW_RID)
            throw WinError("weather-profile-process", ERROR_ACCESS_DENIED);
        Handle primary;
        if (!OpenProcessToken(original, TOKEN_QUERY, &primary.value)) throw WinError("weather-profile-token");
        const auto info = tokenInfo(primary.value, TokenCapabilities);
        const auto groups = reinterpret_cast<const TOKEN_GROUPS*>(info.data());
        if (info.size() < offsetof(TOKEN_GROUPS,Groups) ||
            (role_ == Role::verifier ? groups->GroupCount != 0 :
            (info.size() < sizeof(TOKEN_GROUPS) || groups->GroupCount != 1 ||
            !(groups->Groups[0].Attributes & SE_GROUP_ENABLED) ||
            (groups->Groups[0].Attributes & SE_GROUP_USE_FOR_DENY_ONLY) ||
            !IsWellKnownSid(groups->Groups[0].Sid, WinCapabilityInternetClientSid))))
            throw WinError("weather-profile-capabilities", ERROR_ACCESS_DENIED);
        LPWSTR text = nullptr;
        if (!ConvertSidToStringSidW(sid_, &text)) throw WinError("weather-profile-string");
        const bool same = token.sid == text;
        LocalFree(text);
        if (!same) throw WinError("weather-profile-process", ERROR_ACCESS_DENIED);
    }
private:
    const Role role_;
    std::wstring name_;
    PSID sid_ = nullptr;
};

inline std::string nonce(const std::array<BYTE, 16>& lease) {
    std::string result;
    result.reserve(32);
    constexpr char digits[] = "0123456789abcdef";
    for (BYTE byte : lease) {
        result.push_back(digits[byte >> 4]);
        result.push_back(digits[byte & 15]);
    }
    return result;
}

} // namespace weather_profile
