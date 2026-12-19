#pragma once
#include "weather-bootstrap-issuer.h"
#include <charconv>
#include <cstdio>
#include "../../../../apps/desktop/native/weather-profile.h"
#include "weather-wfp-job.h"
#include "../../../../apps/desktop/native/weather-bootstrap-channel.h"
#include "isolated-launcher.h"

#if defined(TAHTIAPURI_FMI_OFFLINE_DIRECT_VERIFIER) && \
    (!defined(TAHTIAPURI_FMI_OFFLINE_SEALED_PAIR) || !defined(TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION))
#error A direct result writer is only available to the disposable verifier control.
#endif

#if defined(TAHTIAPURI_FMI_FIELD_BROKER) && \
    (!defined(TAHTIAPURI_FMI_CLOUDFLARE_FIELD) || !defined(TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION) || \
     !defined(TAHTIAPURI_FMI_DESKTOP_REQUESTER) || defined(TAHTIAPURI_FMI_PRIVATE_DOH_FIXTURE) || \
     defined(TAHTIAPURI_FMI_OFFLINE_SEALED_PAIR) || defined(TAHTIAPURI_FMI_OFFLINE_DIRECT_VERIFIER) || \
     defined(TAHTIAPURI_FMI_OFFLINE_BOOTSTRAP) || defined(TAHTIAPURI_FMI_FIELD_LIMITED_READER))
#error Field role broker is separate from all offline controls and the privileged supervisor.
#endif

namespace weather_bootstrap_fixture {
using namespace weather_wfp;
using windows_runtime::LaunchFilePin;
using namespace weather_bootstrap;

inline void check(bool condition, const char* stage) {
    if (!condition) throw WinError(stage, ERROR_INVALID_DATA);
}

inline void closeChecked(Handle& handle) {
    if (!CloseHandle(handle.value)) throw WinError("fixture-close");
    handle.value = nullptr;
}

inline void pipePair(Handle& read, Handle& write, Handle& parent) {
    SECURITY_ATTRIBUTES security{sizeof(security), nullptr, TRUE};
    if (!CreatePipe(&read.value, &write.value, &security, 4096) ||
        !SetHandleInformation(parent.value, HANDLE_FLAG_INHERIT, 0)) throw WinError("fixture-pipe");
}

inline void verifyDistributionObject(const LaunchFilePin& pin) {
    pin.verify();
    windows_runtime::LocalMemory descriptor;
    DWORD result = GetSecurityInfo(pin.handle.value, SE_FILE_OBJECT, OWNER_SECURITY_INFORMATION |
        DACL_SECURITY_INFORMATION, nullptr, nullptr, nullptr, nullptr, &descriptor.value);
    if (result) throw WinError("fixture-distribution-acl", result);
    requireProtectedAncestor(descriptor.value, true);
}

class LimitedToken {
public:
    enum class Kind { restricted, limitedUser };
    explicit LimitedToken(Kind kind = Kind::restricted) {
        Handle self;
        // CreateRestrictedToken returns the access mask of its input handle.
        // Adjust only the new child token's integrity label.
        if (!OpenProcessToken(GetCurrentProcess(), TOKEN_DUPLICATE | TOKEN_QUERY | TOKEN_ASSIGN_PRIMARY |
                TOKEN_ADJUST_DEFAULT, &self.value))
            throw WinError("fixture-primary");
        windows_runtime::LocalMemory admin, medium;
        if (!ConvertStringSidToSidW(L"S-1-5-32-544", &admin.value) ||
            !ConvertStringSidToSidW(L"S-1-16-8192", &medium.value)) throw WinError("fixture-sid");
        SID_AND_ATTRIBUTES deny{admin.value, 0};
        const DWORD flags = DISABLE_MAX_PRIVILEGE | (kind == Kind::limitedUser ? LUA_TOKEN : 0);
        if (!CreateRestrictedToken(self.value, flags, 1, &deny, 0, nullptr, 0, nullptr, &token.value))
            throw WinError("fixture-restrict");
        TOKEN_MANDATORY_LABEL label{{medium.value, SE_GROUP_INTEGRITY}};
        if (!SetTokenInformation(token.value, TokenIntegrityLevel, &label, sizeof(label) + GetLengthSid(medium.value)))
            throw WinError("fixture-medium");
    }
    Handle token;
};

// A filtered guest token can retain admin-only defaults. Restrict its
// new objects (including stdio pipes) to the same user and SYSTEM.
class PrivateObjectDefaults {
    windows_runtime::Owner user;
    windows_runtime::LocalMemory descriptor;
    TOKEN_DEFAULT_DACL policy{};
    PrivateObjectDefaults() {
        const auto sddl = L"D:(A;;GA;;;" + user.text + L")(A;;GA;;;SY)";
        if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl.c_str(), SDDL_REVISION_1,
                &descriptor.value, nullptr)) throw WinError("fixture-default-security");
        BOOL present = FALSE, defaulted = FALSE;
        if (!GetSecurityDescriptorDacl(descriptor.value, &present, &policy.DefaultDacl, &defaulted) ||
                !present || !policy.DefaultDacl || !IsValidAcl(policy.DefaultDacl))
            throw WinError("fixture-default-acl", ERROR_INVALID_ACL);
    }
    void requireUser(HANDLE token) const {
        const auto account = admin_token::variableInformation(token, TokenUser);
        admin_token::requireSameUser({user.user.data(),user.user.size()},account.view());
    }
    void verify(HANDLE token) const {
        requireUser(token);
        const auto info = admin_token::variableInformation(token, TokenDefaultDacl);
        const auto bytes = info.view();
        const auto actual = admin_token::read<TOKEN_DEFAULT_DACL>(bytes).DefaultDacl;
        const auto base = reinterpret_cast<std::uintptr_t>(bytes.data);
        const auto address = reinterpret_cast<std::uintptr_t>(actual);
        const auto size = policy.DefaultDacl->AclSize;
        check(address >= base && address-base >= sizeof(TOKEN_DEFAULT_DACL) &&
              address-base <= bytes.size && size <= bytes.size-(address-base) &&
              std::memcmp(actual,policy.DefaultDacl,size) == 0, "fixture-default-readback");
    }
