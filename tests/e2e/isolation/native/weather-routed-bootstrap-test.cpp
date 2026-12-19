// Standalone, synthetic Windows Sandbox protocol test. No socket or WFP APIs.
#define TAHTIAPURI_OFFLINE_ROUTE_MESSAGES
#include "weather-bootstrap-test-child.h"
#include "weather-routed-bootstrap-cases.h"
#include "../../../../apps/desktop/native/weather-routed-channel.h"
#include "../../../../apps/desktop/native/weather-selected-route.h"
#include <cstdio>
#include <exception>

namespace weather_bootstrap_fixture {
namespace routed = weather_bootstrap::routed;
using weather_wfp::AdminJournalRoot;
using weather_wfp::SealedWeatherBootstrap;
using weather_route::RequestRoute;
using weather_route::RouteInterface;
using weather_dns::bootstrap::DohLookup;
using weather_endpoint::Admission;

using weather_route::Phase;
static constexpr weather_endpoint::Peer forecastPeer{4, {8, 8, 4, 4}};
static constexpr RouteInterface fixtureInterface{{1, 2}, 100, 4};

template<class Test>
static void refused(const char* stage, Test test) {
    try { test(); }
    catch (const WinError& error) {
        if (std::string_view(error.what()) == stage) return;
        throw;
    }
    throw std::runtime_error("protocol-expected-refusal");
}

// Two independent lifetime witnesses. Only this test's own inert, time-limited
// children are used. No discovery, account changes or access to other processes.
class Witness {
    Handle process_;
public:
    explicit Witness(const std::wstring& image) {
        std::wstring args = quote(image) + L" --wait";
        STARTUPINFOW startup{};
        startup.cb = sizeof(startup);
        PROCESS_INFORMATION pi{};
        if (!CreateProcessW(image.c_str(), args.data(), nullptr, nullptr, FALSE, CREATE_NO_WINDOW,
                            nullptr, nullptr, &startup, &pi)) throw WinError("protocol-witness");
        const Handle thread(pi.hThread);
        process_.value = pi.hProcess;
    }
    HANDLE get() const { return process_.value; }
    void finish() const {
        DWORD code{};
        check(WaitForSingleObject(get(), 8500) == WAIT_OBJECT_0 && GetExitCodeProcess(get(), &code) && !code,
              "protocol-witness-exit");
    }
    ~Witness() { WaitForSingleObject(get(), 8500); }
};

class Pipe {
    Handle read_;
public:
    template<class Bytes>
    explicit Pipe(const Bytes& data) {
        Handle writer;
        DWORD count = 0;
        if (!CreatePipe(&read_.value, &writer.value, nullptr, 0) ||
            !WriteFile(writer.value, data.data(), static_cast<DWORD>(data.size()), &count, nullptr) ||
            count != data.size()) throw WinError("protocol-pipe");
    }
    HANDLE get() const { return read_.value; }
};

// Accept only absence reported by a route lookup. A malformed request,
// access denial, timeout, empty pipe or adapter read error is a test failure.
template<class Operation>
static void noRoute(Operation operation) {
    try { operation(); }
    catch (const WinError& e) {
        const std::string_view stage(e.what());
        if ((stage == "weather-best-interface" || stage == "weather-route-selection") &&
            (e.code == ERROR_NETWORK_UNREACHABLE || e.code == ERROR_HOST_UNREACHABLE ||
             e.code == ERROR_NOT_FOUND || e.code == ERROR_FILE_NOT_FOUND)) return;
        throw;
    }
    throw std::runtime_error("protocol-unexpected-route");
}

static DohLookup fixtureLookup(const RequestRoute& route, UINT64 until) {
    return {{route.lease, weather_dns::doh::controlledPeer, route.original.luid, 0, 1, until},
            std::string(weather_dns::doh::controlledTemplate)};
}

// This suspended-child control models a route lost after sealing. It does
// not grant access or depend on the controller finding a route in the guest.
static std::string offlineReader() {
    requireLimited(GetCurrentProcess());
    const HANDLE input = GetStdHandle(STD_INPUT_HANDLE);
    return weather_bootstrap::Channel::withOriginals(input, GetStdHandle(STD_OUTPUT_HANDLE),
        GetStdHandle(STD_ERROR_HANDLE), [&](HANDLE file, HANDLE controller, HANDLE permit, HANDLE cancel,
                                           const weather_grant::OriginalOwners& owners) {
        std::array<BYTE, 25> expected{};
        DWORD received = 0;
        check(GetFileType(input) == FILE_TYPE_PIPE &&
              ReadFile(input, expected.data(), static_cast<DWORD>(expected.size()), &received, nullptr) &&
              received == expected.size(), "protocol-expectation");
        const auto phase = static_cast<Phase>(expected[0]);
        check(phase == Phase::doh || phase == Phase::forecast, "protocol-phase");
        weather_route::Lease lease{};
        std::copy_n(expected.begin() + 1, lease.size(), lease.begin());
        const auto until = weather_bootstrap::detail::decodeNumber(expected, 17, 8);
        const RequestRoute retained{lease, fixtureInterface};
        const auto target = phase == Phase::doh ? weather_dns::doh::controlledPeer : forecastPeer;
        unsigned observations = 0;
        const auto sample = [&](const weather_endpoint::Peer& peer) {
            check(peer.family == target.family && peer.address == target.address, "protocol-wrong-target");
            ++observations;
            return weather_route::observeSelected(peer);
        };
        routed::Receiver receiver(file, controller, permit, cancel, retained);
        bool operated = false;
        noRoute([&] {
            if (phase == Phase::doh) receiver.doh(input, fixtureLookup(retained, until), sample);
            else (void)receiver.forecast(input, {lease, forecastPeer, until}, sample,
                [&](const auto&) { operated = true; return std::string("unexpected"); });
        });
        check(!operated && observations == 1, "protocol-route-count");
        owners.requireLive();
        weather_grant::detail::remaining(cancel, until);
        BYTE extra{};
        check(!ReadFile(input, &extra, 1, &received, nullptr) && GetLastError() == ERROR_BROKEN_PIPE,
              "protocol-unexpected-release");
        return std::string(phase == Phase::doh ? "missing-doh" : "missing-forecast");
    });
}

class RouteMessages {
    static constexpr wchar_t dns[] = L"weather-doh-bootstrap.bin";
    static constexpr wchar_t fmi[] = L"weather-https-bootstrap.bin";

