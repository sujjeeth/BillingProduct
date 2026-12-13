package com.schoolbilling;

import com.schoolbilling.auth.PersonComparison;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static com.schoolbilling.LocalFoundation.*;
import static com.schoolbilling.auth.PersonComparison.*;
import static org.junit.jupiter.api.Assertions.*;

class IdentityIT {
    private static LocalFoundation local;
    private static final UUID ONBOARD = id(601), VERIFY = id(602);
    private static final String CREATE_USER = "INSERT INTO finance.app_users(id,auth_subject,status) VALUES (?,?,'ACTIVE')";
    private static final String LINK = """
            INSERT INTO finance.actor_identities(id,user_id,identity_hmac,assurance,verified_at,reviewed_by)
            VALUES (?,?,?, 'TRUSTED_REGISTRATION',now(),?)
            """;
    private Connection db;
    private UUID membership;

    @BeforeAll static void start() throws Exception {
        local = new LocalFoundation();
        assertEquals(6,local.initialMigrations);
        for (int i=0;i<2;i++) {
            local.admin(CREATE_USER,id(501+i),id(511+i));
            local.admin("INSERT INTO finance.platform_operators(id,user_id,capability,status) VALUES (?,?,?,'ACTIVE')",
                    id(601+i),id(501+i),i==0 ? "ONBOARD" : "VERIFY_CONTACT");
        }
    }

    @AfterAll static void close() { if (local!=null) local.close(); }

    @BeforeEach void begin() throws SQLException {
        db=local.bootstrap();
        db.setAutoCommit(false);
        membership=UUID.fromString(value("SELECT id FROM finance.school_memberships WHERE user_id=?",id(201)));
    }

    @AfterEach void end() throws SQLException {
        if (db!=null) try (var connection=db) { connection.rollback(); }
    }

    private String value(String sql,Object... params) throws SQLException {
        try (var query=db.prepareStatement(sql)) {
            for (int i=0;i<params.length;i++) query.setObject(i+1,params[i]);
            try (var result=query.executeQuery()) {
                assertTrue(result.next());
                String value=result.getString(1);
                assertFalse(result.next());
                return value;
            }
        }
    }

    private void write(String sql,Object... params) throws SQLException {
        try (var command=db.prepareStatement(sql)) {
            for (int i=0;i<params.length;i++) command.setObject(i+1,params[i]);
            assertEquals(1,command.executeUpdate());
        }
    }

    private void reject(String state,String sql,Object... params) throws SQLException {
        var save=db.setSavepoint();
        try {
            assertEquals(state,assertThrows(SQLException.class,() -> write(sql,params)).getSQLState());
        } finally { db.rollback(save); }
    }

    private static byte[] proof(int code) {
        byte[] synthetic=new byte[32];
        synthetic[0]=(byte)code;
        return synthetic;
    }

    private UUID pending(String kind,UUID person,int version,int proofCode) throws SQLException {
        UUID contact=UUID.randomUUID();
        write("""
                INSERT INTO finance.management_contacts(id,school_id,person_key,kind,version_no,identity_hmac,status)
                VALUES (?,?,?,?,?,?,'PENDING')
                """,contact,SCHOOL_A,person,kind,version,proof(proofCode));
        return contact;
    }

    private static final String ACTIVATE = """
            UPDATE finance.management_contacts SET status='ACTIVE',verified_at=now(),verified_by=? WHERE id=?
            """;

    private PersonComparison compare(UUID link, UUID contact) throws SQLException {
        return PersonComparison.compare(db,SCHOOL_A,membership,link,contact);
    }

    @Test void samePersonAcrossAccountsCannotEstablishIndependence() throws Exception {
        UUID other=UUID.randomUUID();
        write("INSERT INTO finance.school_memberships(id,school_id,user_id,role,status) VALUES (?,?,?,'ACCOUNTANT','ACTIVE')",
                other,SCHOOL_A,id(202));
        write(LINK,id(701),id(201),proof(1),ONBOARD);
        write(LINK,id(702),id(202),proof(1),ONBOARD);
        UUID contact=pending("CORRESPONDENT",id(801),1,1);
        write(ACTIVATE,VERIFY,contact);
        assertEquals(UNRESOLVED,compare(id(701),contact));
        value("SELECT set_config('app.school_id',?,true)",SCHOOL_A.toString());
        assertEquals(SAME_PERSON,compare(id(701),contact));
        assertEquals(SAME_PERSON,PersonComparison.compare(db,SCHOOL_A,other,id(702),contact));
        assertEquals(UNRESOLVED,compare(id(702),contact));
        assertEquals(UNRESOLVED,PersonComparison.compare(db,SCHOOL_B,other,id(702),contact));
        write("UPDATE finance.app_users SET status='INACTIVE' WHERE id=?",id(201));
        assertEquals(UNRESOLVED,compare(id(701),contact));
    }

