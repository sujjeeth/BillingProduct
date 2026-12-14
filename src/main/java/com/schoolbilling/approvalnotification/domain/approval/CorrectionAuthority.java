package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.approvalnotification.domain.approval.CorrectionApplication.Invalidation;
import com.schoolbilling.shared.money.InrAmount;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Trusted transaction boundary, never a request DTO. Implementations must establish a fresh principal
 * and school, active permissions and the specific purpose under the shared locks. A stored grant,
 * client-supplied identifier or previous proof is insufficient. Deny or abort on any uncertainty.
 */
public interface CorrectionAuthority {
    enum Purpose {
        PROPOSE, RENEW, CANCEL, EXPIRE, ISSUE, DECIDE, DECISION_RECEIPT, APPLY, APPLICATION_RECEIPT,
        WITHDRAW, RECONCILE, RETIRE_V1
    }

    record Command(Purpose purpose, ApprovalVersion version, UUID key, UUID decisionId,
                   ChallengeBinding challenge, Invalidation withdrawal) {
        public Command {
            Objects.requireNonNull(purpose);
            Objects.requireNonNull(version);
            Objects.requireNonNull(key);
        }

        @Override public String toString() { return "Command[" + purpose + "]"; }
    }

    /** Membership for accountant commands, verified person for decision commands, scoped principal otherwise. */
    record Access(Command command, UUID principalId, Instant checkedAt, Set<UUID> accounts) {
        public Access {
            Objects.requireNonNull(command);
            Objects.requireNonNull(principalId);
            Objects.requireNonNull(checkedAt);
            accounts = Set.copyOf(accounts);
        }

        void require(Command expected) {
            if (!command.equals(expected)) throw new SecurityException("Mismatched authority purpose or scope");
            if (expected.purpose() == Purpose.EXPIRE || expected.purpose() == Purpose.WITHDRAW
                    || expected.purpose() == Purpose.RECONCILE) return; // Restricted system commands.
            var version = expected.version();
            if (!accounts.contains(version.terms().accountId())
                    || (version.terms() instanceof BankCorrection c && !accounts.contains(c.destination().accountId()))) {
                throw new SecurityException("Missing account authority");
            }
            switch (expected.purpose()) {
                case PROPOSE, RENEW, CANCEL, RETIRE_V1 -> {
                    if (!version.requesterMembershipId().equals(principalId)) {
                        throw new SecurityException("Original requesting membership required");
                    }
                }
                default -> { }
            }
        }

        @Override public String toString() { return "Access[redacted]"; }
    }

    /**
     * Derive both comparisons separately using the frozen actor links and the same active correspondent.
     * Resolve the recorder membership from the submitted row, never from a caller or the requester alone.
     */
    record Independence(Command command, UUID signatory, DecisionScope.Comparison requester,
                        DecisionScope.Comparison recorder) {
        public Independence {
            Objects.requireNonNull(command);
            Objects.requireNonNull(signatory);
        }

        void require(Command expected, UUID decisionPerson) {
            DecisionScope.requireIndependent(requester, recorder);
            var version = expected.version();
            var change = (BankCorrection) version.terms();
            if (!expected.equals(command) || !signatory.equals(decisionPerson)
                    || signatory.equals(version.requesterPersonId()) || signatory.equals(change.recorderPersonId())) {
                throw new SecurityException("Unverified decision principal");
            }
        }

        @Override public String toString() { return "Independence[redacted]"; }
    }

    record Verifier(Independence independence, DecisionScope scope, Instant sessionExpiresAt) {
        public Verifier {
            Objects.requireNonNull(independence);
            Objects.requireNonNull(scope);
            Objects.requireNonNull(sessionExpiresAt);
        }

