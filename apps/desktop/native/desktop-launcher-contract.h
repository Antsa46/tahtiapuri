#pragma once
#include <array>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

namespace desktop_launcher {
#if defined(TAHTIAPURI_DESKTOP_APP_MCP_PILOT) && (!defined(TAHTIAPURI_DESKTOP_APP_PILOT) || defined(TAHTIAPURI_DESKTOP_APP_CPU_PILOT))
#error The MCP pilot is a separate application build.
#endif
// The initial IPC-only package policy. A later application/model package needs
// its own reviewed build, not an argv-selectable or silently raised limit.
#if defined(TAHTIAPURI_DESKTOP_APP_CPU_RETRY) && (!defined(TAHTIAPURI_DESKTOP_APP_CPU_PILOT) || !defined(TAHTIAPURI_DESKTOP_APP_PILOT))
#error The two-request case requires a fixed CPU application pilot.
#endif
#if defined(TAHTIAPURI_DESKTOP_APP_CPU_MCP) && (!defined(TAHTIAPURI_DESKTOP_APP_CPU_PILOT) \
    || !defined(TAHTIAPURI_DESKTOP_APP_PILOT) || defined(TAHTIAPURI_DESKTOP_APP_CPU_RETRY))
#error The shared CPU/MCP case requires its own CPU application pilot.
#endif
#if defined(TAHTIAPURI_DESKTOP_APP_SHARED_PILOT) && (!defined(TAHTIAPURI_DESKTOP_SAVED_EXECUTION) || !defined(TAHTIAPURI_DESKTOP_APP_CPU_PILOT) || !defined(TAHTIAPURI_DESKTOP_APP_PILOT))
#error The shared desktop pilot requires the saved application and local model.
#endif
struct Policy {
    static constexpr std::uint32_t activeProcesses=16;
#if defined(TAHTIAPURI_DESKTOP_APP_SHARED_PILOT)
    // The CPU/MCP pilot stops at 34. A second decode adds one preparer,
    // broker and worker, with at most one Windows console host each.
    static constexpr std::uint32_t cumulativeProcesses=40;
#elif defined(TAHTIAPURI_DESKTOP_APP_CPU_MCP)
    // An offline weather child and one console host fit beyond the earlier
    // total of 31. The fixed pilot stops upon reaching 34.
    static constexpr std::uint32_t cumulativeProcesses=34;
#elif defined(TAHTIAPURI_DESKTOP_APP_MCP_PILOT)
    // The fixed MCP lifecycle launches short-lived preparation and release
    // helpers in addition to the app tree. Windows still caps active children.
    static constexpr std::uint32_t cumulativeProcesses=32;
#elif defined(TAHTIAPURI_DESKTOP_APP_CPU_RETRY)
    // 15 processes for one decode, then one preparer, broker and worker.
    // Reserve at most one Windows console host for each of those three.
    static constexpr std::uint32_t cumulativeProcesses=22;
#else
    static constexpr std::uint32_t cumulativeProcesses=16;
#endif
    static constexpr std::uint64_t jobCommitBytes=2ULL*1024*1024*1024;
#ifdef TAHTIAPURI_DESKTOP_ORDINARY_CPU
    // Covers the 2.33 GiB weights, SDK context and Electron on the 4B CPU pilot.
    static constexpr std::uint64_t ordinarySdkCommitBytes=6ULL*1024*1024*1024;
#endif
    static constexpr std::uint64_t ownerLeaseMs=10000;
    static constexpr std::uint32_t ownerFrames=64;
#ifdef TAHTIAPURI_DESKTOP_APP_PILOT
    // The fixed CPU test entry includes one owned inference and shutdown.
    // The ordinary offline boot remains under its original bound.
#ifdef TAHTIAPURI_DESKTOP_APP_CPU_PILOT
    static constexpr std::uint64_t lifetimeMs=300000;
#else
    static constexpr std::uint64_t lifetimeMs=90000;
#endif
    static constexpr std::uint64_t packageBytes=640ULL * 1024 * 1024;
#else
    static constexpr std::uint64_t lifetimeMs=30000;
    static constexpr std::uint64_t packageBytes=512ULL * 1024 * 1024;
#endif
};
// The Node child writes this optional record before its terminal JSON.
inline constexpr std::string_view weatherIntentLine = "weather-request-v1\n";
inline constexpr std::string_view weatherConfirmationLine = "weather-confirmed-v1\n";
inline constexpr std::string_view forecastIntentLine = "weather-request-v2\n";
inline constexpr std::string_view forecastReceivedLine = "weather-received-v2\n";
enum class WeatherPhase { idle, waitingForEcho, waitingForElectron, confirmed, waitingForResultAck, delivered };
enum class WeatherFrame { waiting, terminal, request, forecastRequest, confirmation, received, invalid };
constexpr WeatherFrame weatherFrame(std::string_view bytes, bool eof, WeatherPhase phase) {
    if (bytes.empty()) return WeatherFrame::waiting;
    if (bytes.front() == '{') return WeatherFrame::terminal;
    const auto match = [&](std::string_view expected, WeatherFrame full) {
        if (bytes == expected) return full;
        return !eof && bytes.size() < expected.size() && expected.substr(0, bytes.size()) == bytes
            ? WeatherFrame::waiting : WeatherFrame::invalid;
    };
    if (phase == WeatherPhase::idle) {
        const auto legacy = match(weatherIntentLine, WeatherFrame::request);
        return legacy == WeatherFrame::invalid ? match(forecastIntentLine, WeatherFrame::forecastRequest) : legacy;
    }
    if (phase == WeatherPhase::waitingForElectron) return match(weatherConfirmationLine, WeatherFrame::confirmation);
    if (phase == WeatherPhase::waitingForResultAck) return match(forecastReceivedLine, WeatherFrame::received);
    return WeatherFrame::invalid;
}

