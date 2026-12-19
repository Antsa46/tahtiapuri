#pragma once
#include <array>
#include <charconv>
#include <cstddef>
#include <cstdint>
#include <string_view>

namespace weather_field::detail {

// One final line from desktop-launcher.cpp after all weather frames.
// The caller binds the original launcher, isolated-cpu request and Job,
// and independently checks pipe EOF, empty diagnostics and process exit.
// This record alone cannot distinguish isolated CPU from isolated CUDA.
class LauncherReceipt final {
    using View=std::string_view;
    static constexpr View digits="0123456789abcdef";

    static bool take(View& source,View literal) noexcept {
        if (source.substr(0,literal.size())!=literal) return false;
        source.remove_prefix(literal.size());
        return true;
    }
    static bool number(View& source,std::uint32_t& value) noexcept {
        if (source.empty() || source.front()<'0' || source.front()>'9') return false;
        const auto first=source.data();
        const auto parsed=std::from_chars(first,first+source.size(),value);
        if (parsed.ec!=std::errc{} || (source.front()=='0' && parsed.ptr!=first+1)) return false;
        source.remove_prefix(static_cast<std::size_t>(parsed.ptr-first));
        return true;
    }

    // Exact JSON.stringify order in launch-packaged-electron.mjs. Both
    // producers write LF directly to a pipe without CRT text translation.
    static bool owner(View hex) noexcept {
        std::array<char,320> decoded{};
        if (hex.empty() || hex.size()%2 || hex.size()>2*decoded.size()) return false;
        for (std::size_t i=0;i<hex.size();i+=2) {
            const auto high=digits.find(hex[i]),low=digits.find(hex[i+1]);
            if (high==View::npos || low==View::npos || high>=8) return false;
            decoded[i/2]=static_cast<char>(high*16+low);
        }
        View line(decoded.data(),hex.size()/2);
        std::uint32_t output{},errors{};
        return take(line,R"({"type":"packaged-electron-owner","protocol":1,"spawned":true,)"
                         R"("admitted":true,"ready":true,"disconnected":true,"stdoutEof":true,)"
                         R"("stderrEof":true,"stdoutBytes":)") &&
               number(line,output) && output<=65536 &&
               take(line,R"(,"stderrBytes":)") && number(line,errors) && errors<=65536 &&
               take(line,R"(,"exit":{"code":0,"signal":null},"close":{"code":0,"signal":null},)"
                         R"("forced":false,"stage":null})" "\n") && line.empty();
    }

public:
    static constexpr std::size_t maxBytes=1152;

    // The saved UI without MCP or retry has a tighter ceiling than the
    // multi-scenario launcher. The Job starts with Node, not the launcher.
    // A confirmed request also requires Electron and a rendered window.
    [[nodiscard]] static std::uint32_t totalProcesses(View stdoutWithLf,View approvedSha256) noexcept {
        return parse<false>(stdoutWithLf,approvedSha256);
    }
#ifdef TAHTIAPURI_OFFLINE_DIRECT_CANCEL
    // The pinned CPU-only pilot has a fixed Job limit. Its receipt has no
    // dynamic limit field. Never accept this layout in the saved-mode parser.
    [[nodiscard]] static std::uint32_t cancelledCpuByEof(View line,View digest) noexcept {
        return parse<true,true>(line,digest);
    }
#endif
#if (defined(TAHTIAPURI_OFFLINE_CANCEL_REPLY) && defined(TAHTIAPURI_OFFLINE_TERMINAL_REPLY)) || defined(TAHTIAPURI_ORIGIN_CONTROL)
    // An EOF before the coordinator commits must drain the original Job.
    // The corresponding confirmation or acknowledgement has been consumed.
    [[nodiscard]] static std::uint32_t cancelledByEof(View line,View digest) noexcept {
        return parse<true>(line,digest);
    }