public:
    static void setFor(const LimitedToken& limited) {
        PrivateObjectDefaults expected;
        const auto token = limited.token.value;
        expected.requireUser(token);
        if (!SetTokenInformation(token, TokenDefaultDacl, &expected.policy, sizeof(expected.policy)))
            throw WinError("fixture-set-default");
        expected.verify(token);
    }
    static void requireFor(HANDLE child) { PrivateObjectDefaults{}.verify(child); }
};

inline void requireLimited(HANDLE original) {
    Handle token;
    if (!OpenProcessToken(original, TOKEN_QUERY, &token.value)) throw WinError("fixture-child-token");
    const auto groups = admin_token::variableInformation(token.value, TokenGroups);
    const auto bytes = groups.view();
    const auto n = admin_token::read<DWORD>(bytes);
    constexpr size_t offset = offsetof(TOKEN_GROUPS, Groups);
    check(bytes.size >= offset && n <= (bytes.size - offset) / sizeof(SID_AND_ATTRIBUTES), "fixture-child-groups");
    bool denied = false;
    for (DWORD i = 0; i < n; ++i) {
        const auto group = admin_token::read<SID_AND_ATTRIBUTES>(bytes, offset + i * sizeof(SID_AND_ATTRIBUTES));
        const auto sid = admin_token::boundedSid(bytes, group.Sid, offset + n * sizeof(SID_AND_ATTRIBUTES));
        if (IsWellKnownSid(sid, WinBuiltinAdministratorsSid)) {
            check((group.Attributes & SE_GROUP_USE_FOR_DENY_ONLY) && !(group.Attributes & SE_GROUP_ENABLED), "fixture-admin");
            denied = true;
        }
    }
    check(denied && inspectToken(original).integrity == SECURITY_MANDATORY_MEDIUM_RID, "fixture-child-rights");
}