enum class Command:std::uint8_t { start=1, heartbeat=2, stop=3 };
enum class Action { none, resume, terminate };
enum class Failure { none, protocol, clock, deadline, ownerLease, ownerEof, ownerStop, native, forced, nodeExit };
using OwnerFrame=std::array<std::uint8_t,16>;
constexpr std::array<std::uint8_t,8> ownerMagic={'T','D','L','O','W','N','1',0};
inline std::uint64_t cappedAdd(std::uint64_t a,std::uint64_t b) {
    const auto maximum=std::numeric_limits<std::uint64_t>::max();
    return a>maximum-b?maximum:a+b;
}
inline Command decodeOwner(const OwnerFrame& frame,std::uint32_t sequence) {
    for(std::size_t i=0;i<ownerMagic.size();++i)if(frame[i]!=ownerMagic[i])throw std::invalid_argument("desktop owner magic");
    std::uint32_t actual=0;for(unsigned i=0;i<4;++i)actual|=std::uint32_t(frame[8+i])<<(8*i);
    if(!sequence||actual!=sequence||frame[13]||frame[14]||frame[15]
        ||frame[12]<1||frame[12]>3)throw std::invalid_argument("desktop owner frame");
    return static_cast<Command>(frame[12]);
}
enum class Creation { unknown, notAttempted, failed, created };
struct EndProof {
    Creation creation=Creation::unknown;
    bool nodeSignaled=false,nodeExitKnown=false,jobKnown=false,stdoutEof=false,stderrEof=false;
    bool ownerReaderStopped=false,writerStopped=false,watchdogStopped=false,terminationRequested=false,terminationSucceeded=false;
    std::uint32_t nodeExitCode=0,activeProcesses=0;
};
struct Decision { bool complete=false,normal=false;Failure failure=Failure::none; };
// A Stop is terminal even if cleanup later succeeds. Only the original
// launcher can attest to the anonymous Job. Owner EOF has its own path.
inline bool witnessedStop(const EndProof& p, Failure failure, WeatherPhase weather,
        bool resumed, bool isolated, bool consistent) {
    return failure == Failure::ownerStop && weather == WeatherPhase::idle && resumed && isolated && consistent
        && p.creation == Creation::created && p.terminationRequested && p.terminationSucceeded
        && p.nodeSignaled && p.nodeExitKnown && p.nodeExitCode == 42 && p.jobKnown && !p.activeProcesses
        && p.stdoutEof && p.stderrEof && p.ownerReaderStopped && p.writerStopped;
}

// The approved removal order can only leave a prefix. A hole or an extra
// entry means that the observed tree is not an interrupted removal.
inline bool remainingPrefix(const std::vector<bool>& members, bool retry) {
    bool missing = false;
    for (bool present : members) {
        if (present && missing) return false;
        if (!present) missing = true;
    }
    return !missing || retry;
}

// Each irreversible step must leave a state explained by this exact order.
// Check it before restoring even the backend's own resources.
inline bool recoveryOrder(bool cleanBackend, bool profile, bool fullTree, bool emptyTree, bool ticket) {
    if (!ticket) return cleanBackend && !profile && emptyTree && !fullTree;
    if (fullTree && emptyTree) return false;
    if (profile) return fullTree;
    return cleanBackend;
}

// Main records file identities, never a path for the launcher to follow.
inline bool fileIdentity(std::string_view text) {
    const auto separator = text.find(':');
    const auto decimal = [](std::string_view part, std::string_view maximum) {
        return !part.empty() && (part.size() == 1 || part.front() != '0') &&
            (part.size() < maximum.size() || (part.size() == maximum.size() && part <= maximum)) &&
            part.find_first_not_of("0123456789") == part.npos;
    };
    return separator != text.npos && decimal(text.substr(0, separator), "4294967295") &&
        text.substr(separator + 1) != "0" && decimal(text.substr(separator + 1), "18446744073709551615");
}

