#pragma once
#include "launch-file.h"
#include "weather-wfp-admin-security.h"
#include <memory>
#include <string_view>
#include <shlobj.h>

#pragma comment(lib, "shell32.lib")
#pragma comment(lib, "ole32.lib")
#pragma comment(lib, "uuid.lib")

namespace weather_wfp {

inline bool trustedProgramFilesSid(PSID sid, PSID installer) {
    return IsWellKnownSid(sid, WinBuiltinAdministratorsSid) ||
        IsWellKnownSid(sid, WinLocalSystemSid) || EqualSid(sid, installer);
}

// A deliberately conservative allow-ACE check. Deny ACEs do not override a
// writable allow in this admission policy. Only current-object rights count.
inline void requireProtectedAncestor(PSECURITY_DESCRIPTOR descriptor, bool createParent) {
    windows_runtime::LocalMemory installer;
    if (!ConvertStringSidToSidW(L"S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464",
            &installer.value)) throw WinError("weather-wfp-installer-sid");
    PSID owner = nullptr;
    PACL acl = nullptr;
    BOOL present = FALSE, defaulted = TRUE;
    if (!descriptor || !IsValidSecurityDescriptor(descriptor) ||
        !GetSecurityDescriptorOwner(descriptor, &owner, &defaulted) || defaulted ||
        !owner || !IsValidSid(owner) || !trustedProgramFilesSid(owner, installer.value) ||
        !GetSecurityDescriptorDacl(descriptor, &present, &acl, &defaulted) || !present ||
        !acl || !IsValidAcl(acl) || acl->AceCount == 0 || acl->AceCount > 128) {
        throw WinError("weather-wfp-ancestor-security", ERROR_INVALID_SECURITY_DESCR);
    }

    constexpr DWORD destructive = DELETE | WRITE_DAC | WRITE_OWNER | FILE_DELETE_CHILD |
        FILE_WRITE_ATTRIBUTES | FILE_WRITE_EA;
    const DWORD forbidden = destructive | (createParent ? FILE_ADD_FILE | FILE_ADD_SUBDIRECTORY : 0u);
    GENERIC_MAPPING fileRights{FILE_GENERIC_READ, FILE_GENERIC_WRITE, FILE_GENERIC_EXECUTE, FILE_ALL_ACCESS};
    constexpr BYTE supportedFlags = OBJECT_INHERIT_ACE | CONTAINER_INHERIT_ACE |
        NO_PROPAGATE_INHERIT_ACE | INHERIT_ONLY_ACE | INHERITED_ACE;
    constexpr size_t sidOffset = offsetof(ACCESS_ALLOWED_ACE, SidStart);
    constexpr size_t sidHeader = offsetof(SID, SubAuthority);
    for (DWORD index = 0; index < acl->AceCount; ++index) {
        void* raw = nullptr;
        if (!GetAce(acl, index, &raw) || !raw) throw WinError("weather-wfp-ancestor-ace", ERROR_INVALID_ACL);
        const auto* header = static_cast<const ACE_HEADER*>(raw);
        if ((header->AceType != ACCESS_ALLOWED_ACE_TYPE && header->AceType != ACCESS_DENIED_ACE_TYPE) ||
            (header->AceFlags & ~supportedFlags) || header->AceSize < sidOffset + sidHeader) {
            throw WinError("weather-wfp-ancestor-ace", ERROR_INVALID_ACL);
        }
        auto* sid = reinterpret_cast<SID*>(static_cast<BYTE*>(raw) + sidOffset);
        if (sid->SubAuthorityCount > SID_MAX_SUB_AUTHORITIES ||
            header->AceSize != sidOffset + GetSidLengthRequired(sid->SubAuthorityCount) || !IsValidSid(sid)) {
            throw WinError("weather-wfp-ancestor-ace", ERROR_INVALID_ACL);
        }
        if (header->AceType != ACCESS_ALLOWED_ACE_TYPE || (header->AceFlags & INHERIT_ONLY_ACE) ||
            trustedProgramFilesSid(sid, installer.value)) continue;
        auto rights = static_cast<const ACCESS_ALLOWED_ACE*>(raw)->Mask;
        MapGenericMask(&rights, &fileRights);
        if (rights & forbidden) throw WinError("weather-wfp-ancestor-writable", ERROR_ACCESS_DENIED);
    }
}

inline void verifyPinnedAdminDirectory(const windows_runtime::LaunchFilePin& directory) {
    if (!directory.directory) throw WinError("weather-wfp-admin-root-type", ERROR_INVALID_PARAMETER);
    directory.verify();
    windows_runtime::LocalMemory descriptor;
    const DWORD error = GetSecurityInfo(directory.handle.value, SE_FILE_OBJECT,
        OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION, nullptr, nullptr, nullptr, nullptr,
        &descriptor.value);
    if (error) throw WinError("weather-wfp-admin-root-acl", error);
    requireAdminFileSecurity(descriptor.value);
    directory.verify();
}

namespace admin_root {

class ProgramFilesChain {
public:
    ProgramFilesChain() : path_(knownPath()) {
        windows_runtime::requireLocalLaunchPath(path_);
        if (path_.size() <= 3) throw WinError("weather-wfp-program-files", ERROR_INVALID_NAME);
        ancestors_.push_back(pin(path_.substr(0, 3)));
        for (size_t split = 3; (split = path_.find(L'\\', split)) != std::wstring::npos; ++split)
            ancestors_.push_back(pin(path_.substr(0, split)));
        ancestors_.push_back(pin(path_));
        verify();
    }
    ProgramFilesChain(const ProgramFilesChain&) = delete;
    ProgramFilesChain& operator=(const ProgramFilesChain&) = delete;