// Callers pin a fixed test image in a protected distribution directory.
// Each child has a restricted token, three pipes and a separate one-process Job.
class Child {
public:
    enum class Environment { empty, windowsDirectory };
    Child(const LaunchFilePin& image, const LimitedToken& token, Environment environment = Environment::empty,
          const weather_profile::Profile* profile = nullptr
#if defined(TAHTIAPURI_FMI_OFFLINE_DIRECT_VERIFIER) || defined(TAHTIAPURI_FMI_FIELD_BROKER)
          , Handle* directWriter = nullptr
#endif
          ) {
#ifdef TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION
        if (profile) role_ = profile->role();
#endif
        Handle input, output, errors;
        pipePair(input, writer_, writer_);
#if defined(TAHTIAPURI_FMI_OFFLINE_DIRECT_VERIFIER) || defined(TAHTIAPURI_FMI_FIELD_BROKER)
        if (directWriter) {
            check(directWriter->value && GetFileType(directWriter->value) == FILE_TYPE_PIPE, "direct-writer-pipe");
            const bool forecast =
#if defined(TAHTIAPURI_FMI_OFFLINE_FORECAST_STOP) || defined(TAHTIAPURI_FMI_OFFLINE_GROUP_CLOSURE) || \
    defined(TAHTIAPURI_FMI_FIELD_BROKER)
                role_ == weather_profile::Role::forecast;
#else
                false;
#endif
            check(forecast || role_ == weather_profile::Role::verifier, "direct-writer-role");
            auto& target = forecast ? output : errors;
            target.value = directWriter->value;
            directWriter->value = nullptr;
            if (!SetHandleInformation(target.value, HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT))
                throw WinError("direct-writer-inherit");
        }
#endif
        if (!output.value) pipePair(out_, output, out_);
        if (!errors.value) pipePair(err_, errors, err_);
        HANDLE allowed[]{input.value, output.value, errors.value};
        isolation::Attributes attributes(profile ? 3 : 2);
        alignas(DWORD) BYTE capabilitySid[SECURITY_MAX_SID_SIZE]{};
        SID_AND_ATTRIBUTES capability{capabilitySid, SE_GROUP_ENABLED};
        SECURITY_CAPABILITIES capabilities{};
        if (profile) {
            capabilities.AppContainerSid = profile->sid();
            if (profile->role() != weather_profile::Role::verifier) {
                DWORD size = sizeof(capabilitySid);
                if (!CreateWellKnownSid(WinCapabilityInternetClientSid,nullptr,capabilitySid,&size))
                    throw WinError("fixture-weather-capability");
                capabilities.Capabilities = &capability;
                capabilities.CapabilityCount = 1;
            }
            attributes.put(PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES, &capabilities, sizeof(capabilities));
        }
        attributes.put(PROC_THREAD_ATTRIBUTE_HANDLE_LIST, allowed, sizeof(allowed));
        job_.installForCreation(attributes.list);
        STARTUPINFOEXW si{};
        si.StartupInfo.cb = sizeof(si);
        si.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
        si.StartupInfo.hStdInput = input.value;
        si.StartupInfo.hStdOutput = output.value;
        si.StartupInfo.hStdError = errors.value;
        si.lpAttributeList = attributes.list;
        std::wstring env;
        if (environment == Environment::windowsDirectory || profile) {
            std::array<wchar_t, MAX_PATH> windows{};
            const UINT n = GetSystemWindowsDirectoryW(windows.data(), static_cast<UINT>(windows.size()));
            check(n && n < windows.size(), "fixture-windows-directory");
            const std::wstring path(windows.data(), n);
            std::wstring local;
            if (profile) {
                windows_runtime::LocalMemory storage;
                LPWSTR sidText = nullptr;
                if (!ConvertSidToStringSidW(profile->sid(), &sidText)) throw WinError("fixture-profile-sid");
                storage.value = sidText;
                struct Folder { PWSTR value = nullptr; ~Folder() { CoTaskMemFree(value); } } folder;
                const HRESULT result = GetAppContainerFolderPath(sidText, &folder.value);
                if (FAILED(result)) throw WinError("fixture-profile-directory", static_cast<DWORD>(result));
                check(folder.value && *folder.value, "fixture-profile-directory-empty");
                local = folder.value;
                env = L"APPDATA=" + local + L'\0' + L"LOCALAPPDATA=" + local + L'\0';
            }
            env += L"SystemRoot=" + path + L'\0';
            if (profile) {
                // All writable hints use the Windows-created attempt profile.
                env += L"TEMP=" + local + L'\0' + L"TMP=" + local + L'\0' + L"USERPROFILE=" + local + L'\0';
            }
            env += L"WINDIR=" + path + L'\0';
        } else {
            env += L'\0';
        }
        env += L'\0';
        auto command = quote(image.path);
        std::array<wchar_t, MAX_PATH> system{};
        const auto len = GetSystemDirectoryW(system.data(), static_cast<UINT>(system.size()));
        check(len && len < system.size(), "fixture-system");
        PROCESS_INFORMATION pi{};
        if (!CreateProcessAsUserW(token.token.value, image.path.c_str(), command.data(), nullptr, nullptr,
                TRUE, CREATE_SUSPENDED | DETACHED_PROCESS | EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT,
                env.data(), system.data(), &si.StartupInfo, &pi))
            throw WinError(profile ? "fixture-create-package" : "fixture-create-limited");
        process_.value = pi.hProcess;
        thread_.value = pi.hThread;
        job_.attachOriginalBeforeResume(process_.value);
        std::array<wchar_t, 1801> name{};
        DWORD size = static_cast<DWORD>(name.size());
        check(GetProcessId(process_.value) == pi.dwProcessId &&
            QueryFullProcessImageNameW(process_.value, 0, name.data(), &size) &&
            image.path == std::wstring_view(name.data(), size), "fixture-original-image");
        admin_token::requireOriginalUser(token.token.value, process_.value);
        if (profile) profile->requireProcess(process_.value);
        else requireLimited(process_.value);
        image.verify();
    }
    HANDLE original() const { return process_.value; }
    void deliverBootstrap(HANDLE file, HANDLE controller, HANDLE permit, HANDLE cancel) {
        check(thread_.value && !delivered_, "fixture-delivery-state");
        delivered_ = true;
        ChildHandles values{};
        const DWORD witnessAccess = PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE;
        const HANDLE sources[]{file, controller, permit, cancel};
        const DWORD rights[]{SealedWeatherBootstrap::readAccess, witnessAccess, witnessAccess, SYNCHRONIZE};
        for (size_t i = 0; i < values.size(); ++i) {
            HANDLE remote{};
            if (!DuplicateHandle(GetCurrentProcess(), sources[i], original(), &remote, rights[i], FALSE, 0))
                throw WinError("fixture-worker-handle");
            values[i] = reinterpret_cast<ULONG_PTR>(remote);
        }
        write(values.data(), sizeof(values));
    }
#ifdef TAHTIAPURI_OFFLINE_ROUTE_MESSAGES
    // Independent fixture expectation only. There is no release or grant.
    void routeFixture(const std::array<BYTE, 25>& expected) {
        check(thread_.value && delivered_ && !grantWritten_, "fixture-route-state");
        write(expected.data(), static_cast<DWORD>(expected.size()));
        eof();
    }
#endif
#ifdef TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION
    // Transfer only the original verifier's ciphertext pipes. Its result
    // stays in err_ and cannot be supplied by the network worker.
#ifdef TAHTIAPURI_FMI_OFFLINE_SEALED_PAIR
#ifdef TAHTIAPURI_FMI_OFFLINE_DIRECT_VERIFIER
#ifdef TAHTIAPURI_FMI_OFFLINE_PIPE_ANSWER
    // The ordinary broker owns only the two ciphertext endpoints. No
    // permission to read the receipt is retained or passed to the TLS peer.
    weather_dns::doh::PipeStream prepareAnswer(const ChildHandles& bootstrap,
                                               Handle& fromVerifier, Handle& toVerifier) {
        check(role_ == weather_profile::Role::verifier && thread_.value && !delivered_ &&
              writer_.value && out_.value && !err_.value && !fromVerifier.value &&
              !toVerifier.value, "pipe-answer-owner");
        // Configure the empty pipe before queuing the bootstrap. The
        // suspended verifier cannot consume pending bytes during a mode change.
        weather_dns::doh::PipeStream client(out_.value,writer_.value);
        receiveCancelledBootstrap(bootstrap);
        fromVerifier.value = out_.value;
        toVerifier.value = writer_.value;
        out_.value = writer_.value = nullptr;
        return client;
    }
#endif
    // The supervisor owns the only reader. The broker may confirm process
    // exit and the empty Job, but cannot supply the verifier's diagnostic.
    void finishDirectRefusal(ULONGLONG deadline) {
        check(role_ == weather_profile::Role::verifier && delivered_ && !writer_.value &&
              !out_.value && !err_.value, "direct-verifier-state");
        waitForExit(74, deadline);
    }
#endif
    void finishOfflineRouteRefusal(ULONGLONG deadline) {
        waitForExit(74, deadline);
        const auto failure = exitedDiagnostic();
        if (!failure) throw WinError("offline-no-native-diagnostic", ERROR_INVALID_DATA);
        const std::string_view stage(failure->what());
        const bool resolver = role_ == weather_profile::Role::dns;
        const auto code = failure->code;
        const bool noRoute = code == ERROR_NETWORK_UNREACHABLE || code == ERROR_HOST_UNREACHABLE ||
            code == ERROR_NOT_FOUND || code == ERROR_FILE_NOT_FOUND;
        const bool routeFailure =
            ((stage == "weather-best-interface" || stage == "weather-route-selection") && noRoute) ||
            ((stage == "weather-route-unavailable" || stage == "weather-route-identity") && code == ERROR_ACCESS_DENIED);
        const bool tlsFailure = (stage == "weather-schannel-handshake-input" && failure->code == ERROR_INVALID_DATA) ||
            (stage == "doh-relay-write" && (failure->code == ERROR_BROKEN_PIPE || failure->code == ERROR_NO_DATA));
        if (!(resolver ? routeFailure : role_ == weather_profile::Role::verifier && tlsFailure)) throw *failure;
        requireOutputEof();
        std::printf("%s %s %lu\n", resolver ? "resolver" : "verifier", failure->what(), failure->code);
    }
    void receiveCancelledBootstrap(const ChildHandles& sealed) {
        check(thread_.value && !delivered_, "fixture-sealed-pair-state");
        requireOriginalAlive();
        write(sealed.data(), sizeof(sealed));
        delivered_ = true;
    }
#endif
#ifdef TAHTIAPURI_FMI_FIELD_BROKER
    // Slots refer to this worker's table. The supervisor already
    // duplicated the four reduced handles directly into that table.
    void acceptSealedFrame(const ChildHandles& slots) {
        check(thread_.value && !delivered_ && role_, "field-worker-slots");
        requireOriginalAlive();
        DWORD mode=PIPE_READMODE_BYTE|PIPE_NOWAIT;
        if (!SetNamedPipeHandleState(writer_.value,&mode,nullptr,nullptr))
            throw WinError("field-worker-write-mode");
        delivered_=true;
        write(slots.data(),sizeof(slots));
    }
#endif
    void attachVerifier(Child& verifier) {
        check(role_ == weather_profile::Role::dns && verifier.role_ == weather_profile::Role::verifier &&
              this != &verifier && thread_.value && delivered_ && !grantWritten_ &&
              verifier.thread_.value && verifier.delivered_ && verifier.out_.value && verifier.writer_.value,
              "fixture-doh-handle-order");
        std::array<UINT64,2> frame{};
        HANDLE source[]{verifier.out_.value,verifier.writer_.value};
        DWORD rights[]{GENERIC_READ,GENERIC_WRITE};
        for (size_t i = 0; i < frame.size(); ++i) {
            HANDLE remote{};
            if (!DuplicateHandle(GetCurrentProcess(),source[i],original(),&remote,rights[i],FALSE,0))
                throw WinError("fixture-doh-duplicate");
            frame[i] = reinterpret_cast<ULONG_PTR>(remote);
        }
        write(frame.data(),sizeof(frame));
        closeChecked(verifier.out_);
        closeChecked(verifier.writer_);
    }

