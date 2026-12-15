package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.approvalnotification.application.approval.ApprovalRepository;
import com.schoolbilling.tenant.SchoolAccess.Membership;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;

import static com.schoolbilling.approvalnotification.application.approval.ApprovalRepository.Outcome.*;
import static com.schoolbilling.approvalnotification.domain.approval.ApprovalRequest.Status;

/** Serial specification shared by synthetic school transactions. No database or credential checks. */
final class ReferenceApprovalRepository implements ApprovalRepository {
    private record Key(UUID school, UUID principal, String operation, UUID retryId) {}

    static final class Database {
        private final Map<UUID, ApprovalRequest> requests = new HashMap<>();
        private final Map<Key, List<?>> receipts = new HashMap<>();
        private final Map<UUID, ChallengeBinding> challenges = new HashMap<>();
        private final Map<UUID, UUID> latestBySession = new HashMap<>();
    }

    private static final Comparator<Cursor> ORDER = Comparator.comparing(Cursor::createdAt)
            .thenComparing(cursor -> cursor.requestId().toString());

    private final Database db;
    private final UUID school;
    private final Supplier<Instant> clock;

    ReferenceApprovalRepository(Database db, UUID authorizedSchool, Supplier<Instant> clock) {
        this.db = db;
        school = Objects.requireNonNull(authorizedSchool);
        this.clock = clock;
    }

    private Optional<ApprovalRequest> lookup(UUID schoolId, UUID requestId) {
        if (!school.equals(schoolId)) return Optional.empty();
        return Optional.ofNullable(db.requests.get(requestId)).filter(r -> school.equals(r.version().schoolId()));
    }

    private Snapshot snapshot(ApprovalRequest request) {
        var decision = request.decision();
        return new Snapshot(request.version(), request.versions().getFirst().createdAt(), request.status(),
                decision.map(ApprovalRequest.Decision::id), decision.map(ApprovalRequest.Decision::decidedAt),
                request.applicationStatus(), request.resultId(), request.lastTransitionAt());
    }

    @Override public Optional<Snapshot> find(UUID schoolId, UUID requestId) {
        synchronized (db) {
            return lookup(schoolId, requestId).map(this::snapshot);
        }
    }

    @Override public Optional<ApprovalVersion> version(Revision revision) {
        synchronized (db) {
            return lookup(revision.schoolId(), revision.requestId()).stream()
                    .flatMap(r -> r.versions().stream()).filter(v -> v.version() == revision.number()).findFirst();
        }
    }

    @Override public List<Snapshot> pending(UUID schoolId, Optional<Cursor> after, int limit) {
        if (limit < 1 || limit > 100) throw new IllegalArgumentException("Invalid page size");
        if (!school.equals(schoolId) || after.filter(c -> !school.equals(c.schoolId())).isPresent()) {
            return List.of();
        }
        synchronized (db) {
            var now = clock.get();
            return db.requests.values().stream()
                    .filter(r -> school.equals(r.version().schoolId()) && r.status() == Status.PENDING)
                    .filter(r -> now.isBefore(r.version().expiresAt())).map(this::snapshot)
                    .filter(row -> after.isEmpty() || ORDER.compare(row.cursor(), after.get()) > 0)
                    .sorted(Comparator.comparing(Snapshot::cursor, ORDER)).limit(limit).toList();
        }
    }

    private Outcome write(UUID schoolId, UUID principal, String operation, CommandIds ids,
                          List<?> intent, Supplier<Outcome> change) {
        if (!school.equals(schoolId)) return NOT_FOUND;
        var key = new Key(school, Objects.requireNonNull(principal), operation, ids.idempotencyKey());
        synchronized (db) {
            var prior = db.receipts.get(key);
            if (prior != null) return prior.equals(intent) ? REPLAY : CONFLICT;
            var result = change.get();
            if (result == SUCCESS) db.receipts.put(key, intent);
            return result;
        }
    }

    private Outcome transition(Runnable rule) {
        try {
            rule.run();
            return SUCCESS;
        } catch (IllegalArgumentException invalid) {
            return DENIED;
        } catch (IllegalStateException conflict) {
            return CONFLICT;
        }
    }

    @Override public Outcome create(Membership actor, ApprovalVersion first, CommandIds ids) {
        if (!school.equals(first.schoolId())) return NOT_FOUND;
        if (!first.requesterMembershipId().equals(actor.membershipId())) return DENIED;
        return write(actor.schoolId(), actor.membershipId(), "create", ids, List.of(first), () -> {
            var now = clock.get();
            if (now.isBefore(first.createdAt())) return DENIED;
            if (!now.isBefore(first.expiresAt())) return EXPIRED;
            if (db.requests.containsKey(first.requestId())) return CONFLICT;
            return transition(() -> db.requests.put(first.requestId(), ApprovalRequest.create(first, ids)));
        });
    }

    private interface PendingChange {
        Outcome perform(ApprovalRequest request, Instant now);
    }

    private Outcome pendingChange(Revision expected, PendingChange change) {
        var request = lookup(expected.schoolId(), expected.requestId()).orElse(null);
        if (request == null) return NOT_FOUND;
        if (request.version().version() != expected.number()) return STALE_VERSION;
        if (request.status() == Status.EXPIRED) return EXPIRED;
        if (request.status() != Status.PENDING) return CONFLICT;
        var now = clock.get();
        if (!now.isBefore(request.version().expiresAt())) return EXPIRED;
        return change.perform(request, now);
    }