        void require(Access access) {
            var version = access.command().version();
            var challenge = access.command().challenge();
            independence.require(access.command(), access.principalId());
            if (!access.principalId().equals(scope.personId()) || !scope.matchesCoordinates(version)
                    || !challenge.matchesVersion(version) || !challenge.sessionId().equals(scope.sessionId())
                    || !access.checkedAt().isBefore(challenge.expiresAt())
                    || challenge.expiresAt().isAfter(sessionExpiresAt) || sessionExpiresAt.isAfter(version.expiresAt())) {
                throw new SecurityException("Invalid independent decision evidence");
            }
        }

        @Override public String toString() { return "Verifier[redacted]"; }
    }

    enum Day { OPEN, CLOSED, UNRESOLVED }
    enum Timing { TIMELY, LATE, UNRESOLVED }

    /** Independently applied authority for this observation, never inferred from the correction decision. */
    record LateGrant(UUID applicationId, UUID schoolId, UUID slotId, Instant observedAt, InrAmount amount,
                     String reason) {
        public LateGrant {
            Objects.requireNonNull(applicationId);
            Objects.requireNonNull(schoolId);
            Objects.requireNonNull(slotId);
            Objects.requireNonNull(observedAt);
            Objects.requireNonNull(amount);
            ApprovalReason.requireValid(reason);
        }

        void require(BankCorrection change) {
            var candidate = change.candidate().observation();
            if (!applicationId.equals(change.lateAuthorityApplicationId())
                    || !schoolId.equals(change.destination().schoolId()) || !slotId.equals(change.destination().slotId())
                    || !observedAt.equals(candidate.observedAt()) || !amount.equals(candidate.amount())
                    || !reason.equals(change.reason())) {
                throw new SecurityException("Late authority does not cover the exact candidate");
            }
        }

        @Override public String toString() { return "LateGrant[redacted]"; }
    }

    /** A positive, currently live assignment frozen with the change. No transitive delegation. */
    record Delegation(UUID grantId, UUID schoolId, UUID changeId, UUID recorderPersonId, UUID requesterMembershipId,
                      UUID requesterPersonId, Set<UUID> accounts, Instant validFrom, Instant expiresAt) {
        public Delegation {
            Objects.requireNonNull(grantId);
            Objects.requireNonNull(schoolId);
            Objects.requireNonNull(changeId);
            Objects.requireNonNull(recorderPersonId);
            Objects.requireNonNull(requesterMembershipId);
            Objects.requireNonNull(requesterPersonId);
            accounts = Set.copyOf(accounts);
            if (!validFrom.isBefore(expiresAt)) throw new IllegalArgumentException("Invalid delegation interval");
        }

        void require(ApprovalVersion version, BankCorrection change, Instant now) {
            if (!schoolId.equals(version.schoolId()) || !changeId.equals(change.changeId())
                    || !recorderPersonId.equals(change.recorderPersonId())
                    || !requesterMembershipId.equals(version.requesterMembershipId())
                    || !requesterPersonId.equals(version.requesterPersonId())
                    || !accounts.contains(change.source().accountId()) || !accounts.contains(change.destination().accountId())
                    || change.candidate().submittedAt().isBefore(validFrom) || !now.isBefore(expiresAt)) {
                throw new SecurityException("Delegation outside its verified scope");
            }
        }

        @Override public String toString() { return "Delegation[redacted]"; }
    }

