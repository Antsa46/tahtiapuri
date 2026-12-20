#include "desktop-launcher-contract.h"
#include <functional>
#include <iostream>
#include <string>
#include <vector>
using namespace desktop_launcher;
namespace {
std::size_t total=0,failed=0;
void require(bool condition){if(!condition)throw std::runtime_error("contract expectation failed");}
template<class ActionFn> void test(const char* name,ActionFn action){
    ++total;try{action();}catch(const std::exception& error){++failed;std::cerr<<name<<": "<<error.what()<<std::endl;}
}
OwnerFrame frame(Command command,std::uint32_t sequence){
    OwnerFrame result={'T','D','L','O','W','N','1',0,0,0,0,0,0,0,0,0};
    for(unsigned i=0;i<4;++i)result[8+i]=static_cast<std::uint8_t>(sequence>>(8*i));
    result[12]=static_cast<std::uint8_t>(command);return result;
}
Contract running(){Contract state(0);require(state.markPrepared(1));require(state.consume(frame(Command::start,1),2)==Action::resume);return state;}
EndProof known(){EndProof result;result.creation=Creation::created;result.nodeSignaled=result.nodeExitKnown=result.jobKnown=true;
    result.stdoutEof=result.stderrEof=result.ownerReaderStopped=result.writerStopped=result.watchdogStopped=true;return result;}
template<class Fn> bool throws(Fn action){try{action();return false;}catch(const std::exception&){return true;}}
}
int main(){
    test("stop only retries opening recorded stage members within the original budget", [] {
        require(retryStageOpen("1:2","launch-pin-open",true,74,100));
        for (auto now : {75, 99, 100, 101}) require(!retryStageOpen("1:2","launch-pin-open",true,now,100));
        for (auto id : {"", "1:0", "1:2:3"}) require(!retryStageOpen(id,"launch-pin-open",true,0,100));
        require(!retryStageOpen("1:2","launch-pin-identity",true,0,100));
        require(!retryStageOpen("1:2","launch-pin-open",false,0,100));
    });
    test("a stage root and child directory may wait only under a recorded identity", [] {
        const std::vector<std::string> record = {"TAHTIAPURI_MODEL_STAGE_V1", "cuda",
            std::string(32,'a'), "1:10", "1:11", "1:12", "1:13"};
        require(stageRecord(record,1));
        for (auto index : {5,6}) {
            require(retryStageOpen(record.at(index),"launch-pin-open",true,25,100));
            require(!retryStageOpen(record.at(index),"launch-pin-open",true,75,100));
        }
    });
    test("stop witness requires every retained handle and original stop", [] {
        auto p = known();
        p.terminationRequested = p.terminationSucceeded = true;
        p.nodeExitCode = 42;
        const auto eligible = [](const EndProof& proof) {
            return witnessedStop(proof, Failure::ownerStop, WeatherPhase::idle, true, true, true);
        };
        require(eligible(p));
        for (auto bit : {&EndProof::terminationRequested, &EndProof::terminationSucceeded, &EndProof::nodeSignaled,
            &EndProof::nodeExitKnown, &EndProof::jobKnown, &EndProof::stdoutEof, &EndProof::stderrEof,
            &EndProof::ownerReaderStopped, &EndProof::writerStopped}) {
            auto bad = p; bad.*bit = false; require(!eligible(bad));
        }
        require(!witnessedStop(p, Failure::ownerEof, WeatherPhase::idle, true, true, true));
        require(!witnessedStop(p, Failure::ownerStop, WeatherPhase::confirmed, true, true, true));
        for (int i = 0; i < 7; ++i)
            require(!witnessedStop(p, Failure::ownerStop, WeatherPhase::idle, i & 1, i & 2, i & 4));
        auto bad = p; bad.nodeExitCode = 0; require(!eligible(bad));
        bad = p; bad.creation = Creation::unknown; require(!eligible(bad));
        bad = p; bad.activeProcesses = 1; require(!eligible(bad));
    });
    test("interruption leaves only a prefix, a first stop needs the entire tree", [] {
        for (unsigned mask = 0; mask < 256; ++mask) {
            std::vector<bool> present;
            for (unsigned i = 0; i < 8; ++i) present.push_back((mask & (1u << i)) != 0);
            require(remainingPrefix(present, false) == (mask == 255));
            require(remainingPrefix(present, true) == ((mask & (mask + 1)) == 0));
        }
    });
    test("stage identifiers cannot supply names, aliases or duplicates", [] {
        std::vector<std::string> valid{"TAHTIAPURI_MODEL_STAGE_V1", "cpu", std::string(32,'a'),
            "4294967295:18446744073709551615", "1:2", "1:3", "1:4"};
        require(stageRecord(valid, 1));
        valid[1] = "cuda"; require(stageRecord(valid, 1)); require(!stageRecord(valid, 2));
        for (auto bad : {"1:3", "", "1:0", "01:1", "1:00", "1:2:3", "-1:2", "1:../a",
                "4294967296:1", "0:18446744073709551616", "2:4\n"}) {
            valid.back() = bad; require(!stageRecord(valid, 1));
        }
        valid.back() = "1:4"; valid[2][4] = '/'; require(!stageRecord(valid, 1));
    });
    test("only the original cleanup order can resume", [] {
        require(recoveryOrder(false, true, true, false, true));
        require(recoveryOrder(true, true, true, false, true));
        require(recoveryOrder(true, false, true, false, true));
        require(recoveryOrder(true, false, false, false, true));
        require(recoveryOrder(true, false, false, true, true));
        require(recoveryOrder(true, false, false, true, false));
        require(!recoveryOrder(false, false, true, false, true));
        require(!recoveryOrder(false, true, false, false, true));
        require(!recoveryOrder(true, true, false, false, true));
        require(!recoveryOrder(true, false, false, false, false));
        require(!recoveryOrder(false, false, false, true, false));
    });
#if defined(TAHTIAPURI_DESKTOP_APP_CPU_PILOT)
    static_assert(Policy::lifetimeMs == 300000);
#elif defined(TAHTIAPURI_DESKTOP_APP_PILOT)
    static_assert(Policy::lifetimeMs == 90000);
#else
    static_assert(Policy::lifetimeMs == 30000);
#endif
    static_assert(Policy::activeProcesses == 16);
#if defined(TAHTIAPURI_DESKTOP_APP_SHARED_PILOT)
    static_assert(Policy::cumulativeProcesses == 40);
#elif defined(TAHTIAPURI_DESKTOP_APP_CPU_MCP)
    static_assert(Policy::cumulativeProcesses == 34);
#elif defined(TAHTIAPURI_DESKTOP_APP_MCP_PILOT)
    static_assert(Policy::cumulativeProcesses == 32);
#elif defined(TAHTIAPURI_DESKTOP_APP_CPU_RETRY)
    static_assert(Policy::cumulativeProcesses == 22);
#else
    static_assert(Policy::cumulativeProcesses == 16);
#endif
    static_assert(Policy::jobCommitBytes == 2ULL*1024*1024*1024);
    static_assert(Policy::ownerFrames == 64 && Policy::ownerLeaseMs == 10000);
    test("forecast V2 intent and delivery require complete frames in their own phases", [] {
        for (const auto line : {forecastIntentLine, forecastReceivedLine}) {
            const bool intent = line == forecastIntentLine;
            const auto phase = intent ? WeatherPhase::idle : WeatherPhase::waitingForResultAck;
            for (std::size_t n = 1; n < line.size(); ++n) {
                require(weatherFrame(line.substr(0,n),false,phase) == WeatherFrame::waiting);
                require(weatherFrame(line.substr(0,n),true,phase) == WeatherFrame::invalid);
            }
            require(weatherFrame(line,false,phase) == (intent ? WeatherFrame::forecastRequest : WeatherFrame::received));
            require(weatherFrame(std::string(line)+std::string(line),false,phase) == WeatherFrame::invalid);
            require(weatherFrame(line,false,WeatherPhase::confirmed) == WeatherFrame::invalid);
            require(weatherFrame(line,false,WeatherPhase::delivered) == WeatherFrame::invalid);
        }
        require(weatherFrame(forecastReceivedLine,false,WeatherPhase::idle) == WeatherFrame::invalid);
        require(weatherFrame(weatherConfirmationLine,false,WeatherPhase::waitingForResultAck) == WeatherFrame::invalid);
    });
    test("weather frames require the expected phase, complete bytes and an open session",[]{
        for (const auto phase : {WeatherPhase::idle, WeatherPhase::waitingForElectron}) {
            const std::string line(phase == WeatherPhase::idle ? weatherIntentLine : weatherConfirmationLine);
            for (std::size_t n = 1; n < line.size(); ++n) {
                require(weatherFrame(line.substr(0,n),false,phase) == WeatherFrame::waiting);
                require(weatherFrame(line.substr(0,n),true,phase) == WeatherFrame::invalid);
            }
            require(weatherFrame(line,false,phase) == (phase == WeatherPhase::idle ? WeatherFrame::request : WeatherFrame::confirmation));
            require(weatherFrame(line+"{",false,phase) == WeatherFrame::invalid);
            require(weatherFrame(line+line,false,phase) == WeatherFrame::invalid);
            require(weatherFrame(line,false,WeatherPhase::confirmed) == WeatherFrame::invalid);
            require(weatherFrame(line,false,WeatherPhase::waitingForEcho) == WeatherFrame::invalid);
        }
        require(weatherFrame(weatherConfirmationLine,false,WeatherPhase::idle) == WeatherFrame::invalid);
        require(weatherFrame(weatherIntentLine,false,WeatherPhase::waitingForElectron) == WeatherFrame::invalid);
        require(weatherFrame("{",false,WeatherPhase::confirmed) == WeatherFrame::terminal);
    });
    test("five-second heartbeats allow the full profiled lifetime without extending it",[]{
        auto state=running();
        std::uint32_t sequence=2;
        for(std::uint64_t time=5002;time<Policy::lifetimeMs;time+=5000)
            require(state.consume(frame(Command::heartbeat,sequence++),time)==Action::none);
        require(sequence<=Policy::ownerFrames);
        require(state.tick(Policy::lifetimeMs)==Action::terminate);
        require(state.failure()==Failure::deadline);
    });
    test("literal owner start frame",[]{const OwnerFrame value={'T','D','L','O','W','N','1',0,1,0,0,0,1,0,0,0};require(decodeOwner(value,1)==Command::start);});
    for(std::size_t index=0;index<8;++index)test("changed magic rejects",[index]{auto value=frame(Command::start,1);value[index]^=1;require(throws([&]{decodeOwner(value,1);}));});
    for(std::size_t index=13;index<16;++index)test("reserved owner byte rejects",[index]{auto value=frame(Command::start,1);value[index]=1;require(throws([&]{decodeOwner(value,1);}));});
    test("sequence zero rejects",[]{require(throws([]{decodeOwner(frame(Command::start,0),0);}));});
    test("sequence mismatch rejects",[]{require(throws([]{decodeOwner(frame(Command::start,2),1);}));});
    test("unknown command rejects",[]{auto value=frame(Command::start,1);value[12]=4;require(throws([&]{decodeOwner(value,1);}));});
    test("zero command rejects",[]{auto value=frame(Command::start,1);value[12]=0;require(throws([&]{decodeOwner(value,1);}));});
    test("start before prepared never resumes",[]{Contract state(0);require(state.consume(frame(Command::start,1),1)==Action::terminate);require(state.failure()==Failure::protocol);});
    test("heartbeat before start never resumes",[]{Contract state(0);require(state.markPrepared(1));require(state.consume(frame(Command::heartbeat,1),2)==Action::terminate);});
    test("one start resumes exactly once",[]{auto state=running();require(state.consume(frame(Command::start,2),3)==Action::terminate);require(!state.running());});
    test("replayed start cannot reopen",[]{auto state=running();require(state.consume(frame(Command::start,1),3)==Action::terminate);require(state.failure()==Failure::protocol);});
    test("repeated preparation poisons",[]{Contract state(0);require(state.markPrepared(1));require(!state.markPrepared(2));require(state.failure()==Failure::protocol);});
    test("heartbeat extends lease within original lifetime",[]{auto state=running();require(state.consume(frame(Command::heartbeat,2),9999)==Action::none);require(state.tick(15000)==Action::none);require(state.deadline()==Policy::lifetimeMs);});
    test("lease expiry at exact boundary stops",[]{auto state=running();require(state.tick(10002)==Action::terminate);require(state.failure()==Failure::ownerLease);});
    test("owner EOF before process start fails",[]{Contract state(0);require(state.ownerEof(1)==Action::terminate);require(state.failure()==Failure::ownerEof);require(!state.markPrepared(2));});
    test("owner EOF after start remains failed at a later known end",[]{auto state=running();state.ownerEof(3);auto decision=state.close(4,known());require(decision.complete&&!decision.normal&&decision.failure==Failure::ownerEof);});
    test("explicit owner stop remains failed at a later known end",[]{auto state=running();require(state.consume(frame(Command::stop,2),3)==Action::terminate);auto decision=state.close(4,known());require(decision.complete&&!decision.normal&&decision.failure==Failure::ownerStop);});
    test("native failure cannot become a later resumed start",[]{Contract state(0);state.fail(Failure::native);require(!state.markPrepared(1));require(state.consume(frame(Command::start,1),2)==Action::terminate);require(state.failure()==Failure::native);});
    test("late preparation never renews the opening clock",[]{Contract state(0);require(!state.markPrepared(Policy::lifetimeMs));require(state.failure()==Failure::deadline);require(state.deadline()==Policy::lifetimeMs);});
    test("heartbeats cannot renew whole deadline",[]{auto state=running();require(state.consume(frame(Command::heartbeat,2),9999)==Action::none);require(state.consume(frame(Command::heartbeat,3),19998)==Action::none);require(state.consume(frame(Command::heartbeat,4),29997)==Action::none);require(state.tick(Policy::lifetimeMs)==Action::terminate);require(state.failure()==Failure::deadline);});
    test("clock regression fails closed",[]{auto state=running();require(state.tick(1)==Action::terminate);require(state.failure()==Failure::clock);});
    test("deadline addition saturates",[]{const auto maximum=std::numeric_limits<std::uint64_t>::max();Contract state(maximum-5);require(state.deadline()==maximum);require(state.tick(maximum)==Action::terminate);require(state.failure()==Failure::deadline);});
    test("owner frame count is bounded",[]{auto state=running();for(std::uint32_t seq=2;seq<=64;++seq)require(state.consume(frame(Command::heartbeat,seq),seq+2)==Action::none);require(state.consume(frame(Command::heartbeat,65),68)==Action::terminate);require(state.failure()==Failure::protocol);});
    test("all known natural zero facts can finish",[]{auto state=running();const auto decision=state.close(3,known());require(decision.complete&&decision.normal&&decision.failure==Failure::none);});
    test("nonzero Node exit is known but failed",[]{auto state=running();auto proof=known();proof.nodeExitCode=7;auto decision=state.close(3,proof);require(decision.complete&&!decision.normal&&decision.failure==Failure::nodeExit);});
    test("exit code259 is not inferred still-running after actual signal",[]{auto state=running();auto proof=known();proof.nodeExitCode=259;auto decision=state.close(3,proof);require(decision.complete&&!decision.normal&&decision.failure==Failure::nodeExit);});
    test("forced clean tree is never natural success",[]{auto state=running();auto proof=known();proof.terminationRequested=proof.terminationSucceeded=true;auto decision=state.close(3,proof);require(decision.complete&&!decision.normal&&decision.failure==Failure::forced);});
    test("failed termination request cannot upgrade a subsequently empty tree",[]{auto state=running();auto proof=known();proof.terminationRequested=true;proof.terminationSucceeded=false;auto decision=state.close(3,proof);require(decision.complete&&!decision.normal&&decision.failure==Failure::forced);});
    test("termination success without request is inconsistent",[]{auto state=running();auto proof=known();proof.terminationSucceeded=true;auto decision=state.close(3,proof);require(decision.complete&&!decision.normal&&decision.failure==Failure::protocol);});
    const std::vector<bool EndProof::*> required={&EndProof::nodeSignaled,&EndProof::nodeExitKnown,&EndProof::jobKnown,
        &EndProof::stdoutEof,&EndProof::stderrEof,&EndProof::ownerReaderStopped,&EndProof::writerStopped,&EndProof::watchdogStopped};
    for(auto member:required)test("one missing original completion cannot finish",[member]{auto state=running();auto proof=known();proof.*member=false;auto decision=state.close(3,proof);require(!decision.complete&&!decision.normal);});
    test("nonempty job cannot finish",[]{auto state=running();auto proof=known();proof.activeProcesses=1;auto decision=state.close(3,proof);require(!decision.complete&&!decision.normal);});
    test("partial proof can later finish only within original budget",[]{auto state=running();auto proof=known();proof.stderrEof=false;require(!state.close(3,proof).complete);proof.stderrEof=true;require(state.close(4,proof).normal);});
    test("late full end retains original timeout failure",[]{auto state=running();auto proof=known();proof.stderrEof=false;state.close(3,proof);state.consume(frame(Command::heartbeat,2),9999);state.consume(frame(Command::heartbeat,3),19998);state.consume(frame(Command::heartbeat,4),29997);auto decision=state.close(Policy::lifetimeMs,known());require(decision.complete&&!decision.normal&&decision.failure==Failure::deadline);});
    test("known no-start end is failed not success",[]{Contract state(0);auto decision=state.close(1,known());require(decision.complete&&!decision.normal&&decision.failure==Failure::protocol);});
    test("finished state accepts no later owner input",[]{auto state=running();require(state.close(3,known()).normal);require(throws([&]{state.consume(frame(Command::heartbeat,2),4);}));});
    test("finished state accepts no later EOF producer",[]{auto state=running();require(state.close(3,known()).normal);require(throws([&]{state.ownerEof(4);}));});
    test("final result cannot be published twice",[]{auto state=running();require(state.close(3,known()).normal);require(throws([&]{state.close(4,known());}));});
    test("finished contract accepts no later watchdog transition",[]{auto state=running();require(state.close(3,known()).normal);require(throws([&]{state.tick(4);}));});
    test("finished contract accepts no new preparation",[]{auto state=running();require(state.close(3,known()).normal);require(throws([&]{state.markPrepared(4);}));});
    test("finished contract accepts no new failure producer",[]{auto state=running();require(state.close(3,known()).normal);require(throws([&]{state.fail(Failure::native);}));});
    test("known no-attempt failure is not a fabricated signaled Node",[]{Contract state(0);auto proof=known();proof.creation=Creation::notAttempted;proof.nodeSignaled=proof.nodeExitKnown=false;auto decision=state.close(1,proof);require(decision.complete&&!decision.normal&&decision.failure==Failure::native);});
    test("documented CreateProcess failure permits a known absent Node",[]{Contract state(0);auto proof=known();proof.creation=Creation::failed;proof.nodeSignaled=proof.nodeExitKnown=false;auto decision=state.close(1,proof);require(decision.complete&&!decision.normal&&decision.failure==Failure::native);});
    test("unknown creation does not become a known end even with a claimed signal",[]{auto state=running();auto proof=known();proof.creation=Creation::unknown;auto decision=state.close(3,proof);require(!decision.complete&&!decision.normal);});
    test("an absent Node cannot borrow a signaled-handle proof",[]{Contract state(0);auto proof=known();proof.creation=Creation::notAttempted;auto decision=state.close(1,proof);require(!decision.complete&&!decision.normal&&decision.failure==Failure::protocol);});
    for(auto creation:{Creation::notAttempted,Creation::failed}){
        test("prepared Node cannot become absent",[creation]{Contract state(0);require(state.markPrepared(1));auto proof=known();proof.creation=creation;proof.nodeSignaled=proof.nodeExitKnown=false;auto decision=state.close(2,proof);require(!decision.complete&&!decision.normal&&decision.failure==Failure::protocol);});
        test("started Node cannot become absent",[creation]{auto state=running();auto proof=known();proof.creation=creation;proof.nodeSignaled=proof.nodeExitKnown=false;auto decision=state.close(3,proof);require(!decision.complete&&!decision.normal&&decision.failure==Failure::protocol);});
    }
    test("unresolved creation can become documented failure before preparation",[]{Contract state(0);auto proof=known();proof.creation=Creation::unknown;proof.nodeSignaled=proof.nodeExitKnown=false;require(!state.close(1,proof).complete);proof.creation=Creation::failed;auto decision=state.close(2,proof);require(decision.complete&&!decision.normal&&decision.failure==Failure::native);});
    std::cout<<R"({"cases":)"<<total<<R"(,"failed":)"<<failed<<'}'<<std::endl;
    return failed?1:0;
}
