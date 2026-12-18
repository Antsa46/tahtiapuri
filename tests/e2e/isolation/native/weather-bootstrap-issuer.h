#pragma once
#include "weather-wfp-admin-root.h"
#include "weather-wfp-admin-token.h"
#include "../../../../apps/desktop/native/weather-bootstrap.h"

#ifdef TAHTIAPURI_FMI_DESKTOP_REQUESTER
#include "../../../../apps/desktop/native/weather-doh-bootstrap.h"
#ifdef TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION
#include "../../../../apps/desktop/native/weather-doh-verifier.h"
#include "weather-wfp-worker-image.h"
#endif
#include "../../../../apps/desktop/native/weather-dns.h"
#endif

#if defined(TAHTIAPURI_FMI_DESKTOP_REQUESTER) && defined(TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION)
namespace weather_field { class DnsPreparation; }
namespace weather_bootstrap_fixture {
class DesktopDohExchange;
class DesktopOriginal;
#ifdef TAHTIAPURI_FMI_OFFLINE_SEALED_PAIR
class OfflineConfirmedPair;
#endif
}
#endif

#ifdef TAHTIAPURI_OFFLINE_ROUTE_MESSAGES
#if defined(TAHTIAPURI_FMI_DESKTOP_REQUESTER) || defined(TAHTIAPURI_FMI_CLOUDFLARE_FIELD) || defined(TAHTIAPURI_FMI_PRIVATE_DOH_FIXTURE) || defined(TAHTIAPURI_FMI_VPN_WORKER)
#error The isolated protocol test cannot issue messages for a field build.
#endif
namespace weather_bootstrap_fixture { class RouteMessages; }
#endif

namespace weather_wfp {

#if defined(TAHTIAPURI_FMI_DESKTOP_REQUESTER) && defined(TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION)
// Owned by the desktop supervisor. Only its confirmation reader can arm it.
class ConfirmedForecastRequest {
public:
    ConfirmedForecastRequest(const ConfirmedForecastRequest&) = delete;
    ConfirmedForecastRequest& operator=(const ConfirmedForecastRequest&) = delete;

    HANDLE originalUntil(std::string_view runId, ULONGLONG end) const {
        if (runId != runId_) throw WinError("weather-issue-confirmation-run", ERROR_INVALID_DATA);
        if (!original_ || !end || end > deadline_ || GetTickCount64() >= end ||
                WaitForSingleObject(original_, 0) != WAIT_TIMEOUT)
            throw WinError("weather-issue-confirmation", ERROR_INVALID_STATE);
        return original_;
    }

private:
    friend class weather_bootstrap_fixture::DesktopOriginal;
    friend class weather_field::DnsPreparation;
#ifdef TAHTIAPURI_FMI_OFFLINE_SEALED_PAIR
    friend class weather_bootstrap_fixture::OfflineConfirmedPair;
#endif
    explicit ConfirmedForecastRequest(const AdminJournalRoot& root) : runId_(root.runId()) {}
    const std::string runId_;
    HANDLE original_ = nullptr; // Borrowed from the owning supervisor.
    ULONGLONG deadline_ = 0;
};

// This witness never crosses IPC. Only the exchange that owns the two DNS
// Jobs, their sealed channels and the WFP revocation can construct it.
class ConfirmedResolverTarget {
public:
    ConfirmedResolverTarget(const ConfirmedResolverTarget&) = delete;
    ConfirmedResolverTarget& operator=(const ConfirmedResolverTarget&) = delete;
    const weather_endpoint::Peer& peer() const { return answer_.peer; }
    UINT64 end() const { return answer_.end; }

    UINT64 interfaceLuid() const { return dnsInterface_; }