    /**
     * Rebuilt from current authorized owner rows. Include only APPLIED slot grants for the exact
     * coordinates. Late evidence must independently cover the candidate amount, actual time and reason.
     * A closed snapshot must belong to its account and day. Include gaps in report discovery.
     */
    record Facts(ApprovalVersion current, UUID reviewId, Set<CorrectionReservations.Hold> holds,
                 Set<UUID> slotApplications, Day day, Timing timing, UUID historicalGrantId,
                 Map<UUID, UUID> closingAccounts, Optional<LateGrant> lateGrant, Optional<Delegation> delegation,
                 Optional<BankCorrection.Revision> remainingSource, Optional<Instant> applyBefore) {
        public Facts {
            Objects.requireNonNull(current);
            Objects.requireNonNull(reviewId);
            holds = Set.copyOf(holds);
            slotApplications = Set.copyOf(slotApplications);
            Objects.requireNonNull(day);
            Objects.requireNonNull(timing);
            closingAccounts = Map.copyOf(closingAccounts);
            Objects.requireNonNull(lateGrant);
            Objects.requireNonNull(delegation);
            Objects.requireNonNull(remainingSource);
            Objects.requireNonNull(applyBefore);
        }

        void requireScope(ApprovalVersion frozen) {
            if (!current.schoolId().equals(frozen.schoolId()) || !current.requestId().equals(frozen.requestId())
                    || current.version() != frozen.version() || current.schema() != frozen.schema()
                    || !current.targetId().equals(frozen.targetId())) {
                throw new SecurityException("Unrelated correction evidence");
            }
        }

        void requireEligible(ApprovalVersion frozen, Instant now) {
            requireScope(frozen);
            var change = (BankCorrection) frozen.terms();
            if (!current.equals(frozen) || !slotApplications.contains(change.source().slotAuthorityApplicationId())
                    || !slotApplications.contains(change.destination().slotAuthorityApplicationId())) {
                throw new SecurityException("Missing current terms or applied slot authority");
            }
            if (day == Day.UNRESOLVED || (day == Day.CLOSED) != change.historical()
                    || !Objects.equals(historicalGrantId, change.historicalPermissionGrantId())
                    || timing == Timing.UNRESOLVED || (timing == Timing.LATE) != (change.lateAuthorityApplicationId() != null)
                    || (timing == Timing.LATE) != lateGrant.isPresent()) {
                throw new SecurityException("Missing exact historical or late authority");
            }
            lateGrant.ifPresent(grant -> grant.require(change));
            var snapshots = change.manifest().closings().stream().map(CorrectionManifest.Closing::snapshotId).toList();
            var affected = Set.copyOf(List.of(change.source().accountId(), change.destination().accountId()));
            if (!closingAccounts.keySet().equals(Set.copyOf(snapshots))
                    || (change.historical() && !affected.equals(Set.copyOf(closingAccounts.values())))) {
                throw new SecurityException("Missing affected account snapshot");
            }
            boolean move = !change.source().slotId().equals(change.destination().slotId());
            if (!Objects.equals(remainingSource.orElse(null), move ? change.sourceSelectionAfter() : null)) {
                throw new SecurityException("Unconfirmed source disposition");
            }
            boolean delegated = !change.recorderPersonId().equals(frozen.requesterPersonId());
            if (delegated != delegation.isPresent()) throw new SecurityException("Delegation binding mismatch");
            delegation.ifPresent(grant -> grant.require(frozen, change, now));
        }

        @Override public String toString() { return "Facts[redacted]"; }
    }

    /**
     * Establish scope first, acquire all required locks and return the database time after the wait.
     * Require action-specific permissions, contact and mandate, policy (including any overdraft) and
     * verified scope. A lost reservation must be reported in facts rather than silently reacquired.
     * WITHDRAW requires a confirmed authoritative invalidation. RECONCILE requires recovery authority.
     * For receipt access independently authenticate the same principal and protected session binding.
     */
    Access authorize(Command command);

    /** Rediscover the full set under this command's authorized transaction and locks. */
    default Facts facts(Access access) {
        throw new SecurityException("Authoritative correction data unavailable");
    }

    /**
     * ISSUE requires a fresh verified session. DECIDE additionally verifies the locked latest challenge,
     * action, generation, attempt budget and proof. Consume the proof and session with the decision commit.
     */
    default Verifier verify(Command command) {
        throw new SecurityException("Independent verifier unavailable");
    }

    /** Re-resolve the decision's signatory and both identity links at use, without reusing consumed proof. */
    default Independence recheckDecision(Access access) {
        throw new SecurityException("Current decision authority unavailable");
    }

    static CorrectionAuthority unavailable() {
        return command -> { throw new SecurityException("Correction authority unavailable"); };
    }
}
