package com.schoolbilling.tenant.infrastructure;

import com.schoolbilling.tenant.SchoolAccess;
import com.schoolbilling.tenant.Permission;
import java.util.UUID;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class DatabaseSchoolAccess implements SchoolAccess {
    private static final Logger log = LoggerFactory.getLogger(DatabaseSchoolAccess.class);
    private final PlatformTransactionManager manager;
    private final JdbcClient jdbc;

    DatabaseSchoolAccess(PlatformTransactionManager manager, JdbcClient jdbc) {
        this.manager = manager;
        this.jdbc = jdbc;
    }

    private final class ResolvedAccount implements Accountant, AutoCloseable {
        private final UUID user;
        private final AccountStatus status;
        private final Membership membership;
        private final Thread thread = Thread.currentThread();
        // Suspended along with the owning transaction, including during REQUIRES_NEW.
        private final TransactionSynchronization scope = new TransactionSynchronization() {};
        private boolean closed;

        private ResolvedAccount(UUID user, AccountStatus status, Membership membership) {
            this.user = user;
            this.status = status;
            this.membership = membership;
        }

        @Override public UUID userId() { return user; }
        @Override public AccountStatus status() { return status; }
        @Override public Membership membership() { return membership; }
        @Override public Role role() { return Role.valueOf(membership.role()); }
        @Override public void close() { closed = true; }
        @Override public String toString() { return "ResolvedAccount[redacted]"; }

        @Override public Decision decide(Permission permission) {
            if (Thread.currentThread() != thread || closed || !TransactionSynchronizationManager.isActualTransactionActive()
                    || !TransactionSynchronizationManager.isSynchronizationActive()
                    || !TransactionSynchronizationManager.getSynchronizations().contains(scope)
                    || permission == null || status != AccountStatus.ACTIVE || role() != Role.ACCOUNTANT) {
                return Decision.DENIED;
            }
            if (permission.boundary() != Permission.Boundary.LIVE_LOOKUP) return Decision.UNAVAILABLE;
            // The RLS predicate rechecks the current subject, membership and school on each statement.
            var granted = jdbc.sql("""
                    SELECT EXISTS (SELECT FROM finance.membership_permissions
                        WHERE school_id=? AND membership_id=? AND permission=?)
                    """).param(membership.schoolId()).param(membership.membershipId()).param(permission.name())
                    .query(Boolean.class).single();
            return Boolean.TRUE.equals(granted) ? Decision.GRANTED : Decision.DENIED;
        }
    }

    public <T> T readAsAccountant(UUID subject, UUID selection, Function<Accountant,T> operation) {
        return execute(subject, selection, operation, true);
    }

    public <T> T writeAsAccountant(UUID subject, UUID selection, Function<Accountant,T> operation) {
        return execute(subject, selection, operation, false);
    }

    private <T> T execute(UUID subject, UUID selection, Function<Accountant,T> operation, boolean readOnly) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("School access requires a fresh transaction");
        }
        TransactionTemplate tx = new TransactionTemplate(manager);
        tx.setReadOnly(readOnly);
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        return tx.execute(status -> {
            // Never resume an ambient session identity from a previous pool borrower.
            var bound = jdbc.sql("""
                    SELECT set_config('app.subject', ?, true),
                           set_config('app.request_school', ?, true)
                    WHERE nullif(current_setting('app.subject', true),'') IS NULL
                      AND nullif(current_setting('app.request_school', true),'') IS NULL
                      AND nullif(current_setting('app.school_id', true),'') IS NULL
                      AND nullif(current_setting('app.operator_id', true),'') IS NULL
                    """).param(subject.toString()).param(selection.toString()).query((rs, i) -> true).optional();
            if (bound.isEmpty()) throw new IllegalStateException("Unexpected database session context");
            var actor = jdbc.sql("""
                    SELECT m.school_id, m.id, m.role, u.id, u.status
                    FROM finance.school_memberships m
                    JOIN finance.schools s ON s.id=m.school_id
                    JOIN finance.app_users u ON u.id=m.user_id
                    WHERE m.school_id=? AND u.auth_subject=? AND m.status='ACTIVE'
                      AND s.status='ACTIVE' AND u.status='ACTIVE' AND m.role='ACCOUNTANT'
                    """).param(selection).param(subject)
                    .query((rs,i) -> new ResolvedAccount(rs.getObject(4,UUID.class),
                            AccountStatus.valueOf(rs.getString(5)),
                            new Membership(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getString(3))))
                    .optional().orElseThrow(() -> {
                        log.info("School membership denied");
                        return new AccessDeniedException("School access denied");
                    });
            log.info("School membership verified");
            jdbc.sql("SELECT set_config('app.school_id', ?, true)").param(actor.membership().schoolId().toString())
                    .query(String.class).single();
            try (actor) {
                TransactionSynchronizationManager.registerSynchronization(actor.scope);
                return operation.apply(actor);
            }
        });
    }
}