    @Test void ambiguousUnverifiedAndRetiredContactsCannotEstablishIndependence() throws Exception {
        value("SELECT set_config('app.school_id',?,true)",SCHOOL_A.toString());
        UUID contact=pending("CORRESPONDENT",id(801),1,2);
        write(ACTIVATE,VERIFY,contact);
        assertEquals(UNRESOLVED,compare(id(701),contact));
        write(LINK,id(701),id(201),proof(1),ONBOARD);
        assertEquals(DIFFERENT_PERSON,compare(id(701),contact));
        UUID replacement=pending("CORRESPONDENT",id(802),1,3);
        assertEquals(UNRESOLVED,compare(id(701),replacement));
        reject("23505",ACTIVATE,VERIFY,replacement);
        write("UPDATE finance.management_contacts SET status='SUPERSEDED' WHERE id=?",contact);
        write(ACTIVATE,VERIFY,replacement);
        assertEquals(UNRESOLVED,compare(id(701),contact));
        assertEquals(DIFFERENT_PERSON,compare(id(701),replacement));
        reject("23514",ACTIVATE,VERIFY,contact);
        write("UPDATE finance.school_memberships SET status='INACTIVE' WHERE id=?",membership);
        assertEquals(UNRESOLVED,compare(id(701),replacement));
    }

    @Test void principalReplacementRetainsHistoryAndNeverGrantsDecisionAuthority() throws Exception {
        value("SELECT set_config('app.school_id',?,true)",SCHOOL_A.toString());
        write(LINK,id(701),id(201),proof(1),ONBOARD);
        UUID old=pending("PRINCIPAL",id(801),1,2);
        reject("23514",ACTIVATE,ONBOARD,old);
        write(ACTIVATE,VERIFY,old);
        assertEquals(UNRESOLVED,compare(id(701),old));
        write("UPDATE finance.management_contacts SET status='REVOKED' WHERE id=?",old);
        UUID successor=pending("PRINCIPAL",id(802),1,3);
        write(ACTIVATE,VERIFY,successor);
        assertEquals("REVOKED",value("SELECT status FROM finance.management_contacts WHERE id=?",old));
        assertEquals(UNRESOLVED,compare(id(701),successor));
        reject("23514","DELETE FROM finance.management_contacts WHERE id=?",old);
        reject("23514","UPDATE finance.management_contacts SET person_key=? WHERE id=?",id(900),successor);
    }

    @Test void immutableLinksRequireTrustedReviewerAndValidProof() throws Exception {
        reject("23505",CREATE_USER,id(555),SUBJECT_A);
        reject("23514",LINK,id(701),id(201),new byte[31],ONBOARD);
        reject("23514",LINK,id(701),id(201),proof(1),VERIFY);
        reject("23514",LINK,id(701),id(501),proof(1),ONBOARD);
        write(LINK,id(701),id(201),proof(1),ONBOARD);
        reject("23505",LINK,id(702),id(201),proof(2),ONBOARD);
        reject("23514","UPDATE finance.actor_identities SET identity_hmac=? WHERE id=?",proof(3),id(701));
        reject("23514","UPDATE finance.app_users SET auth_subject=? WHERE id=?",id(567),id(201));
        reject("23514","UPDATE finance.school_memberships SET user_id=? WHERE id=?",id(202),membership);
        reject("23514","DELETE FROM finance.actor_identities WHERE id=?",id(701));
        write("UPDATE finance.platform_operators SET status='REVOKED' WHERE id=?",ONBOARD);
        reject("23514",LINK,id(702),id(202),proof(2),ONBOARD);
        reject("23514","UPDATE finance.platform_operators SET status='ACTIVE' WHERE id=?",ONBOARD);
    }

    @Test void schoolQualifiedEventsPreserveHistoricalActorAfterDeparture() throws Exception {
        String event = """
                INSERT INTO finance.membership_events(school_id,membership_id,by_operator_id,change_code,after_digest)
                VALUES (?,?,?,'DEACTIVATED',?)
                """;
        reject("23503",event,SCHOOL_B,membership,ONBOARD,proof(5));
        reject("23514",event,SCHOOL_A,membership,VERIFY,proof(5));
        write("INSERT INTO finance.audit_logs(school_id,membership_id,action,entity_id,correlation_id) "
                + "VALUES (?,?,'BEFORE_DEPARTURE',?,?)",SCHOOL_A,membership,id(201),UUID.randomUUID());
        write("UPDATE finance.school_memberships SET status='INACTIVE' WHERE id=?",membership);
        write(event,SCHOOL_A,membership,ONBOARD,proof(5));
        write("UPDATE finance.app_users SET status='INACTIVE' WHERE id=?",id(201));
        assertEquals(id(201).toString(),value("""
                SELECT m.user_id FROM finance.membership_events e
                JOIN finance.school_memberships m ON (m.school_id,m.id)=(e.school_id,e.membership_id)
                JOIN finance.audit_logs a ON (a.school_id,a.membership_id)=(m.school_id,m.id)
                WHERE e.by_operator_id=? AND a.action='BEFORE_DEPARTURE' AND m.status='INACTIVE'
                """,ONBOARD));
        reject("23514","DELETE FROM finance.membership_events WHERE membership_id=?",membership);
        reject("23514","DELETE FROM finance.school_memberships WHERE id=?",membership);
        reject("23514","DELETE FROM finance.app_users WHERE id=?",id(201));
        reject("23514","DELETE FROM finance.platform_operators WHERE id=?",ONBOARD);
    }

