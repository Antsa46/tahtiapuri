#pragma once
#include "weather-field-approval.h"
#include <initializer_list>

namespace weather_field::approval {

// Only known, distinct digests can be assigned to different package roles.
// This check is independent of the operating system and performs no I/O.
inline void distinct(std::initializer_list<std::string_view> parts) {
    for (auto i=parts.begin();i!=parts.end();++i)
        for (auto j=parts.begin();j!=i;++j)
            if (*i==*j) throw std::runtime_error("approval-duplicate-image");
}

// The only variable content in the translation unit is validated lowercase
// hexadecimal. Neither of the two not-yet-built images is an input.
inline std::string planHeader(const BuildPlan& b) {
    validatePlan(b);
    distinct({b.desktop,b.broker,b.worker,b.peer,b.payload});
    return "#pragma once\nnamespace weather_field::detail::origin::ticket {\n"
        "inline const approval::BuildPlan compiledPlan{{\""+b.grant.id+"\",\""+b.grant.receiptIdentity+
        "\"},\""+b.attempt+"\",\""+b.originRoot+"\",\""+b.journalRoot+"\",\""+b.route+"\",\""+
        b.desktop+"\",\""+b.broker+"\",\""+b.worker+"\",\""+b.peer+"\",\""+b.payload+"\"};\n}\n";
}

// The external reviewer pins the final two digests independently of the
// held files. The wire record has no paths or replaceable grant or roots.
inline std::string manifestFor(const BuildPlan& b,const Images& images) {
    validatePlan(b);
    if (!value(images.launcher,64) || !value(images.host,64))
        throw std::runtime_error("approval-image");
    distinct({images.launcher,images.host,b.desktop,b.broker,b.worker,b.peer,b.payload});
    return b.attempt+b.route+images.launcher+images.host+b.desktop+b.broker+b.worker+b.peer+b.payload;
}

class BuildReview final {
    const BuildPlan original_;
    const std::string header_;
    bool entered_=false;
public:
    explicit BuildReview(const BuildPlan& original):original_(original),header_(planHeader(original_)) {}
    BuildReview(const BuildReview&)=delete;
    BuildReview& operator=(const BuildReview&)=delete;
    const std::string& header() const & { return header_; }

    std::string finish(const BuildPlan& reviewed,std::string_view manifest,const Binding& observed) {
        if (entered_) throw std::runtime_error("approval-finalized");
        entered_=true;
        if (manifest.size()!=512 || planHeader(reviewed)!=header_)
            throw std::runtime_error("approval-final-review");
        const Images finals{std::string(manifest.substr(64,64)),std::string(manifest.substr(128,64))};
        if (manifestFor(original_,finals)!=manifest) throw std::runtime_error("approval-final-review");
        return Preparation(original_).finish(reviewed,finals,observed);
    }
};
} // namespace weather_field::approval