    @Override public Outcome supersede(Membership actor, Revision expected, ApprovalVersion next, CommandIds ids) {
        if (!school.equals(expected.schoolId()) || !school.equals(next.schoolId())) return NOT_FOUND;
        return write(actor.schoolId(), actor.membershipId(), "supersede", ids, List.of(expected, next),
                () -> pendingChange(expected, (request, now) -> {
                    if (!request.version().requesterMembershipId().equals(actor.membershipId())) return DENIED;
                    return transition(() -> request.supersede(next, now));
                }));
    }

    @Override public Outcome cancel(Membership actor, Revision expected, String reason, CommandIds ids) {
        if (!school.equals(expected.schoolId())) return NOT_FOUND;
        return write(actor.schoolId(), actor.membershipId(), "cancel", ids, List.of(expected, reason),
                () -> pendingChange(expected, (request, now) -> transition(
                        () -> request.cancel(actor.membershipId(), expected.number(), reason, now))));
    }

    @Override public Outcome expire(Revision expected, UUID correlationId) {
        Objects.requireNonNull(correlationId);
        synchronized (db) {
            var request = lookup(expected.schoolId(), expected.requestId()).orElse(null);
            if (request == null) return NOT_FOUND;
            if (request.version().version() != expected.number()) return STALE_VERSION;
            if (request.status() == Status.EXPIRED) return REPLAY;
            return transition(() -> request.expire(clock.get()));
        }
    }

    @Override public Outcome issue(DecisionScope scope, Revision expected, ChallengeBinding binding, CommandIds ids) {
        if (!school.equals(binding.schoolId()) || !school.equals(expected.schoolId())) return NOT_FOUND;
        return write(scope.schoolId(), scope.personId(), "issue", ids, List.of(scope, expected, binding),
                () -> pendingChange(expected, (request, now) -> {
                    if (!now.isBefore(binding.expiresAt())) return EXPIRED;
                    var valid = transition(() -> binding.requireEligible(request.version(), binding.action(), scope, now));
                    if (valid != SUCCESS) return valid;
                    if (db.challenges.containsKey(binding.challengeId())) return CONFLICT;
                    var previous = db.challenges.get(db.latestBySession.get(binding.sessionId()));
                    if (previous != null && !previous.digest().equals(binding.digest())) return DENIED;
                    db.challenges.put(binding.challengeId(), binding);
                    db.latestBySession.put(binding.sessionId(), binding.challengeId());
                    return SUCCESS;
                }));
    }

    @Override public Outcome decide(DecisionScope scope, ApprovalVersion current, Choice choice, CommandIds ids) {
        if (!school.equals(current.schoolId())) return NOT_FOUND;
        return write(scope.schoolId(), scope.personId(), "decide", ids, List.of(scope, current, choice),
                () -> pendingChange(Revision.of(current), (request, now) -> {
                    if (!current.equals(request.version())) return INVALIDATED;
                    var binding = db.challenges.get(choice.challengeId());
                    if (binding == null || !school.equals(binding.schoolId())
                            || !choice.challengeId().equals(db.latestBySession.get(scope.sessionId()))) return DENIED;
                    if (!now.isBefore(binding.expiresAt())) return EXPIRED;
                    if (db.requests.values().stream().anyMatch(r -> r.decision()
                            .map(d -> d.id().equals(choice.decisionId())).orElse(false))) return CONFLICT;
                    // The decision retains the used challenge. Terminal state fences all sessions,
                    // and their bindings stay reserved so no session can migrate to another version.
                    return transition(() -> request.decide(choice.decisionId(), choice.action(), scope,
                            binding, choice.reason(), ids, now));
                }));
    }

    private Outcome application(Application app, CommandIds ids, String operation, List<?> intent,
                                Function<ApprovalRequest, Outcome> change) {
        var expected = app.revision();
        return write(expected.schoolId(), app.principalId(), operation, ids, intent, () -> {
            var request = lookup(expected.schoolId(), expected.requestId()).orElse(null);
            if (request == null) return NOT_FOUND;
            if (request.version().version() != expected.number()) return STALE_VERSION;
            if (request.status() == Status.EXPIRED) return EXPIRED;
            if (request.status() != Status.APPROVED) return CONFLICT;
            if (!request.decision().orElseThrow().id().equals(app.decisionId())) return DENIED;
            return switch (request.applicationStatus().orElseThrow()) {
                case APPLIED -> ALREADY_CONSUMED;
                case STALE -> INVALIDATED;
                case FAILED -> CONFLICT;
                case PENDING -> change.apply(request);
            };
        });
    }

    @Override public Outcome invalidate(Application app, ApprovalVersion current, CommandIds ids) {
        if (!school.equals(current.schoolId())) return NOT_FOUND;
        return application(app, ids, "invalidate", List.of(app, current),
                r -> transition(() -> r.recordStale(app.decisionId(), current, clock.get())));
    }

    @Override public Outcome fail(Application app, ApprovalVersion current, CommandIds ids) {
        if (!school.equals(current.schoolId())) return NOT_FOUND;
        return application(app, ids, "fail", List.of(app, current),
                r -> transition(() -> r.recordFailure(app.decisionId(), current, false, clock.get())));
    }

    @Override public Outcome consume(Application app, CommandIds ids, TargetOperation operation) {
        return application(app, ids, "consume", List.of(app), request -> {
            var approved = request.version();
            var target = operation.lockAndRead(approved);
            var now = clock.get();
            if (!school.equals(target.current().schoolId())) return NOT_FOUND;
            if (!approved.equals(target.current())) {
                var stale = transition(() -> request.recordStale(app.decisionId(), target.current(), now));
                return stale == SUCCESS ? INVALIDATED : stale;
            }
            if (target.expiredAt(now)) return EXPIRED;
            var result = operation.apply(approved);
            request.recordApplied(app.decisionId(), approved, result, now);
            return SUCCESS;
        });
    }
}