    inline static constexpr const char* nativeStages[]{"desktop-browser-witness","desktop-browser-remains",
        "desktop-browser-absence","desktop-browser-enumerate","desktop-browser-identity",
        "desktop-browser-pin-timeout","desktop-browser-discard-timeout","desktop-browser-clean-limit",
        "desktop-browser-discard-dir","desktop-browser-discard-file","desktop-browser-discard-unknown",
        "desktop-browser-discard-readonly","desktop-browser-discard-pending","desktop-browser-discard-denied",
        "desktop-browser-cache-ace","desktop-package-principal","desktop-package-acl","desktop-package-ace",
        "launch-pin-final-name","launch-pin-links","launch-pin-identity","desktop-weather-receipt-lost",
        "desktop-weather-frame"};
    // Classification only, after strict rejection. Compare fixed ASCII
    // labels in place. Never decode a path or relay external bytes.
    static const char* cancellationFailure(View line) noexcept {
        constexpr auto other="launcher-cancel-native";
        constexpr View start=R"(,"nativeStageHex":")";
        if (line.size()>maxBytes) return other;
        const auto pos=line.find(start);
        if (pos==View::npos || pos!=line.rfind(start)) return other;
        line.remove_prefix(pos+start.size());
        const auto end=line.find('"');
        if (end==View::npos || !end || end%2 || end>80) return other;
        const auto hex=line.substr(0,end);
        line.remove_prefix(end);
        std::uint32_t code{};
        if (!take(line,R"(","nativeCode":)") || !number(line,code) || !take(line,R"(,"stdoutHex":")"))
            return other;
        const auto matches=[&](View label) {
            if (label.size()*2!=hex.size()) return false;
            for (std::size_t i=0;i<label.size();++i) {
                const auto ch=static_cast<unsigned char>(label[i]);
                if (hex[2*i]!=digits[ch>>4] || hex[2*i+1]!=digits[ch&15]) return false;
            }
            return true;
        };
        if (matches("desktop-browser-discard")) {
            if (code==145) return "browser-not-empty"; // ERROR_DIR_NOT_EMPTY
            if (code==5) return "browser-delete-denied";
            return "browser-delete";
        }
        if (matches("launch-pin-open")) {
            if (code==5) return "browser-open-denied";
            if (code==2) return "browser-open-absent";
            return "browser-open";
        }
        for (const char* stage:nativeStages)
            if (matches(stage)) return stage;
        return other;
    }
#endif
private:
    template<bool cancelled,bool fixedCpu=false>
    static std::uint32_t parse(View stdoutWithLf,View approvedSha256) noexcept {
        static_assert(!fixedCpu || cancelled);
        if (stdoutWithLf.empty() || stdoutWithLf.size()>maxBytes || approvedSha256.size()!=64 ||
                approvedSha256.find_first_not_of(digits)!=View::npos) return 0;
        auto line=stdoutWithLf;
        std::uint32_t total{},peak{};
        if (!take(line,R"({"type":"desktop-launcher-receipt","protocol":1,"complete":true,)") ||
                !take(line,cancelled ?
                       R"("normal":false,"failure":5,"creation":3,"nodeSignaled":true,"nodeExitCode":42,)" :
                       R"("normal":true,"failure":0,"creation":3,"nodeSignaled":true,"nodeExitCode":0,)") ||
                !take(line,R"("activeProcesses":0,"stdoutEof":true,"stderrEof":true,"ownerReaderStopped":true,)"
                       R"("writerStopped":true,"watchdogStopped":true,)") ||
                !take(line,cancelled ?
                       R"("terminationRequested":true,"terminationSucceeded":true,"totalProcesses":)" :
                       R"("terminationRequested":false,)"
                       R"("terminationSucceeded":false,"totalProcesses":)") ||
                !number(line,total) || total<3 || total>=16 ||
                !take(line,R"(,"peakCommitBytes":)") || !number(line,peak) ||
                !peak || peak>=1610612736u || // strictly below 3/4 of 2 GiB
                (!fixedCpu && !take(line,R"(,"jobCommitLimit":2147483648)")) ||
                !take(line,R"(,"imageLinks":1,"imageSha256":")") ||
                !take(line,approvedSha256) ||
                !take(line,R"(","nativeStageHex":"","nativeCode":0,"stdoutHex":")")) return 0;
        // A cancelled launcher must have empty stdout. Only a normal
        // completion consumes the embedded Electron owner receipt.
        if constexpr (!cancelled) {
            const auto end=line.find('"');
            if (end==View::npos || !owner(line.substr(0,end))) return 0;
            line.remove_prefix(end);
        }
        return line==R"(","stderrHex":""})" "\n" ? total : 0;
    }
};

} // namespace weather_field::detail