    static SealedWeatherBootstrap seal(const AdminJournalRoot& root, HANDLE controller, HANDLE permit,
                                       const DohLookup& lookup, const RequestRoute& route,
                                       HANDLE worker = GetCurrentProcess()) {
        return SealedWeatherBootstrap(root, worker, controller, permit, lookup,
            [&](const auto& live, const auto& value) { return routed::encodeDoh(live, value, route); },
            [&](const auto& bytes, const auto& live, UINT64 now) {
                return routed::decodeDoh(bytes, live, now, lookup, route, route.original);
            }, dns);
    }
    static SealedWeatherBootstrap seal(const AdminJournalRoot& root, HANDLE controller, HANDLE permit,
                                       const Admission& grant, const RequestRoute& route,
                                       HANDLE worker = GetCurrentProcess()) {
        return SealedWeatherBootstrap(root, worker, controller, permit, grant,
            [&](const auto& live, const auto& value) { return routed::encodeForecast(live, value, route); },
            [&](const auto& bytes, const auto& live, UINT64 now) {
                return routed::decodeForecast(bytes, live, now, grant, route, route.original);
            }, fmi);
    }

    template<class Old, class Frame>
    static void lengths(HANDLE file, HANDLE controller, HANDLE permit) {
        constexpr auto length = Frame{}.size();
        refused("weather-bootstrap-file-shape", [&] {
            weather_bootstrap::Reader reader;
            (void)reader.readAs<Old>(file, controller, permit, [](const auto&, const auto&, UINT64) {
                return std::optional<bool>(true);
            });
        });
        (void)weather_bootstrap::detail::inspectFile(file, length);
    }