    // Only the original verifier retains this result writer. Its entire job
    // must have exited, so the exact length and EOF can be checked without
    // trusting a length field or waiting for more bytes from the child.
    std::optional<std::array<char,59>> finishVerifier(ULONGLONG deadline, bool cancelled) {
        check(role_ == weather_profile::Role::verifier && delivered_ && !writer_.value &&
              !out_.value && err_.value, "fixture-verifier-result-origin");
        waitForExit(cancelled ? 80 : 0,deadline);
        if (cancelled) {
            requireOutputEof();
            closeChecked(err_);
            return std::nullopt;
        }
        std::array<char,59> bytes{};
        DWORD available = 0, got = 0;
        check(PeekNamedPipe(err_.value,nullptr,0,nullptr,&available,nullptr) && available == bytes.size() &&
              ReadFile(err_.value,bytes.data(),available,&got,nullptr) && got == bytes.size(),
              "fixture-verifier-result-size");
        requireOutputEof();
        closeChecked(err_);
        return bytes;
    }
#endif
    void expectByte(BYTE expected, ULONGLONG deadline) {
        for (;;) {
            requireOriginalAlive();
            if (GetTickCount64() >= deadline) throw WinError("fixture-request-timeout", ERROR_TIMEOUT);
            DWORD available = 0;
            if (!PeekNamedPipe(out_.value, nullptr, 0, nullptr, &available, nullptr))
                throw WinError("fixture-request-pipe");
            if (available) {
                BYTE request{};
                DWORD received = 0;
                check(available == 1 && ReadFile(out_.value, &request, 1, &received, nullptr) &&
                    received == 1 && request == expected, "fixture-request");
                return;
            }
            Sleep(1);
        }
    }

