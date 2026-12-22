#pragma once
#include "weather-field-approval.h"

namespace weather_field::approval {

// Compare the separate, still-held decision before emitting the plan.
// Its file identity is not part of the launcher's receipt or build inputs.
inline void checkDecision(const BuildPlan& b,std::string_view id,std::string_view file) {
    validateIdentity(b);
    if (id!=b.grant.id || !identity(file) || file==b.grant.receiptIdentity ||
            file==b.originRoot || file==b.journalRoot)
        throw std::runtime_error("approval-decision");
}

// The only variable content in the translation unit is validated lowercase
// hexadecimal. Neither of the two not-yet-built images is an input.
inline std::string planHeader(const BuildPlan& b) {
    validatePlan(b);
    return "#pragma once\nnamespace weather_field::detail::origin::ticket {\n"
        "inline const approval::BuildPlan compiledPlan{{\""+b.grant.id+"\",\""+b.grant.receiptIdentity+
        "\"},\""+b.attempt+"\",\""+b.originRoot+"\",\""+b.journalRoot+"\",\""+b.route+"\",\""+
        b.desktop+"\",\""+b.broker+"\",\""+b.worker+"\",\""+b.peer+"\",\""+b.payload+"\"};\n}\n";
}

// A request owner also needs a separately reviewed recovery header.
// Check the two inputs at compile time. Use only the original arrays in
// the image, without relying on the linker to merge string literals.
inline std::string requestHeader(const BuildPlan& b) {
    validatePlan(b);
    std::string text="#pragma once\n#include \"weather-offline-recovery-pins.h\"\n"
        "namespace weather_field::detail::origin::ticket {\n";
    std::string fields;
    const auto pin=[&](const std::string& role,const std::string& digest) {
        const auto name="::recovery_pins::"+role+"Sha";
        text+="static_assert(sizeof("+name+")==65 && std::string_view("+name+",65)=="
              "std::string_view(\""+digest+"\",65));\n";
        fields+=","+name;
    };
    pin("desktop",b.desktop);
    pin("broker",b.broker);
    pin("worker",b.worker);
    pin("peer",b.peer);
    pin("payload",b.payload);
    return text+"inline const approval::BuildPlan requestPlan{{\""+b.grant.id+"\",\""+b.grant.receiptIdentity+
        "\"},\""+b.attempt+"\",\""+b.originRoot+"\",\""+b.journalRoot+"\",\""+b.route+"\""+fields+"};\n}\n";
}

inline std::string reviewHeader(const BuildPlan& b) {
#ifdef TAHTIAPURI_S4_PREPARE
    return requestHeader(b);
#else
    return planHeader(b);
#endif
}

// The external reviewer pins the final two digests independently of the
// held files. The wire record has no paths or replaceable grant or roots.
inline std::string manifestFor(const BuildPlan& b,const Images& images) {
    validateFinals(b,images);
    return b.attempt+b.route+images.launcher+images.host+b.desktop+b.broker+b.worker+b.peer+b.payload;
}

class BuildReview final {
    const BuildPlan original_;
    const std::string header_;
    bool entered_=false;
public:
    explicit BuildReview(const BuildPlan& original):original_(original),header_(reviewHeader(original_)) {}
    BuildReview(const BuildReview&)=delete;
    BuildReview& operator=(const BuildReview&)=delete;
    const std::string& header() const & { return header_; }

    std::string finish(const BuildPlan& reviewed,std::string_view manifest,const Binding& observed) {
        if (entered_) throw std::runtime_error("approval-finalized");
        entered_=true;
        if (manifest.size()!=512 || reviewHeader(reviewed)!=header_)
            throw std::runtime_error("approval-final-review");
        const Images finals{std::string(manifest.substr(64,64)),std::string(manifest.substr(128,64))};
        if (manifestFor(original_,finals)!=manifest) throw std::runtime_error("approval-final-review");
        return Preparation(original_).finish(reviewed,finals,observed);
    }
};
// This ordering belongs to the disconnected preparer only. The delivery
// keeps its original pins through the last readback. A failure is terminal,
// including after publication, when a file alone is not proof of success.
template<class Receipt,class Delivery>
void publishDelivery(Receipt& receipt,const BuildPlan& plan,std::string_view manifest,
                     Delivery& delivery) {
    const auto observed=delivery.inspect();
    const auto match=expected(plan.grant,observed);
    if (expected(plan,{observed.launcher,observed.host})!=match ||
            manifestFor(plan,{observed.launcher,observed.host})!=manifest)
        throw std::runtime_error("approval-final-review");
    receipt.seal(plan,manifest,observed);
    if (expected(plan.grant,delivery.recheck())!=match)
        throw std::runtime_error("approval-sealed-change");
    receipt.publish();
    if (expected(plan.grant,delivery.recheck())!=match)
        throw std::runtime_error("approval-published-change");
}
} // namespace weather_field::approval