    // The usual issuer never produces malformed lengths. Use a separate
    // file in the same private directory, with no transfer or write access
    // from the reader. A short frame must fail before any pipe is consumed.
    template<class Receive>
    static void wrongLengths(const AdminJournalRoot& root, SECURITY_ATTRIBUTES& security,
                             size_t oldSize, size_t length, Receive receive) {
        std::array<BYTE, routed::DohFrame{}.size() + 1> bytes{};
        const auto path = root.directory().path + L"\\length.bin";
        for (const size_t wrong : {oldSize, length - 1, length + 1}) {
            root.verify();
            {
                Handle writer(CreateFileW(path.c_str(), GENERIC_WRITE, 0, &security, CREATE_NEW,
                                          FILE_FLAG_OPEN_REPARSE_POINT, nullptr));
                DWORD count{};
                if (writer.value == INVALID_HANDLE_VALUE || wrong > bytes.size() ||
                    !WriteFile(writer.value, bytes.data(), static_cast<DWORD>(wrong), &count, nullptr) ||
                    count != wrong) throw WinError("protocol-length-write");
            }
            {
                Handle reader(CreateFileW(path.c_str(), SealedWeatherBootstrap::readAccess, FILE_SHARE_READ,
                                          nullptr, OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT, nullptr));
                (void)weather_bootstrap::detail::inspectFile(reader.value, wrong);
                refused("weather-bootstrap-file-shape", [&] { receive(reader.value); });
            }
            if (!DeleteFileW(path.c_str())) throw WinError("protocol-length-cleanup");
        }
    }

    static void run(const AdminJournalRoot& root, HANDLE controller, HANDLE permit,
                    const RequestRoute& retained, const RouteInterface& fresh, SECURITY_ATTRIBUTES& security) {
        const auto until = GetTickCount64() + weather_endpoint::maxAdmissionMs;
        const auto lookup = fixtureLookup(retained, until);
        const Admission grant{retained.lease, forecastPeer, until};
        const Handle cancel(CreateEventW(nullptr, TRUE, FALSE, nullptr));
        if (!cancel.value) throw WinError("protocol-event");
        auto different = fresh;
        ++different.index;
        auto stale = retained.lease;
        stale[0] ^= 1;
        const RequestRoute another{stale, fresh};
        unsigned samples = 0;
        const auto observeDns = [&](const auto& peer) {
            ++samples;
            check(peer.family == lookup.resolver.family && peer.address == lookup.resolver.address, "protocol-resolver");
            return fresh;
        };
        {
            const auto sealed = seal(root, controller, permit, lookup, retained);
            const auto file = sealed.reader();
            lengths<weather_dns::bootstrap::DohPacket, routed::DohFrame>(file, controller, permit);
            const auto receiver = [&] { return routed::Receiver(file, controller, permit, cancel.value, retained); };
            const Pipe valid(lookup.lease), invalid(stale);
            wrongLengths(root, security, weather_dns::bootstrap::DohPacket{}.size(), routed::DohFrame{}.size(),
                [&](HANDLE bad) { routed::Receiver(bad, controller, permit, cancel.value, retained)
                    .doh(valid.get(), lookup, observeDns); });
            refused("weather-bootstrap-content", [&] {
                routed::Receiver(file, controller, permit, cancel.value, another).doh(valid.get(), lookup, observeDns);
            });
            check(!samples, "protocol-dns-premature-observation");
            refused("dns-release-bytes", [&] { receiver().doh(invalid.get(), lookup, observeDns); });
            unsigned reads = 0;
            const Pipe changing(lookup.lease);
            refused("weather-bootstrap-route-changed", [&] {
                receiver().doh(changing.get(), lookup, [&](const auto&) { return ++reads == 1 ? fresh : different; });
            });
            check(reads == 2, "protocol-dns-resample");
            auto single = receiver();
            single.doh(valid.get(), lookup, observeDns);
            refused("weather-bootstrap-used", [&] { single.doh(valid.get(), lookup, observeDns); });
        }
        root.verify();
        {
            const auto sealed = seal(root, controller, permit, grant, retained);
            const auto file = sealed.reader();
            lengths<weather_bootstrap::Packet, routed::ForecastFrame>(file, controller, permit);
            const auto receiver = [&] { return routed::Receiver(file, controller, permit, cancel.value, retained); };
            const auto bytes = weather_grant::encode(grant);
            auto mismatch = bytes;
            mismatch[0] ^= 1;
            const Pipe valid(bytes), invalid(mismatch), changing(bytes), cancelled(bytes);
            unsigned called = 0;
            samples = 0;
            const auto observe = [&](const auto& peer) {
                ++samples;
                check(peer.family == grant.peer.family && peer.address == grant.peer.address, "protocol-peer");
                return fresh;
            };
            const auto consume = [&](const auto& active) {
                ++called;
                active.requireLive();
                check(weather_grant::encode(active.admission()) == bytes, "protocol-grant");
                return std::string("ok");
            };
            wrongLengths(root, security, weather_bootstrap::Packet{}.size(), routed::ForecastFrame{}.size(),
                [&](HANDLE bad) { routed::Receiver(bad, controller, permit, cancel.value, retained)
                    .forecast(valid.get(), grant, observe, consume); });
            refused("weather-bootstrap-content", [&] {
                routed::Receiver(file, controller, permit, cancel.value, another).forecast(valid.get(), grant, observe, consume);
            });
            refused("weather-bootstrap-content", [&] {
                routed::Receiver(file, permit, controller, cancel.value, retained).forecast(valid.get(), grant, observe, consume);
            });
            check(!samples, "protocol-forecast-premature-observation");
            refused("weather-grant-pipe-packet", [&] { receiver().forecast(invalid.get(), grant, observe, consume); });
            unsigned reads = 0;
            refused("weather-bootstrap-route-changed", [&] {
                receiver().forecast(changing.get(), grant, [&](const auto&) { return ++reads == 1 ? fresh : different; }, consume);
            });
            check(!called && reads == 2, "protocol-blocked-before-use");
            auto single = receiver();
            check(single.forecast(valid.get(), grant, observe, consume) == "ok" && called == 1, "protocol-success");
            refused("weather-bootstrap-used", [&] { single.forecast(valid.get(), grant, observe, consume); });
            refused("weather-grant-pipe-cancelled", [&] {
                receiver().forecast(cancelled.get(), grant, observe, [&](const auto&) {
                    check(SetEvent(cancel.value) != FALSE, "protocol-cancel");
                    return std::string("discard");
                });
            });
        }
        root.verify();
    }