    // Fixed test protocol over the child's original stdio. Read one line
    // including its terminator; a later finish() still requires empty EOF.
    std::string exchangeLine(std::string_view command, ULONGLONG deadline) {
        return exchangeLine(command,deadline,[] {});
    }

    template<class Pending>
    std::string exchangeLine(std::string_view command, ULONGLONG deadline,const Pending& whilePending) {
        if (command.empty() || command.size() > 32 ||
            !std::all_of(command.begin(), command.end(), [](char c) {
                return (c >= 'a' && c <= 'z') || c == '-' || c == '4' || c == '6';
            })) throw WinError("fixture-command", ERROR_INVALID_DATA);
        const auto request = std::string(command) + '\n';
        write(request.data(), static_cast<DWORD>(request.size()));
        whilePending();
        std::string reply;
        while (GetTickCount64() < deadline && reply.size() < 256) {
            DWORD available = 0;
            if (!PeekNamedPipe(out_.value, nullptr, 0, nullptr, &available, nullptr))
                throw WinError("fixture-reply-eof");
            if (!available) { Sleep(1); continue; }
            char byte{};
            DWORD got = 0;
            if (!ReadFile(out_.value, &byte, 1, &got, nullptr) || got != 1)
                throw WinError("fixture-reply-read");
            if (byte == '\n') {
                if (!reply.empty() && reply.back() == '\r') reply.pop_back();
                return reply;
            }
            reply.push_back(byte);
        }
        throw WinError("fixture-reply-bound", ERROR_INVALID_DATA);
    }

#ifdef TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION
    void requestLoopbackControl() {
        const BYTE command = 'C';
        write(&command,sizeof(command));
    }
#endif
    void acknowledge() {
        const BYTE response = 'A';
        write(&response, sizeof(response));
        eof();
    }

