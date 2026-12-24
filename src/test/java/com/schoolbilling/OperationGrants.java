package com.schoolbilling;

import com.schoolbilling.tenant.Permission;
import java.sql.SQLException;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Only for a migrated LocalFoundation container. Exercise V4/V5 with synthetic principals. */
final class OperationGrants {
    private final LocalFoundation local;
    private final UUID operator;
    private final UUID reviewer;

    OperationGrants(LocalFoundation local) throws SQLException {
        this.local = local;
        reviewer = operator(UUID.randomUUID());
        UUID subject = UUID.randomUUID();
        operator = operator(subject);
        link(subject);
    }

    private UUID operator(UUID subject) throws SQLException {
        UUID user = UUID.randomUUID(), id = UUID.randomUUID();
        local.admin("INSERT INTO finance.app_users(id,auth_subject,status) VALUES (?,?,'ACTIVE')",
                user, subject);
        local.admin("INSERT INTO finance.platform_operators(id,user_id,capability,status) VALUES (?,?,'ONBOARD','ACTIVE')",
                id, user);
        return id;
    }

    private void link(UUID subject) throws SQLException {
        local.admin("""
                INSERT INTO finance.actor_identities(user_id,identity_hmac,assurance,verified_at,reviewed_by)
                SELECT id,sha256(convert_to(id::text,'UTF8')),'TRUSTED_REGISTRATION',now(),?
                FROM finance.app_users WHERE auth_subject=?
                ON CONFLICT (user_id) DO NOTHING
                """, reviewer, subject);
    }

    UUID member(UUID... schools) throws SQLException {
        UUID subject = UUID.randomUUID(), user = UUID.randomUUID();
        local.admin("INSERT INTO finance.app_users(id,auth_subject,status) VALUES (?,?,'ACTIVE')", user, subject);
        for (UUID school : schools) {
            local.admin("""
                    INSERT INTO finance.school_memberships(school_id,user_id,role,status)
                    VALUES (?,?,'ACCOUNTANT','ACTIVE')
                    """, school, user);
        }
        return subject;
    }

    void grant(UUID subject, UUID school, Permission... permissions) throws SQLException {
        link(subject);
        for (var permission : permissions) {
            assertEquals(1, change(school, """
                    INSERT INTO finance.membership_permissions(school_id,membership_id,permission,granted_by)
                    SELECT m.school_id,m.id,?,? FROM finance.school_memberships m
                    JOIN finance.app_users u ON u.id=m.user_id WHERE m.school_id=? AND u.auth_subject=?
                    """, permission.name(), operator, school, subject));
        }
    }

    void revoke(UUID subject, UUID school, Permission permission) throws SQLException {
        try (var c = local.bootstrap()) {
            c.setAutoCommit(false);
            revokeInTransaction(c, subject, school, permission);
            c.commit();
        }
    }

    void revokeInTransaction(java.sql.Connection c, UUID subject, UUID school, Permission permission) throws SQLException {
        assertEquals(1, changeInTransaction(c, school, """
                UPDATE finance.membership_permissions p SET revoked_at=statement_timestamp()
                FROM finance.school_memberships m JOIN finance.app_users u ON u.id=m.user_id
                WHERE (p.school_id,p.membership_id)=(m.school_id,m.id) AND p.school_id=? AND u.auth_subject=?
                  AND p.permission=? AND p.revoked_at IS NULL
                """, school, subject, permission.name()));
    }

    void retire(UUID school) throws SQLException {
        change(school, """
                UPDATE finance.membership_permissions SET revoked_at=statement_timestamp()
                WHERE school_id=? AND granted_by=? AND revoked_at IS NULL
                """, school, operator);
    }

    private int change(UUID school, String sql, Object... values) throws SQLException {
        try (var c = local.bootstrap()) {
            c.setAutoCommit(false);
            int rows = changeInTransaction(c, school, sql, values);
            c.commit();
            return rows;
        }
    }

    private int changeInTransaction(java.sql.Connection c, UUID school, String sql, Object... values) throws SQLException {
        try (var context = c.prepareStatement("SELECT set_config('app.school_id',?,true), set_config('app.operator_id',?,true)");
             var command = c.prepareStatement(sql)) {
            context.setString(1, school.toString());
            context.setString(2, operator.toString());
            context.execute();
            for (int i = 0; i < values.length; i++) command.setObject(i + 1, values[i]);
            return command.executeUpdate();
        }
    }
}