    static void missing(const AdminJournalRoot& root, HANDLE controller, HANDLE permit,
                        const weather_route::Lease& lease, const LaunchFilePin& image) {
        const RequestRoute retained{lease, fixtureInterface};
        const LimitedToken limited;
        for (const Phase phase : {Phase::doh, Phase::forecast}) {
            verifyDistributionObject(image);
            Child child(image, limited, Child::Environment::windowsDirectory);
            const Handle cancel(CreateEventW(nullptr, TRUE, FALSE, nullptr));
            if (!cancel.value) throw WinError("protocol-event");
            const auto until = GetTickCount64() + weather_endpoint::maxAdmissionMs;
            const auto issue = [&]() -> SealedWeatherBootstrap {
                if (phase == Phase::doh)
                    return seal(root, controller, permit, fixtureLookup(retained, until), retained, child.original());
                return seal(root, controller, permit, Admission{lease, forecastPeer, until}, retained, child.original());
            };
            const auto sealed = issue();
            child.deliverBootstrap(sealed.reader(), controller, permit, cancel.value);
            std::array<BYTE, 25> expected{static_cast<BYTE>(phase)};
            std::copy(lease.begin(), lease.end(), expected.begin() + 1);
            weather_bootstrap::detail::encodeNumber(expected, 17, until, 8);
            child.routeFixture(expected);
            child.resume();
            const auto receipt = child.finishWithReceipt(until);
            check(!child.grantWritten() && receipt == (phase == Phase::doh ? "missing-doh" : "missing-forecast"),
                  "protocol-missing-receipt");
            root.verify();
        }
    }

public:
    static void exercise(HANDLE controller, HANDLE permit, const RouteInterface& first, const RouteInterface& second,
                         const LaunchFilePin* image = nullptr) {
        weather_route::Lease lease{};
        check(BCryptGenRandom(nullptr, lease.data(), static_cast<ULONG>(lease.size()),
                              BCRYPT_USE_SYSTEM_PREFERRED_RNG) == 0, "protocol-id");
        std::string id;
        constexpr char hex[] = "0123456789abcdef";
        for (const auto b : lease) { id += hex[b >> 4]; id += hex[b & 15]; }
        const weather_wfp::admin_root::ProgramFilesChain chain;
        const auto directory = chain.path() + L"\\Tahtiapuri-Wfp-" + std::wstring(id.begin(), id.end());
        windows_runtime::LocalMemory descriptor;
        if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(L"O:BAD:P(A;;FA;;;BA)(A;;FA;;;SY)",
                SDDL_REVISION_1, &descriptor.value, nullptr)) throw WinError("protocol-root-security");
        weather_bootstrap::requireAdminFileSecurity(descriptor.value);
        SECURITY_ATTRIBUTES security{sizeof(security), descriptor.value, FALSE};
        if (!CreateDirectoryW(directory.c_str(), &security)) throw WinError("protocol-directory");
        std::exception_ptr failure;
        {
            const AdminJournalRoot root(id);
            try {
                if (image) missing(root, controller, permit, lease, *image);
                else run(root, controller, permit, RequestRoute{lease, first}, second, security);
            }
            catch (...) { failure = std::current_exception(); }
            root.verify();
            for (const auto leaf : {dns, fmi, L"length.bin"}) {
                if (!DeleteFileW((directory + L"\\" + leaf).c_str()) && GetLastError() != ERROR_FILE_NOT_FOUND)
                    throw WinError("protocol-file-cleanup");
            }
        }
        if (!RemoveDirectoryW(directory.c_str())) throw WinError("protocol-directory-cleanup");
        if (failure) std::rethrow_exception(failure);
    }
};

} // namespace weather_bootstrap_fixture

