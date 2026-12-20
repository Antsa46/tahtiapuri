#pragma once
#include "backend-recovery.h"

namespace backend_runtime {
// Keep the launcher's package and session locks until this guard is destroyed.
// Only the backend journal and its own process witness authorize restoration.
class DesktopRecovery final {
    // Pin existing components before Ownership can initialize a missing root.
    const std::vector<std::unique_ptr<Pinned>> ancestors;
    const Pinned existing;
    Ownership owned;
    const Pinned journalFile;
    Journal journal;
    const Pinned runtime;
    const Pinned sessions;

    static std::string digest(const std::string& value) {
        return hashBytes(reinterpret_cast<const BYTE*>(value.data()), value.size());
    }

    void verifySessions() {
        runtime.verify();
        sessions.verify();
        // Mirrors the protected, inheritable user + SYSTEM directory DACL
        // installed by securePrivateDirectory (no explicit integrity label).
        verifyAcl(sessions.handle.value, SE_FILE_OBJECT, owned.owner, nullptr, 0, true);
        const auto& record = journal.current();
        if (record.phase == Phase::Clean) {
            exactEntries(sessions.path, {});
            return;
        }

        // A retry can re-enter TERMINATING or RESTORING with DELETED retained.
        const bool deleting = record.profileState == "DELETED";
        if (deleting && entries(sessions.path, 1).empty()) return;
        exactEntries(sessions.path, {L"run-" + record.run});
        Pinned root(sessionPath(owned.stateRoot, record.run), true, READ_CONTROL | FILE_READ_ATTRIBUTES);
        requireOwner(root.handle.value, owned.owner);
        if (idText(root.id) != record.sessionIdentity)
            throw WinError("desktop-backend-session", ERROR_INVALID_DATA);
        // removeSession rechecks identity and handles partial deletion.
        if (!deleting) {
            Resources resources(owned, record.run, false);
            resources.session->verify();
        }
    }

public:
    explicit DesktopRecovery(const std::wstring& stateRoot)
        : ancestors(pinAncestors(stateRoot)), existing(stateRoot, true, FILE_READ_ATTRIBUTES),
          owned(stateRoot),
          // Metadata only. Journal retains exclusive access to file contents.
          journalFile(owned.controlRoot + L"\\recovery.journal", false, FILE_READ_ATTRIBUTES),
          journal(owned),
          runtime(parentPath(owned.stateRoot) + L"\\native-backend", true, FILE_READ_ATTRIBUTES),
          sessions(runtime.path + L"\\sessions", true, READ_CONTROL | FILE_READ_ATTRIBUTES) {
        if (owned.created || !(existing.id == owned.state->id))
            throw WinError("desktop-backend-state", ERROR_INVALID_STATE);
        for (const auto& ancestor : ancestors) ancestor->verify();
        existing.verify();
    }

    std::string binding() const {
        owned.verify();
        journalFile.verify();
        return digest("TAHTIAPURI_DESKTOP_BACKEND_V1\n" + narrow(owned.owner.text) + "\n"
            + runtimePackageDigest + "\n" + idText(owned.state->id) + "\n" + idText(owned.data->id)
            + "\n" + idText(owned.control->id) + "\n" + idText(journalFile.id) + "\n");
    }

    std::string session() const {
        const auto& record = journal.current();
        if (record.phase == Phase::Clean) return "-";
        if (record.processState != ProcessState::Recorded ||
            (record.phase != Phase::Running && record.phase != Phase::Closing &&
             record.phase != Phase::Terminating && record.phase != Phase::Restoring &&
             record.phase != Phase::ProfileDeleted))
            throw WinError("desktop-backend-phase", ERROR_INVALID_STATE);
        return digest("TAHTIAPURI_DESKTOP_BACKEND_SESSION_V1\n" + narrow(record.run) + "\n"
            + record.sessionIdentity + "\n" + std::to_string(record.processPid) + "\n"
            + creationTimeText(record.processCreationTime) + "\n");
    }

    void restore(const std::string& originalBinding, const std::string& originalSession) {
        const auto current = session();
        if (binding() != originalBinding || (current != originalSession &&
            (current != "-" || originalSession.size() != 64 || !lowerHex(widen(originalSession), 64))))
            throw WinError("desktop-backend-binding", ERROR_INVALID_DATA);
        verifySessions();
        Recovery(owned, journal).run();
        if (journal.current().phase != Phase::Clean || binding() != originalBinding)
            throw WinError("desktop-backend-journal", ERROR_INVALID_STATE);
        // An initially CLEAN journal already takes the read-only baseline path.
        if (current != "-") WindowsRecoveryApi(owned).baseline();
        verifySessions();
    }
};
} // namespace backend_runtime
