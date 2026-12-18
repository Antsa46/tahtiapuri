#pragma once
#include "../../../packages/windows-runtime/native/common.h"
#include <cstddef>

namespace weather_bootstrap {

// Inspect a Windows-owned or in-memory security descriptor. The caller owns
// its lifetime and separately verifies the object and its ancestor chain.
inline void requireAdminFileSecurity(PSECURITY_DESCRIPTOR descriptor) {
    PSID owner = nullptr;
    PACL dacl = nullptr;
    BOOL present = FALSE, defaulted = TRUE;
    SECURITY_DESCRIPTOR_CONTROL control = 0;
    DWORD revision = 0;
    if (!descriptor || !IsValidSecurityDescriptor(descriptor) ||
        !GetSecurityDescriptorOwner(descriptor, &owner, &defaulted) || defaulted ||
        !owner || !IsValidSid(owner) || !IsWellKnownSid(owner, WinBuiltinAdministratorsSid) ||
        !GetSecurityDescriptorControl(descriptor, &control, &revision) || !(control & SE_DACL_PROTECTED) ||
        !GetSecurityDescriptorDacl(descriptor, &present, &dacl, &defaulted) || !present || defaulted ||
        !dacl || !IsValidAcl(dacl) || dacl->AceCount != 2) {
        throw WinError("weather-wfp-admin-file-security", ERROR_INVALID_SECURITY_DESCR);
    }

    constexpr size_t sidOffset = offsetof(ACCESS_ALLOWED_ACE, SidStart);
    constexpr size_t sidHeaderBytes = offsetof(SID, SubAuthority);
    bool administrators = false, system = false;
    for (DWORD index = 0; index < dacl->AceCount; ++index) {
        void* entry = nullptr;
        if (!GetAce(dacl, index, &entry) || !entry) {
            throw WinError("weather-wfp-admin-file-ace", ERROR_INVALID_ACL);
        }
        const auto* header = static_cast<const ACE_HEADER*>(entry);
        if (header->AceType != ACCESS_ALLOWED_ACE_TYPE || header->AceFlags != 0 ||
            header->AceSize < sidOffset + sidHeaderBytes) {
            throw WinError("weather-wfp-admin-file-ace", ERROR_INVALID_ACL);
        }

        const auto* ace = static_cast<const ACCESS_ALLOWED_ACE*>(entry);
        auto* sid = reinterpret_cast<SID*>(static_cast<BYTE*>(entry) + sidOffset);
        if (ace->Mask != FILE_ALL_ACCESS || sid->SubAuthorityCount > SID_MAX_SUB_AUTHORITIES ||
            header->AceSize != sidOffset + GetSidLengthRequired(sid->SubAuthorityCount) || !IsValidSid(sid)) {
            throw WinError("weather-wfp-admin-file-ace", ERROR_INVALID_ACL);
        }
        if (!administrators && IsWellKnownSid(sid, WinBuiltinAdministratorsSid)) administrators = true;
        else if (!system && IsWellKnownSid(sid, WinLocalSystemSid)) system = true;
        else throw WinError("weather-wfp-admin-file-principal", ERROR_INVALID_ACL);
    }
}

} // namespace weather_bootstrap
