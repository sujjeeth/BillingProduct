# Tenant isolation testing

Follow [the execution guide](README.md) for both Maven and Newman. See [T01–T06](api-test-matrix.md#tenant-isolation) and [J03, J04 and J08](api-test-matrix.md#additional-mandatory-regressions) for the complete records. BR-14 is the isolation rule.

## Trace the boundary

1. Review [the seed](../../ops/local/seed.sql). The A and B schools, users and class IDs differ. Both schools use the same class and section names. Compare identifiers and parent relationships even if labels look correct.
2. Verify A01 and C02–C03 before interpreting a denial. They establish a working bearer and a valid parent. T01 changes the selected school on me. T02–T04 and T06 use B paths with the A token. All must give a sanitized 403.
3. T05 uses B's class ID beneath A's authorized path. The collection endpoint responds with HTTP 200 and an empty array. The foreign row is invisible. J04 runs the mirror sequence as B. A list containing a foreign section is an isolation failure.
4. J03 reads settings as B, sends both a read and a valid write as A against B while supplying the A header, then rereads as B. Compare the complete before/after payload including the version. The denied responses must omit the protected display name, B school ID and write canary.
5. J08 uses a one-connection test pool. After a successful read, an exception inside a write and a denied school switch, compare PostgreSQL backend PIDs. On the same physical connection, `app.subject`, `app.request_school` and `app.school_id` must be unset or empty. Unscoped reads of memberships and settings must see zero rows.

## Review the database checks

In [FoundationIT](../../src/test/java/com/schoolbilling/FoundationIT.java), inspect the existing runtime CRUD, composite foreign key, missing context, nested school switch, read-only and append-only audit tests. Bootstrap privileges are for creating disposable fixtures. The application uses the restricted runtime login. Never use the bootstrap connection as proof of tenant safety.

If any foreign value escapes or a denied write persists, stop the affected test run, retain only the case ID, redacted result and correlation ID, and escalate to Sujjeeth immediately. Do not try the same request against a real school.
