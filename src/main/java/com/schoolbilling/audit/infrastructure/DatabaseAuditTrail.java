package com.schoolbilling.audit.infrastructure;

import com.schoolbilling.audit.AuditTrail;
import com.schoolbilling.tenant.SchoolAccess.Membership;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
class DatabaseAuditTrail implements AuditTrail {
    private final JdbcClient jdbc;
    DatabaseAuditTrail(JdbcClient jdbc) { this.jdbc = jdbc; }

    @Transactional(propagation = Propagation.MANDATORY)
    public void settingsChanged(Membership actor, UUID settingsId, UUID correlationId) {
        jdbc.sql("""
                INSERT INTO finance.audit_logs(school_id,membership_id,action,entity_id,correlation_id)
                VALUES (?,?,'SETTINGS_UPDATED',?,?)
                """).param(actor.schoolId()).param(actor.membershipId()).param(settingsId).param(correlationId).update();
    }
}
