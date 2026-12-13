package com.schoolbilling.auth;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.UUID;

/**
 * Restricted verifier prerequisite. No runtime grant or application endpoint.
 * The caller must establish verified school scope and lock the frozen request and authority.
 * A comparison can veto a decision. It cannot authorize one.
 */
public enum PersonComparison {
    SAME_PERSON, DIFFERENT_PERSON, UNRESOLVED;

    public static PersonComparison compare(Connection transaction, UUID school, UUID membership,
                                            UUID requesterLink, UUID correspondentVersion) throws SQLException {
        if (transaction.getAutoCommit()) throw new IllegalStateException("Verifier transaction required");
        // Both proofs must use one trusted registration scheme and key epoch.
        try (var query = transaction.prepareStatement("""
                SELECT a.identity_hmac = c.identity_hmac
                FROM finance.school_memberships m
                JOIN finance.schools s ON s.id=m.school_id
                JOIN finance.app_users u ON u.id=m.user_id
                JOIN finance.actor_identities a ON a.user_id=u.id
                JOIN finance.management_contacts c ON c.school_id=m.school_id
                WHERE m.school_id=? AND m.id=? AND a.id=? AND c.id=?
                  AND m.school_id=nullif(current_setting('app.school_id',true),'')::uuid
                  AND m.role='ACCOUNTANT' AND m.status='ACTIVE' AND u.status='ACTIVE' AND s.status='ACTIVE'
                  AND a.assurance='TRUSTED_REGISTRATION' AND a.verified_at <= statement_timestamp()
                  AND c.kind='CORRESPONDENT' AND c.status='ACTIVE' AND c.verified_at <= statement_timestamp()
                """)) {
            query.setObject(1, school);
            query.setObject(2, membership);
            query.setObject(3, requesterLink);
            query.setObject(4, correspondentVersion);
            try (var result = query.executeQuery()) {
                if (!result.next()) return UNRESOLVED;
                boolean same = result.getBoolean(1);
                if (result.wasNull() || result.next()) return UNRESOLVED;
                return same ? SAME_PERSON : DIFFERENT_PERSON;
            }
        }
    }
}