    void requireCurrent(HANDLE controller, const weather_endpoint::Admission& admission) const {
        const auto actual = weather_bootstrap::detail::sampleProcess(controller);
        if (request_.originalUntil(run_, admission.end) != controller ||
            actual.id != controller_.id || actual.created != controller_.created ||
            admission.lease != answer_.lease || admission.peer.family != answer_.peer.family ||
            admission.peer.address != answer_.peer.address || admission.end > answer_.end ||
            GetTickCount64() >= admission.end)
            throw WinError("weather-verified-target-mismatch",ERROR_INVALID_DATA);
    }

private:
    friend class weather_bootstrap_fixture::DesktopDohExchange;
    ConfirmedResolverTarget(const ConfirmedForecastRequest& request, std::string_view run,
                            const weather_endpoint::Admission& answer, UINT64 dnsInterface)
        : request_(request), run_(run), controller_(weather_bootstrap::detail::sampleProcess(
              request.originalUntil(run,answer.end))), answer_(answer), dnsInterface_(dnsInterface) {
        if (!dnsInterface_ || weather_profile::nonce(answer_.lease) != run_)
            throw WinError("weather-verified-target-binding",ERROR_INVALID_DATA);
    }
    const ConfirmedForecastRequest& request_;
    const std::string run_;
    const weather_bootstrap::Process controller_;
    const weather_endpoint::Admission answer_;
    const UINT64 dnsInterface_;
};
#endif

// Offline controller. The owner supplies the original, still-suspended worker
// and the original permit owner. A record is never reopened as a new attempt.
class SealedWeatherBootstrap {
public:
    static constexpr DWORD readAccess = FILE_READ_DATA | FILE_READ_ATTRIBUTES | READ_CONTROL | SYNCHRONIZE;

    SealedWeatherBootstrap(const AdminJournalRoot& root, HANDLE worker, HANDLE permitOwner,
                           const weather_endpoint::Admission& admission)
        : SealedWeatherBootstrap(root, worker, GetCurrentProcess(), permitOwner, admission) {}

    static SealedWeatherBootstrap fromPermitOwner(const AdminJournalRoot& root, HANDLE worker, HANDLE controller,
                                                  const weather_endpoint::Admission& admission) {
        return SealedWeatherBootstrap(root, worker, controller, GetCurrentProcess(), admission);
    }

#ifdef TAHTIAPURI_FMI_DESKTOP_REQUESTER
    static SealedWeatherBootstrap forFixedRequest(const AdminJournalRoot& root, HANDLE worker, HANDLE controller,
            const weather_dns::FixedHttpsTarget& source, const weather_endpoint::Admission& admission) {
        source.requireCurrent(admission);
        return sealFixedRequest(root,worker,controller,GetCurrentProcess(),admission);
    }
#ifdef TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION
    static SealedWeatherBootstrap forFixedRequest(const AdminJournalRoot& root, HANDLE worker,
            const FmiWorkerImage& image, const ConfirmedForecastRequest& request,
            const ConfirmedResolverTarget& source, const weather_endpoint::Admission& admission) {
        const auto controller = requireRole(root,worker,image,request,admission.end,weather_profile::Role::forecast);
        source.requireCurrent(controller,admission);
        return sealFixedRequest(root,worker,controller,GetCurrentProcess(),admission);
    }
#endif
private:
    static SealedWeatherBootstrap sealFixedRequest(const AdminJournalRoot& root,HANDLE worker,HANDLE controller,
                                                   HANDLE permitOwner, const weather_endpoint::Admission& admission) {
        const auto encode = [](const weather_bootstrap::Processes& processes, const weather_endpoint::Admission& grant) {
            auto packet = weather_bootstrap::encode(processes, grant);
            std::copy(weather_bootstrap::requestMagic.begin(), weather_bootstrap::requestMagic.end(), packet.begin());
            return packet;
        };
        return SealedWeatherBootstrap(root, worker, controller, permitOwner, admission, encode,
            weather_bootstrap::decodeFixedRequest, L"weather-https-bootstrap.bin");
    }

public:
    static SealedWeatherBootstrap forDns(const AdminJournalRoot& root, HANDLE worker, HANDLE controller,
                                          const weather_dns::bootstrap::Lookup& lookup) {
        return SealedWeatherBootstrap(root, worker, controller, GetCurrentProcess(), lookup,
            weather_dns::bootstrap::encode, weather_dns::bootstrap::decode, L"weather-dns-bootstrap.bin");
    }
#ifdef TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION
    static SealedWeatherBootstrap forVerifier(const AdminJournalRoot& root, HANDLE verifier,
            const FmiWorkerImage& image, const ConfirmedForecastRequest& request, const weather_dns::doh::Question& question) {
        const auto controller = requireRole(root, verifier, image, request, question.end, weather_profile::Role::verifier);
        return SealedWeatherBootstrap(root, verifier, controller, GetCurrentProcess(), question,
            weather_dns::verifier::encode, weather_dns::verifier::decode, L"weather-verifier-bootstrap.bin");
    }