// The stage layout includes directories as well as files. Only a member
// with a recorded identity is eligible, within the same recovery budget.
inline constexpr std::uint32_t stageOpenWaitMs = 25;
inline bool retryStageOpen(std::string_view id, std::string_view stage,
        bool sharingViolation, std::uint64_t now, std::uint64_t deadline) {
    return fileIdentity(id) && stage == "launch-pin-open" && sharingViolation &&
        now < deadline && deadline - now > stageOpenWaitMs;
}

inline bool stageRecord(const std::vector<std::string>& fields, std::size_t members) {
    if (fields.size() != 6 + members || fields[0] != "TAHTIAPURI_MODEL_STAGE_V1" ||
        (fields[1] != "cpu" && fields[1] != "cuda") || fields[2].size() != 32 ||
        fields[2].find_first_not_of("0123456789abcdef") != std::string::npos) return false;
    for (std::size_t i = 3; i < fields.size(); ++i) {
        if (!fileIdentity(fields[i])) return false;
        for (std::size_t j = 3; j < i; ++j) if (fields[i] == fields[j]) return false;
    }
    return true;
}
/** No OS calls or child authority. Native code supplies facts from its retained
 * CreateProcess/Job/IO handles, never a worker's claimed completion message.
 * Transitions are serialized by the native owner; this is not a thread-safe
 * replacement for its independent watchdog or bounded IO queues. */
class Contract {
    const std::uint64_t end;
    std::uint64_t lastTime,lease=0;
    std::uint32_t sequence=1,frames=0;
    bool prepared=false,started=false,finished=false;
    Failure first=Failure::none;
    void time(std::uint64_t now) {
        if(now<lastTime)fail(Failure::clock);
        else lastTime=now;
        if(now>=end)fail(Failure::deadline);
        if(started&&now>=lease&&now-lease>=Policy::ownerLeaseMs)fail(Failure::ownerLease);
    }
public:
    explicit Contract(std::uint64_t now):end(cappedAdd(now,Policy::lifetimeMs)),lastTime(now){}
    std::uint64_t deadline() const{return end;}
    Failure failure() const{return first;}
    bool running() const{return started&&!finished&&first==Failure::none;}
    void fail(Failure reason){
        if(finished)throw std::logic_error("desktop contract already finalized");
        if(first==Failure::none&&reason!=Failure::none)first=reason;
    }
    bool markPrepared(std::uint64_t now) {
        if(finished)throw std::logic_error("desktop contract already finalized");
        time(now);
        if(prepared||started){fail(Failure::protocol);return false;}
        if(first!=Failure::none)return false;
        prepared=true;return true;
    }
    Action consume(const OwnerFrame& frame,std::uint64_t now) {
        if(finished)throw std::logic_error("desktop owner producer already closed");
        time(now);if(first!=Failure::none)return Action::terminate;
        Command command;
        try{if(frames>=Policy::ownerFrames)throw std::invalid_argument("desktop owner cap");command=decodeOwner(frame,sequence);}
        catch(...){fail(Failure::protocol);return Action::terminate;}
        ++frames;++sequence;
        if(command==Command::stop){fail(Failure::ownerStop);return Action::terminate;}
        if(command==Command::start){if(!prepared||started){fail(Failure::protocol);return Action::terminate;}
            started=true;lease=now;return Action::resume;}
        if(!started){fail(Failure::protocol);return Action::terminate;}
        lease=now;return Action::none;
    }
    Action ownerEof(std::uint64_t now) {
        if(finished)throw std::logic_error("desktop owner producer already closed");
        time(now);fail(Failure::ownerEof);return Action::terminate;
    }
    Action tick(std::uint64_t now) {
        if(finished)throw std::logic_error("desktop contract already finalized");
        time(now);return first==Failure::none?Action::none:Action::terminate;
    }
    Decision close(std::uint64_t now,const EndProof& proof) {
        if(finished)throw std::logic_error("desktop result already finalized");
        time(now);
        if(proof.terminationSucceeded&&!proof.terminationRequested)fail(Failure::protocol);
        if(proof.terminationRequested)fail(Failure::forced);
        const bool absent=proof.creation==Creation::notAttempted||proof.creation==Creation::failed;
        const bool absentAllowed=absent&&!prepared&&!started&&!proof.nodeSignaled&&!proof.nodeExitKnown;
        if(absent){
            fail(absentAllowed?Failure::native:Failure::protocol);
        }
        if(proof.creation==Creation::created&&proof.nodeExitKnown&&proof.nodeSignaled&&proof.nodeExitCode!=0)
            fail(Failure::nodeExit);
        const bool nodeKnown=(proof.creation==Creation::created&&proof.nodeSignaled&&proof.nodeExitKnown)
            ||absentAllowed;
        const bool known=nodeKnown&&proof.jobKnown&&proof.activeProcesses==0
            &&proof.stdoutEof&&proof.stderrEof&&proof.ownerReaderStopped&&proof.writerStopped&&proof.watchdogStopped;
        if(!known)return {false,false,first};
        if(!prepared||!started)fail(Failure::protocol);
        finished=true;
        return {true,first==Failure::none,first};
    }
};
} // namespace desktop_launcher
