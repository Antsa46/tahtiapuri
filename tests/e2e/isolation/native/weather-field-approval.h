#pragma once
#include <initializer_list>
#include <stdexcept>
#include <string>
#include <string_view>
#include <type_traits>

namespace weather_field::approval {

// The provisioning authority supplies these two values independently of
// the request, attempt folders and receipt contents. Never derive a new
// grant from a new attempt or a route selection.
struct Grant final {
    std::string id,receiptIdentity;
};

struct Binding final {
    std::string attempt,originRoot,journalRoot,route;
    std::string launcher,host,desktop,broker,worker,peer,payload;
};

// The launcher cannot contain its own final digest, nor that of a host
// built against it. Only the independent final review supplies those.
struct BuildPlan final {
    Grant grant;
    std::string attempt,originRoot,journalRoot,route,desktop,broker,worker,peer,payload;
};
struct Images final {
    std::string launcher,host;
};
inline BuildPlan planFor(const Grant& grant,const Binding& b) {
    return {grant,b.attempt,b.originRoot,b.journalRoot,b.route,b.desktop,b.broker,b.worker,b.peer,b.payload};
}

inline bool value(std::string_view s,size_t count) {
    return s.size()==count && s.find_first_not_of("0123456789abcdef")==s.npos &&
           s.find_first_not_of('0')!=s.npos;
}
inline bool uuid(std::string_view id) {
    return value(id,32) && id[12]=='4' && std::string_view("89ab").find(id[16])!=id.npos;
}
inline bool identity(std::string_view id) {
    return id.size()==48 && value(id.substr(0,16),16) && value(id.substr(16),32);
}

// Preparation and consumption must agree, including when a compiled plan
// and the observed files contain the same repeated role.
inline void validateImages(std::initializer_list<std::string_view> parts) {
    for (auto i=parts.begin();i!=parts.end();++i) {
        if (!value(*i,64)) throw std::runtime_error("approval-image");
        for (auto j=parts.begin();j!=i;++j)
            if (*i==*j) throw std::runtime_error("approval-duplicate-image");
    }
}

inline void validateIdentity(const BuildPlan& b) {
    const auto& grant=b.grant;
    if (!uuid(grant.id) || !uuid(b.attempt) || grant.id==b.attempt || !value(b.route,32) ||
        !identity(grant.receiptIdentity) || !identity(b.originRoot) || !identity(b.journalRoot) ||
        b.originRoot==b.journalRoot || b.originRoot==grant.receiptIdentity ||
        b.journalRoot==grant.receiptIdentity)
        throw std::runtime_error("approval-identity");
}

inline void validatePlan(const BuildPlan& b) {
    validateIdentity(b);
    validateImages({b.desktop,b.broker,b.worker,b.peer,b.payload});
}

inline void validateFinals(const BuildPlan& b,const Images& images) {
    validateIdentity(b);
    validateImages({images.launcher,images.host,b.desktop,b.broker,b.worker,b.peer,b.payload});
}

// A single canonical representation, compared as bytes. Never interpret
// any data read from the receipt as a name, path or request parameter.
inline std::string expected(const BuildPlan& b,const Images& images) {
    validateFinals(b,images);
    const auto& grant=b.grant;
    auto result="tahtiapuri-weather-once-v1\n"+grant.id+"\n"+grant.receiptIdentity+"\n"+
        b.attempt+"\n"+b.originRoot+"\n"+b.journalRoot+"\n"+b.route+"\n";
    for (const auto* digest : {&images.launcher,&images.host,&b.desktop,&b.broker,&b.worker,&b.peer,&b.payload})
        result+=*digest+"\n";
    return result;
}
inline std::string expected(const Grant& grant,const Binding& b) {
    return expected(planFor(grant,b),{b.launcher,b.host});
}

// Check the pre-build values before opening any receipt. The protected
// receipt must still match both actual final images before admission.
inline Grant checkBuild(const BuildPlan& compiled,const Binding& observed) {
    if (expected(compiled,{observed.launcher,observed.host})!=expected(compiled.grant,observed))
        throw std::runtime_error("approval-build");
    return compiled.grant;
}

class Preparation final {
    const BuildPlan original_;
    bool entered_=false;
public:
    explicit Preparation(const BuildPlan& plan):original_(plan) { validatePlan(original_); }
    Preparation(const Preparation&)=delete;
    Preparation& operator=(const Preparation&)=delete;

    std::string finish(const BuildPlan& reviewed,const Images& images,const Binding& observed) {
        if (entered_) throw std::runtime_error("approval-finalized");
        entered_=true;
        const auto bytes=expected(original_,images);
        if (bytes!=expected(reviewed,images) || bytes!=expected(original_.grant,observed))
            throw std::runtime_error("approval-final-review");
        return bytes;
    }
};

// Storage holds one non-shareable writer for the complete check and
// transition. This type has no create, repair, reset or retry operation.
template<class Storage> class Admission final {
    Storage& file_;
    const std::string ready_;
    bool entered_=false;
    void begin() {
        if (entered_) throw std::runtime_error("approval-already-entered");
        entered_=true;
    }
    void markSpent() {
        constexpr std::string_view mark="spent\n";
        file_.append(ready_.size(),mark);
        file_.flush();
        file_.match(ready_+std::string(mark));
    }
public:
    Admission(Storage& file,const Grant& authorization,const Binding& binding)
        :file_(file),ready_(expected(authorization,binding)) {
        file_.match(ready_);
    }
    Admission(const Admission&)=delete;
    Admission& operator=(const Admission&)=delete;

    void consume() {
        begin();
        file_.match(ready_);
        markSpent();
    }

    // The owner retains the same payload pins and original requester throughout.
    // All checks must throw on failure. Only a normal return permits handoff.
    template<class Payload,class CheckRequest,class CheckStart>
    void consumeForRequest(Payload& payload,CheckRequest&& current,CheckStart&& fresh) {
        static_assert(std::is_void_v<decltype(payload.verifyOnce())> &&
                      std::is_void_v<decltype(current())> && std::is_void_v<decltype(fresh())>);
        begin();
        payload.verifyOnce();
        current();
        fresh();
        file_.match(ready_);
        // The requester can disappear while checking the start or the receipt.
        current();
        markSpent();
        current();
    }
};

} // namespace weather_field::approval