    static SealedWeatherBootstrap forDoh(const AdminJournalRoot& root, HANDLE worker,
            const FmiWorkerImage& image, const ConfirmedForecastRequest& request, const weather_dns::bootstrap::DohLookup& lookup) {
        const auto controller = requireRole(root, worker, image, request, lookup.end, weather_profile::Role::dns);
        return SealedWeatherBootstrap(root, worker, controller, GetCurrentProcess(), lookup,
            weather_dns::bootstrap::encodeDoh, weather_dns::bootstrap::decodeDoh, L"weather-doh-bootstrap.bin");
    }
#endif
#endif

    HANDLE reader() const { return reader_.value; }

private:
#ifdef TAHTIAPURI_OFFLINE_ROUTE_MESSAGES
    friend class weather_bootstrap_fixture::RouteMessages;
#endif
#if defined(TAHTIAPURI_FMI_DESKTOP_REQUESTER) && defined(TAHTIAPURI_FMI_DNS_POLICY_OBSERVATION)
#ifdef TAHTIAPURI_FMI_OFFLINE_SEALED_PAIR
    friend class weather_bootstrap_fixture::OfflineConfirmedPair;
#endif
    // The original request and the two role images must be checked before
    // binding the separate, pinned permit owner to both records.
    friend class weather_field::DnsPreparation;
    static HANDLE requireRole(const AdminJournalRoot& root, HANDLE child, const FmiWorkerImage& image,
                              const ConfirmedForecastRequest& request,
                              ULONGLONG end, weather_profile::Role role) {
        const HANDLE controller = request.originalUntil(root.runId(), end);
        image.requireOriginal(child);
        weather_profile::Profile(root.runId(), role).requireProcess(child);
        Handle user;
        if (!OpenProcessToken(controller, TOKEN_QUERY, &user.value)) throw WinError("weather-issue-desktop-token");
        admin_token::requireOriginalUser(user.value, child);
        return request.originalUntil(root.runId(), end);
    }
#endif

    SealedWeatherBootstrap(const AdminJournalRoot& root, HANDLE worker, HANDLE controller, HANDLE permitOwner,
                           const weather_endpoint::Admission& admission)
        : SealedWeatherBootstrap(root, worker, controller, permitOwner, admission, weather_bootstrap::encode,
                                 weather_bootstrap::decode, L"weather-bootstrap.bin") {}

