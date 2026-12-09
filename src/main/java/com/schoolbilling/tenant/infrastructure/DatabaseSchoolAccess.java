package com.schoolbilling.tenant.infrastructure;

import com.schoolbilling.tenant.SchoolAccess;
import java.util.UUID;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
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

    public <T> T read(UUID subject, UUID selection, Function<Membership,T> operation) {
        return execute(subject, selection, operation, true);
    }

    public <T> T write(UUID subject, UUID selection, Function<Membership,T> operation) {
        return execute(subject, selection, operation, false);
    }

    private <T> T execute(UUID subject, UUID selection, Function<Membership,T> operation, boolean readOnly) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("School access requires a fresh transaction");
        }
        TransactionTemplate tx = new TransactionTemplate(manager);
        tx.setReadOnly(readOnly);
        return tx.execute(status -> {
            jdbc.sql("""
                    SELECT set_config('app.subject', ?, true),
                           set_config('app.request_school', ?, true)
                    """).param(subject.toString()).param(selection.toString()).query().singleRow();
            var member = jdbc.sql("""
                    SELECT m.school_id, m.id, m.role
                    FROM finance.school_memberships m
                    JOIN finance.schools s ON s.id=m.school_id
                    JOIN finance.app_users u ON u.id=m.user_id
                    WHERE m.school_id=? AND u.auth_subject=? AND m.status='ACTIVE'
                      AND s.status='ACTIVE' AND u.status='ACTIVE' AND m.role='ACCOUNTANT'
                    """).param(selection).param(subject)
                    .query((rs,i) -> new Membership(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getString(3)))
                    .optional().orElseThrow(() -> {
                        log.info("School membership denied");
                        return new AccessDeniedException("School access denied");
                    });
            log.info("School membership verified");
            jdbc.sql("SELECT set_config('app.school_id', ?, true)").param(member.schoolId().toString())
                    .query(String.class).single();
            return operation.apply(member);
        });
    }
}