    void requireOriginalAlive() const {
        const auto counts = job_.processCounts();
        check(counts.total == 1 && counts.active == 1 &&
            WaitForSingleObject(original(), 0) == WAIT_TIMEOUT, "fixture-owner-gone");
    }
    void sendGrant(const weather_endpoint::AdmissionPacket& grant) {
        check(delivered_ && !grantWritten_ && thread_.value, "fixture-grant-state");
        write(grant.data(), static_cast<DWORD>(grant.size()));
        grantWritten_ = true;
    }
    void sendMismatchedDnsRelease(std::array<BYTE, 16> lease) {
        lease.back() ^= 1;
        sendDnsRelease(lease);
    }
    void sendDnsRelease(const std::array<BYTE,16>& lease) {
        check(delivered_ && !grantWritten_ && thread_.value, "fixture-grant-state");
        write(lease.data(), static_cast<DWORD>(lease.size()));
        grantWritten_ = true;
    }
    void stopAndProveEmpty() {
        windows_runtime::TerminationBudget budget(windows_runtime::windowsProcessWitnessApi(), GetTickCount64()+3000);
        job_.terminateAndWait(budget);
    }
    void requirePendingDns() const {
        if (WaitForSingleObject(original(), 0) != WAIT_OBJECT_0) {
            requireOriginalAlive();
            return;
        }
        if (auto failure = exitedDiagnostic()) throw *failure;
        DWORD code = 0;
        if (!GetExitCodeProcess(original(),&code)) throw WinError("dns-witness-exit-code");
        throw WinError("dns-witness-worker-exited",code);
    }
    // A diagnostic is informational only. No raw child text or result frame
    // leaves this reader. Only query a signalled original and never wait for it.
    std::optional<WinError> exitedDiagnostic() const {
        // Only propagate a fixed, bounded native diagnostic from our pinned image.
        DWORD code = 0;
        if (WaitForSingleObject(original(),0) != WAIT_OBJECT_0 || !GetExitCodeProcess(original(),&code) || code != 74)
            return std::nullopt;
        DWORD available = 0, got = 0;
        std::array<char,96> message{};
        if (PeekNamedPipe(err_.value, nullptr, 0, nullptr, &available, nullptr) &&
            available && available < message.size() &&
            ReadFile(err_.value,message.data(),available,&got,nullptr) && got==available) {
            for (const char* stage : {
#ifdef TAHTIAPURI_FMI_OFFLINE_SEALED_PAIR
                                     "weather-best-interface","weather-route-selection","weather-route-unavailable",
                                     "weather-route-identity","weather-schannel-handshake-input",
#endif
                                     "dns-connect","dns-socket-interface","dns-interface","weather-dns-send",
                                     "weather-dns-receive","dns-socket-open","weather-tcp-peer","weather-tcp-connect",
                                     "weather-tcp-interface","weather-tcp-interface-readback","doh-interface",
                                     "weather-tcp-interface-mismatch","weather-tcp-socket","weather-tcp-event-select",
                                     "weather-tcp-connect-event","weather-tcp-connect-wait","weather-tcp-connect-state",
                                     "weather-tcp-peer-readback","weather-tcp-peer-mismatch","weather-tcp-event-detach",
                                     "dns-release-eof","dns-release-read","dns-release-count","dns-release-size",
                                     "doh-startup","weather-schannel-credentials","weather-schannel-initial-context",
                                     "weather-schannel-initial-token","doh-relay-shutdown","doh-relay-receive","doh-relay-write",
                                     "doh-relay-peek","doh-relay-read","doh-relay-pipe-mode","weather-certificate-peer",
                                     "weather-certificate-dns-san","weather-certificate-chain","weather-certificate-chain-shape",
                                     "weather-certificate-ssl-policy","weather-certificate-chain-trust"}) {
                const std::string prefix = std::string(stage) + " (";
                const std::string_view line(message.data(),got);
                if (line.substr(0,prefix.size()) != prefix) continue;
                const char* first = line.data()+prefix.size();
                const char* last = line.data()+line.size();
                DWORD native = 0;
                const auto parsed = std::from_chars(first,last,native);
                const std::string_view ending(parsed.ptr,last-parsed.ptr);
                if (parsed.ec == std::errc{} && (ending == ")\r\n" || ending == ")\n"))
                    return WinError(stage,native);
            }
        }
        return std::nullopt;
    }
    bool grantWritten() const { return grantWritten_; }
    void resume() {
        check(thread_.value && ResumeThread(thread_.value) == 1, "fixture-resume");
        closeChecked(thread_);
    }
    void eof() { closeChecked(writer_); }
    void finish(DWORD expected, ULONGLONG deadline = UINT64_MAX) {
        waitForExit(expected, deadline);
        requireOutputEof();
    }

