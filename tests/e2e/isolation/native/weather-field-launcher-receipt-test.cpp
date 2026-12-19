// Expose both receipt parsers in this unit test. No worker or launch mode runs here.
#define TAHTIAPURI_OFFLINE_DIRECT_CANCEL
#define TAHTIAPURI_ORIGIN_CONTROL
#include "weather-field-launcher-receipt.h"
#include <cstdlib>
#include <initializer_list>
#include <string>

namespace {
using weather_field::detail::LauncherReceipt;
using std::string;
constexpr char pin[]="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

void check(bool accepted) {
    if (!accepted) std::abort();
}

string hex(const string& bytes) {
    constexpr char digits[]="0123456789abcdef";
    string out;
    for (const unsigned char byte:bytes) {
        out+=digits[byte>>4];
        out+=digits[byte&15];
    }
    return out;
}

string terminal(const string& output="2",const string& errors="0") {
    return "{\"type\":\"packaged-electron-owner\",\"protocol\":1,\"spawned\":true,\"admitted\":true,"
           "\"ready\":true,\"disconnected\":true,\"stdoutEof\":true,\"stderrEof\":true,\"stdoutBytes\":"+
           output+",\"stderrBytes\":"+errors+",\"exit\":{\"code\":0,\"signal\":null},"
           "\"close\":{\"code\":0,\"signal\":null},\"forced\":false,\"stage\":null}\n";
}

string receipt(const string& body,const string& total="10",const string& peak="134217728") {
    return "{\"type\":\"desktop-launcher-receipt\",\"protocol\":1,\"complete\":true,\"normal\":true,"
           "\"failure\":0,\"creation\":3,\"nodeSignaled\":true,\"nodeExitCode\":0,\"activeProcesses\":0,"
           "\"stdoutEof\":true,\"stderrEof\":true,\"ownerReaderStopped\":true,\"writerStopped\":true,"
           "\"watchdogStopped\":true,\"terminationRequested\":false,\"terminationSucceeded\":false,"
           "\"totalProcesses\":"+total+",\"peakCommitBytes\":"+peak+",\"jobCommitLimit\":2147483648,"
           "\"imageLinks\":1,\"imageSha256\":\""+pin+"\",\"nativeStageHex\":\"\",\"nativeCode\":0,"
           "\"stdoutHex\":\""+body+"\",\"stderrHex\":\"\"}\n";
}

string change(string text,const string& old,const string& replacement) {
    const auto at=text.find(old);
    check(at!=string::npos);
    text.replace(at,old.size(),replacement);
    return text;
}

void reject(const string& wire) {
    check(LauncherReceipt::totalProcesses(wire,pin)==0);
}

void cpuInterruption() {
    auto line=change(receipt(""),R"("normal":true,"failure":0)",R"("normal":false,"failure":5)");
    line=change(line,R"("nodeExitCode":0)",R"("nodeExitCode":42)");
    line=change(line,R"("terminationRequested":false,"terminationSucceeded":false)",
                     R"("terminationRequested":true,"terminationSucceeded":true)");
    const auto fixed=change(line,R"("jobCommitLimit":2147483648,)","");
    check(LauncherReceipt::cancelledByEof(line,pin)==10);
    reject(line);
    for (const auto& bad : {fixed,receipt(hex(terminal())),line+line,line+" ",
            change(line,pin,string(64,'a')),change(line,"failure\":5","failure\":0"),
            change(line,"activeProcesses\":0","activeProcesses\":1"),
            change(line,"2147483648","2147483647"),
            change(line,"stdoutHex\":\"","stdoutHex\":\""+hex(terminal())),
            change(line,"stderrHex\":\"","stderrHex\":\"00"),
            change(line,"imageLinks\":1","imageLinks\":2")})
        check(LauncherReceipt::cancelledByEof(bad,pin)==0);
    check(LauncherReceipt::cancelledCpuByEof(fixed,pin)==10);
    reject(fixed);
    for (const auto& bad : {line,receipt(hex(terminal())),fixed+fixed,fixed+" ",
            change(fixed,pin,string(64,'a')),change(fixed,"failure\":5","failure\":0"),
            change(fixed,"activeProcesses\":0","activeProcesses\":1"),
            change(fixed,"terminationSucceeded\":true","terminationSucceeded\":false"),
            change(fixed,"nodeExitCode\":42","nodeExitCode\":0"),
            change(fixed,"stdoutHex\":\"","stdoutHex\":\"00"),
            change(fixed,"stderrEof\":true","stderrEof\":false"),
            change(fixed,"imageLinks\":1","imageLinks\":2")})
        check(LauncherReceipt::cancelledCpuByEof(bad,pin)==0);
}

void lengthsAndPins() {
    const string inner=terminal();
    const auto body=hex(inner);
    const auto wire=receipt(body);
    check(LauncherReceipt::totalProcesses(wire,pin)==10);
    check(LauncherReceipt::totalProcesses(receipt(hex(terminal("0","0")),"3","1"),pin)==3);
    const auto largest=receipt(hex(terminal("65536","65536")),"15","1610612735");
    check(largest.size()<=LauncherReceipt::maxBytes && LauncherReceipt::totalProcesses(largest,pin)==15);
    for (const auto* total:{"","0","1","2","16","40","03","-1","+3"," 5","3e0","3.0","4294967299"})
        reject(receipt(body,total));
    for (const auto* peak:{"0","-1","01","1610612736","2147483648","4294967297"})
        reject(receipt(body,"10",peak));
    for (const auto* count:{"","-0","00","1.0","65537","4294967296"}) {
        reject(receipt(hex(terminal(count,"0"))));
        reject(receipt(hex(terminal("0",count))));
    }
    check(LauncherReceipt::totalProcesses(wire,string(64,'a'))==0);
    for (const auto& invalid:{string(),string(63,'a'),string(65,'b'),string(64,'A'),
                              string(64,'g'),string(64,'\0')}) {
        check(LauncherReceipt::totalProcesses(change(wire,pin,invalid),invalid)==0);
    }
    for (std::size_t n=0;n<wire.size();++n) reject(wire.substr(0,n));
    for (std::size_t n=0;n<inner.size();++n) reject(receipt(hex(inner.substr(0,n))));
    reject(string(LauncherReceipt::maxBytes+1,'x'));
    reject(receipt(""));
    reject(receipt(body+"0"));
    reject(receipt(change(body,"7b","7B")));
    reject(receipt(change(body,"7b","7g")));
    reject(receipt(change(body,"7b","fb")));
    reject(receipt(hex(inner+inner)));
    reject(receipt(hex(inner+'\0')));
    reject(receipt(hex(change(inner,"\n","\r\n"))));
    reject(change(wire,"\n","\r\n"));
    reject(" "+wire);
    reject(wire+'\0');
    reject(wire+wire);
    reject(wire+"\n");
}

void fields() {
    const auto inner=terminal();
    const auto wire=receipt(hex(inner));
    // A changed key, duplicate, reordered field, extra byte or changed
    // fixed value must fail even with otherwise valid JSON.
    for (const auto* key:{"complete","normal","nodeSignaled","stdoutEof","stderrEof",
                          "ownerReaderStopped","writerStopped","watchdogStopped"}) {
        const auto token=string("\"")+key+"\":true";
        reject(change(wire,token,string("\"")+key+"\":false"));
    }
    for (const auto* key:{"terminationRequested","terminationSucceeded"}) {
        const auto token=string("\"")+key+"\":false";
        reject(change(wire,token,string("\"")+key+"\":true"));
    }
    for (const auto* key:{"failure","nodeExitCode","activeProcesses","nativeCode"}) {
        const auto token=string("\"")+key+"\":0";
        reject(change(wire,token,string("\"")+key+"\":1"));
    }
    reject(change(wire,"\"protocol\":1","\"protocol\":1,\"protocol\":1"));
    reject(change(wire,"\"creation\":3","\"creation\":2"));
    reject(change(wire,"\"imageLinks\":1","\"imageLinks\":2"));
    reject(change(wire,"\"nativeStageHex\":\"\"","\"nativeStageHex\":\"01\""));
    reject(change(wire,"\"stderrHex\":\"\"","\"stderrHex\":\"0a\""));
    reject(change(wire,"2147483648","6442450944"));
    reject(change(wire,"\"jobCommitLimit\":2147483648,",""));
    reject(change(wire,"\"complete\":true,\"normal\":true","\"normal\":true,\"complete\":true"));
    for (const auto* key:{"spawned","admitted","ready","disconnected","stdoutEof","stderrEof"}) {
        const auto token=string("\"")+key+"\":true";
        reject(receipt(hex(change(inner,token,string("\"")+key+"\":false"))));
    }
    reject(receipt(hex(change(inner,"\"forced\":false","\"forced\":true"))));
    reject(receipt(hex(change(inner,"\"stage\":null","\"stage\":\"supervisor-stop\""))));
    reject(receipt(hex(change(inner,"\"exit\":{\"code\":0","\"exit\":{\"code\":1"))));
    reject(receipt(hex(change(inner,"\"close\":{\"code\":0","\"close\":{\"code\":1"))));
    reject(receipt(hex(change(inner,"\"signal\":null","\"signal\":\"TERM\""))));
    reject(receipt(hex(change(inner,"\"ready\":true","\"ready\":true,\"ready\":true"))));
    reject(receipt(hex(change(inner,"\"protocol\":1","\"protocol\":2"))));
}
} // namespace

int main() {
    cpuInterruption();
    lengthsAndPins();
    fields();
}
