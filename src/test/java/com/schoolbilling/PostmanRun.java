package com.schoolbilling;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import tools.jackson.databind.ObjectMapper;

import static com.schoolbilling.LocalFoundation.*;
import static com.schoolbilling.tenant.Permission.*;
import static org.junit.jupiter.api.Assertions.*;

// Explicit local launcher only. The default Maven suites do not require Node.
class PostmanRun {
    @Test void runCollection() throws Exception {
        try (var fixture = new LocalFoundation();
             var app = new SpringApplicationBuilder(SchoolBillingApplication.class).profiles("test").run(
                     "--server.address=127.0.0.1", "--server.port=0",
                     "--spring.datasource.url="+fixture.db.getJdbcUrl(), "--spring.datasource.username=finance_runtime",
                     "--spring.datasource.password="+fixture.runtimePassword,
                     "--AUTH_ISSUER="+fixture.issuer, "--AUTH_JWKS_URI="+fixture.issuer+"/keys",
                     "--AUTH_AUDIENCE=authenticated", "--CORS_ORIGIN=http://localhost:5173")) {
            fixture.admin("INSERT INTO finance.app_users(id,auth_subject,status) VALUES (?,?,'ACTIVE')",
                    id(203),id(303));
            fixture.admin("INSERT INTO finance.school_memberships(school_id,user_id,role,status) "
                    +"VALUES (?,?,'ACCOUNTANT','INACTIVE')", SCHOOL_A,id(203));

            String bearer = fixture.token(SUBJECT_A,c -> {});
            int signature = bearer.lastIndexOf('.')+1;
            String invalid = bearer.substring(0,signature)+(bearer.charAt(signature)=='A' ? 'B' : 'A')
                    +bearer.substring(signature+1);
            var grants = new OperationGrants(fixture);
            grants.grant(SUBJECT_A, SCHOOL_A, SETTINGS_READ, SETTINGS_UPDATE, ACADEMIC_CATALOG_READ);
            var unallocated = grants.member(SCHOOL_A);
            var reader = grants.member(SCHOOL_A, SCHOOL_B);
            grants.grant(reader, SCHOOL_A, SETTINGS_READ);
            grants.grant(reader, SCHOOL_B, ACADEMIC_CATALOG_READ);
            var editor = grants.member(SCHOOL_A);
            grants.grant(editor, SCHOOL_A, SETTINGS_UPDATE);
            var former = grants.member(SCHOOL_A);
            grants.grant(former, SCHOOL_A, SETTINGS_READ);
            String priorToken = fixture.token(former,c -> {});
            grants.revoke(former, SCHOOL_A, SETTINGS_READ);

            var variables = new HashMap<String,Object>(Map.of(
                    "baseUrl","http://127.0.0.1:"+app.getEnvironment().getRequiredProperty("local.server.port"),
                    "schoolId",SCHOOL_A, "secondarySchoolId",SCHOOL_B,
                    "classId",id(401), "secondaryClassId",id(402),
                    "accessToken",bearer, "badSignatureToken",invalid,
                    "expiredToken",fixture.token(SUBJECT_A,c -> c.expirationTime(Date.from(Instant.now().minusSeconds(300)))),
                    "aal1Token",fixture.token(SUBJECT_A,c -> c.claim("aal","aal1")),
                    "inactiveToken",fixture.token(id(303),c -> {})));
            variables.put("unallocatedToken",fixture.token(unallocated,c -> {}));
            variables.put("readerToken",fixture.token(reader,c -> {}));
            variables.put("editorToken",fixture.token(editor,c -> {}));
            variables.put("revokedToken",priorToken);

            Path report = Path.of("target","newman-summary.log");
            var runner = new ProcessBuilder("node","qa/postman/run.cjs")
                    .redirectOutput(report.toFile()).redirectError(ProcessBuilder.Redirect.DISCARD).start();
            try {
                try (var input = runner.getOutputStream()) {
                    new ObjectMapper().writeValue(input,variables);
                }
                assertTrue(runner.waitFor(120,TimeUnit.SECONDS),"Newman timed out");
                String summary = Files.readString(report);
                System.out.print(summary);
                assertEquals(0,runner.exitValue(),"Newman failed. Check the local Node dependencies and summary.");
                assertTrue(summary.contains("Failures: 0"),"Newman did not return a complete summary");
            } finally {
                if (runner.isAlive()) runner.destroyForcibly();
            }
        }
    }
}