    std::string finishWithReceipt(ULONGLONG deadline) {
        waitForExit(0, deadline);
        DWORD available = 0, count = 0;
        if (!PeekNamedPipe(out_.value, nullptr, 0, nullptr, &available, nullptr) ||
            !available || available > 256) throw WinError("fixture-receipt-size", ERROR_INVALID_DATA);
        std::string result(available, '\0');
        if (!ReadFile(out_.value, result.data(), available, &count, nullptr) || count != available)
            throw WinError("fixture-receipt-read", ERROR_INVALID_DATA);
        requireOutputEof();
        return result;
    }
private:
    void waitForExit(DWORD expected, ULONGLONG deadline) {
        windows_runtime::TerminationBudget budget(windows_runtime::windowsProcessWitnessApi(), deadline);
        check(WaitForSingleObject(original(), budget.remaining()) == WAIT_OBJECT_0, "fixture-child-timeout");
        while (job_.active()) budget.pause();
        const auto code = job_.requireNormalClose();
        if (code != expected) throw WinError("fixture-child-exit", code);
    }

    void requireOutputEof() const {
        for (auto pipe : {out_.value, err_.value}) {
            if (!pipe) continue; // An attached verifier transferred its ciphertext output.
            DWORD bytes = 0;
            check(!PeekNamedPipe(pipe, nullptr, 0, nullptr, &bytes, nullptr) && GetLastError() == ERROR_BROKEN_PIPE,
                "fixture-output-eof");
        }
    }

    // The job terminates its original child on all unwind paths.
    Handle process_, thread_, writer_, out_, err_;
    TrafficJob job_;
#ifdef TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION
    std::optional<weather_profile::Role> role_;
#endif
    bool delivered_ = false;
    bool grantWritten_ = false;
    void write(const void* data, DWORD size) {
        DWORD count = 0;
        if (!WriteFile(writer_.value, data, size, &count, nullptr) || count != size)
            throw WinError("fixture-channel-write");
    }
};

} // namespace weather_bootstrap_fixture