    @Test void runtimeCannotReadOrAdministerProtectedIdentities() throws Exception {
        try (var runtime=DriverManager.getConnection(local.db.getJdbcUrl(),"finance_runtime",local.runtimePassword);
             var sql=runtime.createStatement()) {
            for (String table : List.of("platform_operators","actor_identities","management_contacts","membership_events")) {
                for (String action : List.of("SELECT * FROM finance."+table,"DELETE FROM finance."+table,
                        "UPDATE finance."+table+" SET id=gen_random_uuid()",
                        "INSERT INTO finance."+table+" DEFAULT VALUES","TRUNCATE finance."+table,
                        "ALTER TABLE finance."+table+" DISABLE ROW LEVEL SECURITY")) {
                    assertEquals("42501",assertThrows(SQLException.class,() -> sql.execute(action)).getSQLState());
                }
            }
            for (String action : List.of("UPDATE finance.app_users SET status='ACTIVE'",
                    "UPDATE finance.school_memberships SET user_id=gen_random_uuid()")) {
                assertEquals("42501",assertThrows(SQLException.class,() -> sql.execute(action)).getSQLState());
            }
            runtime.setAutoCommit(false);
            assertEquals("42501",assertThrows(SQLException.class,
                    () -> PersonComparison.compare(runtime,SCHOOL_A,membership,id(701),id(801))).getSQLState());
            runtime.rollback();
        }
    }

    @Test void unresolvedAssuranceAndAccidentalGrantsFailClosed() throws Exception {
        value("SELECT set_config('app.school_id',?,true)",SCHOOL_A.toString());
        write(LINK.replace("TRUSTED_REGISTRATION","UNRECOGNIZED"),id(701),id(201),proof(1),ONBOARD);
        UUID contact=pending("CORRESPONDENT",id(801),1,2);
        write(ACTIVATE,VERIFY,contact);
        assertEquals(UNRESOLVED,compare(id(701),contact));
        write("INSERT INTO finance.membership_events(school_id,membership_id,by_operator_id,change_code,after_digest) "
                + "VALUES (?,?,?,'ASSIGNED',?)",SCHOOL_A,membership,ONBOARD,proof(5));
        // Isolate the RLS guarantee from the ACL check. All grants roll back with this fixture.
        var tables=List.of("actor_identities","platform_operators","membership_events","management_contacts");
        try (var sql=db.createStatement()) {
            for (String name : tables) {
                assertNotEquals("0",value("SELECT count(*) FROM finance."+name));
                sql.execute("GRANT SELECT ON finance."+name+" TO finance_runtime");
            }
            sql.execute("SET LOCAL SESSION AUTHORIZATION finance_runtime");
            for (String name : tables) assertEquals("0",value("SELECT count(*) FROM finance."+name));
        }
    }

    private static void race(Callable<Void> action) throws Exception {
        var start=new CyclicBarrier(2);
        try (var workers=Executors.newFixedThreadPool(2)) {
            Callable<String> run=() -> {
                start.await(10,TimeUnit.SECONDS);
                try { action.call(); return "created"; }
                catch (SQLException conflict) { return conflict.getSQLState(); }
            };
            var one=workers.submit(run);
            var two=workers.submit(run);
            assertEquals(List.of("23505","created"),List.of(one.get(20,TimeUnit.SECONDS),
                    two.get(20,TimeUnit.SECONDS)).stream().sorted().toList());
        }
    }

    @Test void concurrentCreationAllowsOneAccountPerSubject() throws Exception {
        UUID subject=UUID.randomUUID();
        race(() -> { local.admin(CREATE_USER,UUID.randomUUID(),subject); return null; });
        assertEquals("1",value("SELECT count(*) FROM finance.app_users WHERE auth_subject=?",subject));
    }

    @Test void concurrentLinkingAllowsOnlyOneReviewedMapping() throws Exception {
        UUID user=UUID.randomUUID();
        local.admin(CREATE_USER,user,UUID.randomUUID());
        race(() -> { local.admin(LINK,UUID.randomUUID(),user,proof(7),ONBOARD); return null; });
        assertEquals("1",value("SELECT count(*) FROM finance.actor_identities WHERE user_id=?",user));
    }
}