    const std::wstring& path() const & { return path_; }
    const std::wstring& path() const && = delete;

    void verify() const {
        for (const auto& ancestor : ancestors_) {
            ancestor->verify();
            windows_runtime::LocalMemory descriptor;
            const DWORD error = GetSecurityInfo(ancestor->handle.value, SE_FILE_OBJECT,
                OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION, nullptr, nullptr, nullptr, nullptr,
                &descriptor.value);
            if (error) throw WinError("weather-wfp-ancestor-acl", error);
            requireProtectedAncestor(descriptor.value, ancestor.get() == ancestors_.back().get());
        }
    }

private:
    using Pin = windows_runtime::LaunchFilePin;
    const std::wstring path_;
    std::vector<std::unique_ptr<Pin>> ancestors_;

    static std::wstring knownPath() {
        struct KnownFolder {
            PWSTR value = nullptr;
            ~KnownFolder() { CoTaskMemFree(value); }
        } folder;
        const HRESULT result = SHGetKnownFolderPath(FOLDERID_ProgramFilesX64, KF_FLAG_DEFAULT_PATH, nullptr,
            &folder.value);
        if (FAILED(result) || !folder.value) throw WinError("weather-wfp-program-files", static_cast<DWORD>(result));
        return folder.value;
    }

    static std::unique_ptr<Pin> pin(const std::wstring& path) {
        return std::make_unique<Pin>(path, true, FILE_READ_ATTRIBUTES | READ_CONTROL);
    }
};

} // namespace admin_root

// Existing preprovisioned root only. The caller independently approves the
// run ID. This verifier provides no creation, adoption, or deletion authority.
class AdminJournalRoot {
public:
    explicit AdminJournalRoot(std::string_view runId)
        : runId_(checkedRunId(runId)),
          root_(ancestors_.path() + L"\\Tahtiapuri-Wfp-" + std::wstring(runId_.begin(), runId_.end()),
              true, FILE_READ_ATTRIBUTES | READ_CONTROL) {
        verify();
    }
    AdminJournalRoot(const AdminJournalRoot&) = delete;
    AdminJournalRoot& operator=(const AdminJournalRoot&) = delete;

    std::string_view runId() const & { return runId_; }
    std::string_view runId() const && = delete;
    const windows_runtime::LaunchFilePin& directory() const & { return root_; }
    const windows_runtime::LaunchFilePin& directory() const && = delete;

    void verify() const {
        ancestors_.verify();
        verifyPinnedAdminDirectory(root_);
    }

private:
    static std::string checkedRunId(std::string_view runId) {
        if (runId.size() != 32 || !std::all_of(runId.begin(), runId.end(), [](char c) {
            return (c >= 'a' && c <= 'f') || (c >= '0' && c <= '9');
        })) throw WinError("weather-wfp-admin-root-id", ERROR_INVALID_PARAMETER);
        return std::string(runId);
    }

    const std::string runId_;
    const admin_root::ProgramFilesChain ancestors_;
    const windows_runtime::LaunchFilePin root_;
};

} // namespace weather_wfp