    template<class Value, class Encoder, class Decoder>
    SealedWeatherBootstrap(const AdminJournalRoot& root, HANDLE worker, HANDLE controller, HANDLE permitOwner,
                           const Value& value, Encoder encode, Decoder decode, const wchar_t* leaf) {
        requireCurrentElevatedAdminToken();
        root.verify();
        const auto originals = [&]() -> weather_bootstrap::Processes {
            using weather_bootstrap::detail::sampleProcess;
            return {sampleProcess(worker), sampleProcess(controller), sampleProcess(permitOwner)};
        };
        const auto packet = encode(originals(), value);
        requireCurrent(decode(packet, originals(), GetTickCount64()), root.runId());

        const auto path = root.directory().path + L"\\" + std::wstring(leaf);
        const auto name = L"\\\\?\\" + path;
        windows_runtime::LocalMemory descriptor;
        if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(L"O:BAD:P(A;;FA;;;BA)(A;;FA;;;SY)",
                SDDL_REVISION_1, &descriptor.value, nullptr))
            throw WinError("weather-issue-descriptor");
        requireAdminFileSecurity(descriptor.value);
        SECURITY_ATTRIBUTES security{sizeof(security), descriptor.value, FALSE};
        Handle writer(CreateFileW(name.c_str(), GENERIC_WRITE | FILE_READ_ATTRIBUTES | READ_CONTROL,
            FILE_SHARE_READ, &security, CREATE_NEW, FILE_FLAG_OPEN_REPARSE_POINT, nullptr));
        if (writer.value == INVALID_HANDLE_VALUE) throw WinError("weather-issue-create");
        // Preserve the original file identity and deny replacement across the
        // last writer close. Its final last-write timestamp is sampled afterwards.
        Handle anchor(CreateFileW(name.c_str(), FILE_READ_ATTRIBUTES | READ_CONTROL,
            FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT, nullptr));
        if (anchor.value == INVALID_HANDLE_VALUE) throw WinError("weather-issue-anchor");
        DWORD written = 0;
        if (!WriteFile(writer.value, packet.data(), static_cast<DWORD>(packet.size()), &written, nullptr) ||
            written != packet.size() || !FlushFileBuffers(writer.value))
            throw WinError("weather-issue-write");
        const auto initial = weather_bootstrap::detail::inspectFile(writer.value, packet.size());
        if (initial.path != path || !weather_bootstrap::detail::sameFile(initial,
                weather_bootstrap::detail::inspectFile(anchor.value, packet.size())))
            throw WinError("weather-issue-original", ERROR_INVALID_DATA);
        if (!CloseHandle(writer.value)) throw WinError("weather-issue-writer-close");
        writer.value = nullptr;

        reader_.value = CreateFileW(name.c_str(), readAccess, FILE_SHARE_READ, nullptr,
            OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
        if (reader_.value == INVALID_HANDLE_VALUE) throw WinError("weather-issue-seal");
        const auto sealed = weather_bootstrap::detail::inspectFile(anchor.value, packet.size());
        if (!weather_bootstrap::detail::sameFile(sealed, weather_bootstrap::detail::inspectFile(reader_.value, packet.size())))
            throw WinError("weather-issue-sealed-id", ERROR_INVALID_DATA);
        std::decay_t<decltype(packet)> actual{};
        DWORD received = 0;
        if (!ReadFile(reader_.value, actual.data(), static_cast<DWORD>(actual.size()), &received, nullptr) ||
            received != actual.size() || actual != packet)
            throw WinError("weather-issue-readback", ERROR_INVALID_DATA);
        root.verify();
        requireCurrent(decode(packet, originals(), GetTickCount64()), root.runId());
    }

    // Borrows the sealed local handle. Distribution belongs to the owner of
    // the suspended child and must finish before the child can consume it.
    Handle reader_;

    template<class Grant>
    static void requireCurrent(const std::optional<Grant>& decoded, std::string_view runId) {
        if (!decoded || runId.size() != 2 * decoded->lease.size()) throw WinError("weather-issue-grant", ERROR_INVALID_DATA);
        constexpr char hex[] = "0123456789abcdef";
        for (std::size_t i = 0; i < decoded->lease.size(); ++i) {
            const auto b = decoded->lease[i];
            if (runId[i * 2] != hex[b >> 4] || runId[i * 2 + 1] != hex[b & 15])
                throw WinError("weather-issue-run", ERROR_INVALID_DATA);
        }
    }
};

} // namespace weather_wfp