int wmain(int argc, wchar_t** argv) {
    using namespace weather_bootstrap_fixture;
    try {
        std::array<wchar_t, 64> user{};
        DWORD size = static_cast<DWORD>(user.size());
        check(GetUserNameW(user.data(), &size) && std::wstring_view(user.data()) == L"WDAGUtilityAccount", "protocol-guest");
        if (argc == 2 && std::wstring_view(argv[1]) == L"--wait") { Sleep(6000); return 0; }
        check(argc == 1, "protocol-arguments");
        if (inspectToken(GetCurrentProcess()).integrity == SECURITY_MANDATORY_MEDIUM_RID) {
            const auto result = offlineReader();
            check(std::fwrite(result.data(), 1, result.size(), stdout) == result.size(), "protocol-receipt");
            return 0;
        }
        weather_wfp::requireCurrentElevatedAdminToken();
        const auto count = routed_cases::check();
        std::array<wchar_t, MAX_PATH> path{};
        const DWORD length = GetModuleFileNameW(nullptr, path.data(), static_cast<DWORD>(path.size()));
        check(length && length < path.size(), "protocol-image");
        const LaunchFilePin image(path.data(), false, GENERIC_READ);
        verifyDistributionObject(image);
        // The controller cannot construct a route for either destination.
        // The worker cases below are separate synthetic inputs, not retries.
        for (const auto& peer : {weather_dns::doh::controlledPeer, forecastPeer})
            noRoute([&] { (void)weather_route::observeSelected(peer); });
        const Witness controller(path.data()), permit(path.data());
        std::exception_ptr failure;
        try {
            RouteMessages::exercise(controller.get(), permit.get(), {{1, 2}, 100, 4}, {{1, 2}, 100, 4});
            RouteMessages::exercise(controller.get(), permit.get(), {{3, 4}, 200, 8}, {{3, 4}, 200, 8});
            RouteMessages::exercise(controller.get(), permit.get(), fixtureInterface, fixtureInterface, &image);
        } catch (...) { failure = std::current_exception(); }
        controller.finish();
        permit.finish();
        if (failure) std::rethrow_exception(failure);
        std::printf("routed-offline-ok %u 2 2\n", count);
        return 0;
    } catch (const WinError& e) { std::printf("%s %lu\n", e.what(), e.code); }
      catch (const std::exception& e) { std::printf("%s\n", e.what()); }
    return 1;
}
