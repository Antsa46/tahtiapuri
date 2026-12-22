// Portable disconnected protocol tests. No Windows file, token, process or network.
#include "weather-field-approval-build.h"
#include <array>
#include <iostream>
#include <type_traits>

namespace {
using namespace weather_field::approval;
using std::string;
const Grant grant{"123456789abc4def8123456789abcdef",string(48,'1')};
const Binding pins{"23456789abcd4efa9123456789abcdef",string(48,'2'),string(48,'3'),string(32,'4'),
                   string(64,'5'),string(64,'6'),string(64,'7'),string(64,'8'),string(64,'9'),
                   string(64,'a'),string(64,'b')};
const auto ready=expected(grant,pins);
enum class Fault { none,read,append,shortWrite,flush,readback };
struct Disk {
    string bytes=ready,id=grant.receiptIdentity;
    bool present=true,locked=false,durable=false;
    Fault fault=Fault::none;
    unsigned reads=0,writes=0,releases=0;
};
struct Exclusive {
    Disk& disk;
    Exclusive(Disk& d,const Grant& g):disk(d) {
        if (!d.present || d.locked || d.id!=g.receiptIdentity) throw std::runtime_error("open");
        d.locked=true;
    }
    Exclusive(const Exclusive&)=delete;
    ~Exclusive() { disk.locked=false; }
    void match(std::string_view bytes) const {
        ++disk.reads;
        if (!disk.locked || disk.fault==Fault::read || disk.bytes!=bytes ||
            (disk.durable && disk.fault==Fault::readback)) throw std::runtime_error("read");
    }
    void append(size_t offset,std::string_view mark) {
        if (!disk.locked || offset!=disk.bytes.size() || disk.fault==Fault::append)
            throw std::runtime_error("write");
        ++disk.writes;
        if (disk.fault==Fault::shortWrite) {
            disk.bytes+=mark.substr(0,1);
            throw std::runtime_error("short");
        }
        disk.bytes+=mark;
    }
    void flush() {
        if (disk.fault==Fault::flush) throw std::runtime_error("flush");
        disk.durable=true;
    }
};
using Gate=Admission<Exclusive>;
static_assert(!std::is_copy_constructible_v<Gate> && !std::is_move_constructible_v<Gate>);
static_assert(!std::is_copy_constructible_v<Preparation> && !std::is_move_constructible_v<Preparation>);
static_assert(!std::is_copy_assignable_v<Preparation> && !std::is_move_assignable_v<Preparation>);
unsigned refusals=0;
void check(bool ok) {
    if (!ok) throw std::logic_error("approval-test");
}
template<class F> void refuses(F run) {
    try { run(); }
    catch (const std::runtime_error&) { ++refusals; return; }
    throw std::logic_error("unexpected acceptance");
}
void attempt(Disk& d,const Grant& g=grant,const Binding& b=pins) {
    Exclusive file(d,g);
    Gate gate(file,g,b);
    gate.consume();
    check(d.durable && d.bytes==expected(g,b)+"spent\n");
    ++d.releases;
}
void preparation() {
    const auto plan=planFor(grant,pins);
    const Images images{pins.launcher,pins.host};
    const auto checked=checkBuild(plan,pins);
    check(checked.id==grant.id && checked.receiptIdentity==grant.receiptIdentity);

    // The reservation owns its original snapshot, even after the caller edits it.
    auto source=plan;
    Preparation first(source);
    source.route[0]='e';
    source.grant.receiptIdentity[0]='f';
    check(first.finish(plan,images,pins)==ready);
    refuses([&]{ first.finish(plan,images,pins); });

    const auto reject=[&](const BuildPlan& reviewed,const Images& finals,const Binding& observed) {
        Preparation once(plan);
        refuses([&]{ once.finish(reviewed,finals,observed); });
        // Even a failed comparison spends the preparation.
        refuses([&]{ once.finish(plan,images,pins); });
    };
    for (auto member : {&Grant::id,&Grant::receiptIdentity}) {
        auto other=grant;
        (other.*member)[0]='f';
        reject(planFor(other,pins),images,pins);
    }
    for (auto member : {&Binding::attempt,&Binding::originRoot,&Binding::journalRoot,
                        &Binding::route,&Binding::desktop,&Binding::broker,&Binding::worker,
                        &Binding::peer,&Binding::payload}) {
        auto changed=pins;
        (changed.*member)[0]='f';
        refuses([&]{ checkBuild(plan,changed); });
        reject(plan,images,changed);
        // Even a matching new plan and observation (e.g. a renewed VPN
        // interface) cannot inherit the original preparation.
        const auto revised=planFor(grant,changed);
        reject(revised,images,changed);
        reject(revised,images,pins);
    }
    for (auto member : {&Binding::launcher,&Binding::host}) {
        auto changed=pins;
        (changed.*member)[0]='f';
        reject(plan,images,changed);
        reject(plan,{changed.launcher,changed.host},pins);
        (changed.*member).clear();
        refuses([&]{ checkBuild(plan,changed); });
        reject(plan,{changed.launcher,changed.host},changed);
    }
}
unsigned interruption() {
    Disk d;
    {
        Exclusive first(d,grant);
        Gate before(first,grant,pins);
        refuses([&]{ attempt(d); });
        // Loss before the transition has authorized nothing.
    }
    check(!d.locked && !d.writes && !d.releases && d.bytes==ready);
    {
        Exclusive second(d,grant);
        Gate after(second,grant,pins);
        after.consume();
        refuses([&]{ after.consume(); });
        refuses([&]{ attempt(d); });
        // Loss between readback and payload release still costs the grant.
    }
    refuses([&]{ attempt(d); });
    check(!d.locked && d.durable && d.writes==1 && !d.releases);
    Disk ok;
    attempt(ok);
    refuses([&]{ attempt(ok); });
    auto changed=pins;
    changed.attempt[0]='3';
    refuses([&]{ attempt(ok,grant,changed); });
    check(ok.releases==1 && ok.writes==1 && !ok.locked);
    return ok.releases;
}
// Use the owner's actual admission order without a process, clock or filesystem.
unsigned requestAdmission(const Grant& decision,const Binding& binding,const string& receipt) {
    enum class Stop { payload,request,start,changed,lateCancel,readback,after,none };
    struct Case { Stop stop; unsigned checks,starts,reads; };
    constexpr Case cases[] = {
        {Stop::payload,0,0,1}, {Stop::request,1,0,1}, {Stop::start,1,1,1},
        {Stop::changed,1,1,2}, {Stop::lateCancel,2,1,2}, {Stop::readback,2,1,3},
        {Stop::after,3,1,3}, {Stop::none,3,1,3}
    };
    unsigned releases=0;
    for (const auto& test : cases) {
        const auto stop=test.stop;
        Disk d;
        d.id=decision.receiptIdentity;
        d.bytes=receipt;
        struct Payload {
            Stop stop;
            unsigned scans=0;
            void verifyOnce() {
                check(++scans==1);
                if (stop==Stop::payload) throw std::runtime_error("delivery");
            }
        } payload{stop};
        unsigned checks=0,starts=0;
        {
            Exclusive file(d,decision);
            Gate gate(file,decision,binding);
            const auto run=[&] {
                gate.consumeForRequest(payload,[&] {
                    ++checks;
                    check(payload.scans==1 && checks<=3 && d.reads==checks);
                    check(starts==(checks==1 ? 0u : 1u) && d.durable==(checks==3));
                    if ((checks==1 && stop==Stop::request) ||
                        (checks==2 && stop==Stop::lateCancel) ||
                        (checks==3 && stop==Stop::after)) throw std::runtime_error("request");
                },[&] {
                    check(++starts==1 && checks==1 && !d.writes);
                    if (stop==Stop::start) throw std::runtime_error("start");
                    if (stop==Stop::changed) d.bytes[0]='?';
                    if (stop==Stop::readback) d.fault=Fault::readback;
                });
                ++d.releases;
            };
            if (stop==Stop::none) run();
            else refuses(run);
            d.fault=Fault::none;
            refuses(run);
            refuses([&]{ gate.consume(); });
        }
        // A refusal at the wrong stage must not satisfy a cancellation case.
        check(payload.scans==1 && checks==test.checks && starts==test.starts && d.reads==test.reads);
        const bool spent=stop==Stop::readback || stop==Stop::after || stop==Stop::none;
        check(!d.locked && d.durable==spent && d.writes==(spent ? 1u : 0u));
        check(d.releases==(stop==Stop::none ? 1u : 0u));
        releases+=d.releases;
        if (spent) {
            check(d.bytes==receipt+"spent\n");
            refuses([&]{ attempt(d,decision,binding); });
        } else if (stop!=Stop::changed) check(d.bytes==receipt);
    }
    check(releases==1);
    return releases;
}
// Shared application, independent decisions and trial-specific helpers.
// Neither the other receipt nor the other plan can confirm this attempt.
unsigned separateRequests() {
    const Grant other{"3456789abcde4fab8123456789abcdef",string(48,'c')};
    auto cancel=pins;
    cancel.attempt="456789abcdef40128123456789abcdef";
    cancel.originRoot=string(48,'d');
    cancel.journalRoot=string(48,'e');
    cancel.route=string(32,'f');
    cancel.launcher=string(64,'1');
    cancel.host=string(64,'2');
    cancel.peer=string(64,'3');
    const auto verify=[](const Grant& g,const Binding& bound,const Grant& otherGrant,const Binding& otherBinding) {
        const auto plan=planFor(g,bound);
        BuildReview review(plan);
        const auto bytes=review.finish(plan,manifestFor(plan,{bound.launcher,bound.host}),bound);
        const auto decision=checkBuild(plan,bound);
        refuses([&]{ checkBuild(plan,otherBinding); });
        Disk wrong;
        wrong.id=decision.receiptIdentity;
        wrong.bytes=expected(otherGrant,otherBinding);
        refuses([&]{ attempt(wrong,decision,bound); });
        wrong.bytes=bytes;
        refuses([&]{ attempt(wrong,otherGrant,otherBinding); });
        refuses([&]{ attempt(wrong,decision,otherBinding); });
        check(!wrong.locked && !wrong.writes && !wrong.releases && wrong.bytes==bytes);
        return requestAdmission(decision,bound,bytes);
    };
    const auto ordered=verify(grant,pins,other,cancel);
    return ordered+verify(other,cancel,grant,pins);
}
void faults() {
    for (auto fault : {Fault::read,Fault::append,Fault::shortWrite,Fault::flush,Fault::readback}) {
        Disk d;
        {
            Exclusive file(d,grant);
            Gate owner(file,grant,pins);
            d.fault=fault;
            refuses([&]{ owner.consume(); });
            d.fault=Fault::none;
            refuses([&]{ owner.consume(); });
        }
        if (d.writes) refuses([&]{ attempt(d); });
        check(!d.releases && !d.locked && d.writes<=1);
    }
    Disk d;
    Exclusive file(d,grant);
    Gate owner(file,grant,pins);
    d.bytes+="x";
    refuses([&]{ owner.consume(); });
    check(!d.writes && !d.releases);
}
void mismatch() {
    Disk d;
    d.present=false;
    refuses([&]{ attempt(d); });
    d.present=true;
    d.id[0]='2';
    refuses([&]{ attempt(d); });
    d.id=grant.receiptIdentity;
    for (auto member : {&Binding::attempt,&Binding::originRoot,&Binding::journalRoot,
                        &Binding::route,&Binding::launcher,&Binding::host,&Binding::desktop,
                        &Binding::broker,&Binding::worker,&Binding::peer,&Binding::payload}) {
        Binding b=pins;
        (b.*member)[0]='f';
        refuses([&]{ attempt(d,grant,b); });
        (b.*member).clear();
        refuses([&]{ attempt(d,grant,b); });
    }
    for (auto id : {string(),string(32,'x'),pins.attempt,string(32,'0'),string(32,'A'),
                    string("a23456789abc4def8123456789abcdef")}) {
        refuses([&]{ attempt(d,{id,grant.receiptIdentity}); });
    }
    for (size_t length=0;length<ready.size();++length) {
        d.bytes=ready.substr(0,length);
        refuses([&]{ attempt(d); });
    }
    for (size_t pos=0;pos<ready.size();++pos) {
        d.bytes=ready;
        d.bytes[pos]='\0';
        refuses([&]{ attempt(d); });
    }
    for (const string& suffix : {string("\0",1),string("spent\n"),string(4096,'x')}) {
        d.bytes=ready+suffix;
        refuses([&]{ attempt(d); });
    }
    // A restart may observe any nonempty prefix of the consumption
    // marker. No repair, truncation or second charge is permitted.
    const string mark="spent\n";
    for (size_t length=1;length<mark.size();++length) {
        const auto interrupted=ready+mark.substr(0,length);
        d.bytes=interrupted;
        refuses([&]{ attempt(d); });
        check(d.bytes==interrupted);
    }
    // Pinning the name alone must not authorize a byte-for-byte copy.
    d.bytes=ready;
    d.id=string(48,'f');
    refuses([&]{ attempt(d); });
    refuses([&]{ attempt(d,{grant.id,d.id}); });
    d.id=grant.receiptIdentity;
    refuses([&]{ attempt(d,{grant.id,{}}); });
    check(d.bytes==ready);
    check(!d.releases && !d.writes && !d.locked);
}

// Optional disconnected regression with three independent digest lists.
// Only test constants stand in for identities, route and final programs.
// No receipt, filesystem paths or authority are accepted from the input.
Binding readComparison() {
    Binding b=pins;
    for (auto part : {&b.desktop,&b.broker,&b.worker,&b.peer,&b.payload}) {
        for (auto& ch : *part) check(static_cast<bool>(std::cin.get(ch)));
        check(value(*part,64) && std::cin.get()=='\n');
    }
    return b;
}

void compareBuilds() {
    const auto reviewed=readComparison(),observed=readComparison(),older=readComparison();
    check(std::cin.get()==std::char_traits<char>::eof() && std::cin.eof() && !std::cin.bad());
    check(observed.worker==older.worker && observed.broker==older.broker);
    check(observed.peer!=older.peer && observed.desktop!=older.desktop && observed.payload!=older.payload);
    const auto plan=planFor(grant,reviewed);
    const auto approved=checkBuild(plan,observed);
    check(approved.id==grant.id && approved.receiptIdentity==grant.receiptIdentity);
    const Images finals{pins.launcher,pins.host};
    Preparation control(plan);
    check(control.finish(plan,finals,observed)==expected(grant,reviewed));
    for (unsigned mask=1;mask<8;++mask) {
        auto mixed=observed;
        if (mask&1) mixed.desktop=older.desktop;
        if (mask&2) mixed.peer=older.peer;
        if (mask&4) mixed.payload=older.payload;
        refuses([&]{ checkBuild(plan,mixed); });
        // Even a new matching plan and observation cannot repair the original reservation.
        Preparation once(plan);
        refuses([&]{ once.finish(planFor(grant,mixed),finals,mixed); });
        refuses([&]{ once.finish(plan,finals,observed); });
    }
    check(refusals==21);
    std::cout<<"field comparison passed, mixed cases 7, refusals "<<refusals<<"\n";
}

// All five digests changed. Only the comparison fields come from stdin.
// The two disks model alternative outcomes from one synthetic reservation.
void compareDelivery() {
    const auto reviewed=readComparison(),observed=readComparison(),older=readComparison();
    check(std::cin.get()==std::char_traits<char>::eof() && std::cin.eof() && !std::cin.bad());
    const auto fields={&Binding::desktop,&Binding::broker,&Binding::worker,&Binding::peer,&Binding::payload};
    for (auto field : fields) check(observed.*field!=older.*field);
    const Images finals{pins.launcher,pins.host};
    const auto plan=planFor(grant,reviewed);
    const auto approved=checkBuild(plan,observed);
    const auto manifest=manifestFor(plan,finals);
    check(manifestFor(planFor(grant,older),finals)!=manifest);
    BuildReview control(plan);
    const auto receipt=control.finish(plan,manifest,observed);
    check(receipt==expected(approved,observed));
    refuses([&]{ control.finish(plan,manifest,observed); });

    Disk current;
    current.bytes=receipt;
    for (unsigned mask=1;mask<32;++mask) {
        auto mixed=observed;
        unsigned bit=1;
        for (auto field : fields) {
            if (mask&bit) mixed.*field=older.*field;
            bit<<=1;
        }
        refuses([&]{ checkBuild(plan,mixed); });
        Preparation once(plan);
        refuses([&]{ once.finish(planFor(grant,mixed),finals,mixed); });
        refuses([&]{ once.finish(plan,finals,observed); });
        refuses([&]{ attempt(current,approved,mixed); });
        check(current.bytes==receipt && !current.locked && !current.writes && !current.releases);
    }

    Disk interrupted=current;
    interrupted.fault=Fault::shortWrite;
    refuses([&]{ attempt(interrupted,approved,observed); });
    interrupted.fault=Fault::none;
    refuses([&]{ attempt(interrupted,approved,observed); });
    check(interrupted.bytes==receipt+"s" && interrupted.writes==1 && !interrupted.durable &&
          !interrupted.locked && !interrupted.releases);

    attempt(current,approved,observed);
    refuses([&]{ attempt(current,approved,observed); });
    check(current.bytes==receipt+"spent\n" && current.writes==1 && current.releases==1 && !current.locked);
    check(refusals==128);
    std::cout<<"delivery comparison passed, mixed cases 31, refusals "<<refusals
             <<", successful releases 1, interrupted releases 0\n";
}

// Each direction uses a separate in-memory reservation. A peer swap must
// fail even when the replacement's plan, manifest and observed bytes agree.
void checkPeer(const Binding& reviewed,const Binding& observed,const Binding& other) {
    const auto plan=planFor(grant,reviewed),revised=planFor(grant,other);
    const auto approved=checkBuild(plan,observed);
    const Images finals{pins.launcher,pins.host};
    const auto manifest=manifestFor(plan,finals),replacement=manifestFor(revised,finals);
    refuses([&]{ checkBuild(plan,other); });
    const auto reject=[&](const BuildPlan& proposed,const string& record,const Binding& actual) {
        BuildReview once(plan);
        string published;
        refuses([&]{ published=once.finish(proposed,record,actual); });
        refuses([&]{ published=once.finish(plan,manifest,observed); });
        check(published.empty());
    };
    reject(plan,manifest,other);
    reject(plan,replacement,observed);
    reject(revised,replacement,other);

    BuildReview accepted(plan);
    const auto receipt=accepted.finish(plan,manifest,observed);
    check(receipt==expected(approved,observed));
    refuses([&]{ accepted.finish(plan,manifest,observed); });
    Disk disk;
    disk.bytes=receipt;
    refuses([&]{ attempt(disk,approved,other); });
    check(disk.bytes==receipt && !disk.locked && !disk.durable && !disk.writes && !disk.releases);
    attempt(disk,approved,observed);
    refuses([&]{ attempt(disk,approved,observed); });
    check(disk.bytes==receipt+"spent\n" && disk.durable && !disk.locked && disk.writes==1 && disk.releases==1);
}

// Four five-line lists: first review and observation, then second review and observation.
void comparePeer() {
    const auto first=readComparison(),a=readComparison(),second=readComparison(),b=readComparison();
    check(std::cin.get()==std::char_traits<char>::eof() && std::cin.eof() && !std::cin.bad());
    check(a.desktop==b.desktop && a.broker==b.broker && a.worker==b.worker &&
          a.payload==b.payload && a.peer!=b.peer);
    checkPeer(first,a,b);
    checkPeer(second,b,a);
    check(refusals==20);
    std::cout<<"peer comparison passed, directions 2, refusals "<<refusals<<", successful releases 2\n";
}

// The synthetic grant stays in this process while the caller compiles
// the two test objects. No file paths, commands or grants arrive on stdin.
void holdBuild() {
    auto observed=readComparison();
    const auto plan=planFor(grant,observed);
    BuildReview review(plan);
    std::cout<<review.header().size()<<'\n'<<review.header()<<std::flush;
    check(static_cast<bool>(std::cout));
    string manifest(512,'\0');
    for (auto part : {&manifest,&observed.launcher,&observed.host}) {
        for (auto& ch : *part) check(static_cast<bool>(std::cin.get(ch)));
        check(std::cin.get()=='\n');
    }
    check(std::cin.get()==std::char_traits<char>::eof() && std::cin.eof() && !std::cin.bad());
    const auto receipt=review.finish(plan,manifest,observed);
    check(receipt==expected(grant,observed));
    // Exercise the reviewed binding in independent, in-memory request scenarios.
    requestAdmission(checkBuild(plan,observed),observed,receipt);
    std::cout<<"reviewed once\n";
}

// The memory test observes protocol boundaries, not Windows file permissions.
void deliveryOrder() {
    const auto plan=planFor(grant,pins);
    const auto manifest=manifestFor(plan,{pins.launcher,pins.host});
    struct Delivery {
        string& trace;
        Binding files;
        unsigned failAt;
        Binding inspect() {
            trace+='I';
            if (!failAt) throw std::runtime_error("payload-digest");
            return files;
        }
        Binding recheck() {
            trace+='R';
            if (!--failAt) files.worker[0]='e';
            return files;
        }
    };
    struct Receipt {
        string& trace;
        BuildReview review;
        string pending,published;
        void seal(const BuildPlan& b,std::string_view m,const Binding& actual) {
            trace+='S';
            pending=review.finish(b,m,actual);
        }
        void publish() {
            trace+='P';
            check(pending==ready && published.empty());
            published=pending;
            pending.clear();
        }
    };
    const auto run=[&](unsigned failAt,const Binding& files,const string& record,
                       const char* steps,const char* failure) {
        string trace;
        Delivery delivery{trace,files,failAt};
        Receipt receipt{trace,BuildReview(plan),{},{}};
        try {
            publishDelivery(receipt,plan,record,delivery);
            check(!failure && receipt.published==ready);
        } catch (const std::runtime_error& error) {
            check(failure && string(error.what())==failure);
        }
        check(trace==steps);
        check(receipt.pending==(trace=="ISR" ? ready : ""));
        check(receipt.published==(trace=="ISRPR" ? ready : ""));
    };
    run(3,pins,manifest,"ISRPR",nullptr);
    run(0,pins,manifest,"I","payload-digest");
    run(1,pins,manifest,"ISR","approval-sealed-change");
    run(2,pins,manifest,"ISRPR","approval-published-change");
    auto changed=manifest;
    changed[64]='f';
    run(3,pins,changed,"I","approval-final-review");
    for (auto part:{&Binding::launcher,&Binding::host,&Binding::desktop,&Binding::broker,
                    &Binding::worker,&Binding::peer,&Binding::payload,&Binding::route,
                    &Binding::originRoot,&Binding::journalRoot,&Binding::attempt}) {
        auto wrong=pins;
        (wrong.*part)[0]='e';
        run(3,wrong,manifest,"I","approval-final-review");
    }
}
void buildChecks() {
    deliveryOrder();
    static_assert(!std::is_copy_constructible_v<BuildReview> && !std::is_move_constructible_v<BuildReview>);
    const auto plan=planFor(grant,pins);
    const string decisionFile(48,'d');
    checkDecision(plan,grant.id,decisionFile);
    refuses([&]{ checkDecision(plan,plan.attempt,decisionFile); });
    for (const auto& file : {grant.receiptIdentity,plan.originRoot,plan.journalRoot,
                             string(47,'d'),string(48,'G'),string(16,'0')+string(32,'d'),
                             string(16,'d')+string(32,'0')})
        refuses([&]{ checkDecision(plan,grant.id,file); });
    const auto manifest=manifestFor(plan,{pins.launcher,pins.host});
    auto initial=plan;
    BuildReview review(initial);
    initial.route[0]='c';
    const auto request=requestHeader(plan);
#ifdef TAHTIAPURI_S4_PREPARE
    check(review.header()==request && review.header()!=requestHeader(initial));
#else
    check(review.header()==planHeader(plan) && review.header()!=planHeader(initial));
#endif
    const auto initializer=request.find("inline const approval::BuildPlan requestPlan");
    check(initializer!=string::npos && request.find("compiledPlan")==string::npos);
    for (const auto& digest:{plan.desktop,plan.broker,plan.worker,plan.peer,plan.payload})
        check(request.find(digest)<initializer && request.find(digest)==request.rfind(digest));
    check(request.find(plan.grant.id,initializer)!=string::npos && request!=requestHeader(initial));
    check(review.finish(plan,manifest,pins)==ready);
    refuses([&]{ review.finish(plan,manifest,pins); });
    const auto reject=[&](const BuildPlan& reviewed,std::string_view input,const Binding& actual) {
        BuildReview once(plan);
        refuses([&]{ once.finish(reviewed,input,actual); });
        refuses([&]{ once.finish(plan,manifest,pins); });
    };
    for (size_t i=0;i<manifest.size();++i) {
        reject(plan,std::string_view(manifest).substr(0,i),pins);
        string changed=manifest;
        changed[i]=changed[i]=='c'?'d':'c';
        reject(plan,changed,pins);
    }
    reject(plan,manifest+'\0',pins);
    for (auto field : {&Binding::launcher,&Binding::host}) {
        auto wrong=pins;
        (wrong.*field)[0]='d';
        reject(plan,manifest,wrong);
    }
    for (auto field : {&Binding::attempt,&Binding::originRoot,&Binding::journalRoot,
                       &Binding::route,&Binding::desktop,&Binding::broker,&Binding::worker,
                       &Binding::peer,&Binding::payload}) {
        auto changed=pins;
        (changed.*field)[0]='d';
        const auto revised=planFor(grant,changed);
        reject(revised,manifestFor(revised,{pins.launcher,pins.host}),changed);
        (changed.*field)[0]='\"';
        refuses([&]{ BuildReview invalid(planFor(grant,changed)); });
    }
    for (auto field : {&Grant::id,&Grant::receiptIdentity}) {
        auto changed=grant;
        (changed.*field)[0]='d';
        reject(planFor(changed,pins),manifest,pins);
        (changed.*field)[0]='\n';
        refuses([&]{ BuildReview invalid(planFor(changed,pins)); });
    }
    auto duplicate=plan;
    duplicate.payload=plan.broker;
    refuses([&]{ BuildReview invalid(duplicate); });
    auto doubled=pins;
    doubled.host=doubled.launcher;
    reject(plan,manifest.substr(0,128)+doubled.host+manifest.substr(192),doubled);
    doubled.host=pins.worker;
    reject(plan,manifest.substr(0,128)+doubled.host+manifest.substr(192),doubled);
    // At admission the observed values may agree with the compiled plan.
    // Reject every duplicate even in that case, before reading the receipt.
    constexpr auto roles=std::array{&Binding::launcher,&Binding::host,&Binding::desktop,
        &Binding::broker,&Binding::worker,&Binding::peer,&Binding::payload};
    for (size_t i=0;i<roles.size();++i) for (size_t j=0;j<i;++j) {
        auto same=pins;
        same.*roles[i]=same.*roles[j];
        refuses([&]{ checkBuild(planFor(grant,same),same); });
        Disk untouched;
        refuses([&]{ attempt(untouched,grant,same); });
        check(!untouched.reads && !untouched.writes && !untouched.releases && !untouched.locked);
    }
    std::cout<<"prebuild review passed, refusals "<<refusals<<"\n";
}
} // namespace

int main(int argc,char** argv) {
    if (argc==2 && std::string_view(argv[1])=="--compare-peer") {
        try { comparePeer(); }
        catch (const std::exception&) { return 1; }
        return 0;
    }
    if (argc==2 && std::string_view(argv[1])=="--compare-delivery") {
        try { compareDelivery(); }
        catch (const std::exception&) { return 1; }
        return 0;
    }
    if (argc==2 && std::string_view(argv[1])=="--compare-builds") {
        try { compareBuilds(); }
        catch (const std::exception&) { return 1; }
        return 0;
    }
    if (argc==2 && std::string_view(argv[1])=="--hold-build") {
        try { holdBuild(); }
        catch (const std::exception&) { return 1; }
        return 0;
    }
    if (argc==2 && std::string_view(argv[1])=="--build-checks") {
        buildChecks();
        return 0;
    }
    if (argc!=1) return 2;
    preparation();
    const auto control=interruption();
    const auto requests=separateRequests();
    faults();
    mismatch();
    std::cout<<"field approval protocol passed, ready bytes "<<ready.size()
             <<", refusals "<<refusals<<", successful releases "<<control+requests<<"\n";
}
