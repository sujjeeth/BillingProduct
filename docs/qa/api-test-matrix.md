# Foundation API test matrix

Run the [collection](../../qa/postman/README.md) once in order on a fresh seed. NM means the line with the same ID in `target/newman-summary.log`. See [historical QA totals](foundation-acceptance.md). The S4.2 local run covers 50 requests and 150 assertions. Each PASS includes the exact status, a new correlation UUID compared with the previous response and the payload checks below. A dash means no defect was observed. Health is operational and has no financial rule.

A and B expand to `/api/v1/schools/{school}` for the primary and secondary fixture. classA and classB are their respective class IDs. The header is `X-School-Id`. The primary accountant has signed AAL2 credentials, all three live grants in A and no access to B. v is the version read by S01, then advanced by S02. V09 uses the preceding version. The malformed token is a literal invalid bearer string.

Success checks follow [OpenAPI](../openapi.json) and the [seed](../../ops/local/seed.sql). They check exact DTO keys, IDs, role, configured currency and time zone, numeric version and order, boolean flags, dates, names, array lengths and parent IDs where present. Errors must be problem JSON with the expected status, code, type, title and detail, matching correlation and instance, only safe field names if present, and no stack, JWT, tenant ID or canary. The unsupported method is a negative routing probe governed by Spring's method handling and the [error handler](../../src/main/java/com/schoolbilling/shared/web/ApiExceptionHandler.java).

## Health checks

ID | Feature | Preconditions | Test inputs | Expected | Actual HTTP | Status | Evidence | Rule | Defect
---|---|---|---|---|---|---|---|---|---
H01 | Liveness | Anonymous | `GET /actuator/health/liveness` | 200 UP only | 200 | PASS | NM H01 | Health contract | —
H02 | Readiness | Anonymous | `GET /actuator/health/readiness` | 200 UP only | 200 | PASS | NM H02 | Health contract | —

## Authentication

ID | Feature | Preconditions | Test inputs | Expected | Actual HTTP | Status | Evidence | Rule | Defect
---|---|---|---|---|---|---|---|---|---
A01 | Active accountant | A accountant | `GET /api/v1/me header=A` | 200 A membership and role | 200 | PASS | NM A01 | BR-23, BR-14 | —
A02 | No bearer | Anonymous | `GET /api/v1/me header=A` | 401 Bearer challenge | 401 | PASS | NM A02 | BR-23, BR-14 | —
A03 | Malformed bearer | malformed | `GET /api/v1/me header=A` | 401 Bearer challenge | 401 | PASS | NM A03 | BR-23, BR-14 | —
A04 | Expired JWT | expiredToken | `GET /api/v1/me header=A` | 401 Bearer challenge | 401 | PASS | NM A04 | BR-23, BR-14 | —
A05 | Altered signature | badSignatureToken | `GET /api/v1/me header=A` | 401 Bearer challenge | 401 | PASS | NM A05 | BR-23, BR-14 | —
A06 | AAL1 only | aal1Token | `GET /api/v1/me header=A` | 403 Access denied | 403 | PASS | NM A06 | BR-23, BR-14 | —
A07 | Inactive membership | inactiveToken | `GET /api/v1/me header=A` | 403 Access denied | 403 | PASS | NM A07 | BR-23, BR-14 | —

## School settings

ID | Feature | Preconditions | Test inputs | Expected | Actual HTTP | Status | Evidence | Rule | Defect
---|---|---|---|---|---|---|---|---|---
S01 | Read original | A accountant on fresh seed | `GET A/settings` | 200 Seed name, INR, timezone and version | 200 | PASS | NM S01 | BR-16 | —
S02 | Update with current version | A accountant after S01 | `PUT A/settings {"displayName":"QA update","version":v}` | 200 QA update, version +1 | 200 | PASS | NM S02 | BR-16 | —
S03 | Read after write | A accountant after S02 | `GET A/settings` | 200 Updated name and version | 200 | PASS | NM S03 | BR-16 | —

## Academic configuration

ID | Feature | Preconditions | Test inputs | Expected | Actual HTTP | Status | Evidence | Rule | Defect
---|---|---|---|---|---|---|---|---|---
C01 | Academic year | A accountant | `GET A/academic-years?page=0&size=1` | 200 One active year with seed dates | 200 | PASS | NM C01 | BR-16 | —
C02 | Classes | A accountant | `GET A/classes` | 200 A class ID, order and active flag | 200 | PASS | NM C02 | BR-16 | —
C03 | Sections | A accountant | `GET A/classes/classA/sections` | 200 Active section under A class | 200 | PASS | NM C03 | BR-16 | —
C04 | Last legal page | A accountant | `GET A/classes?page=10000&size=100` | 200 Empty array | 200 | PASS | NM C04 | BR-16 | —

## Negative scenarios

ID | Feature | Preconditions | Test inputs | Expected | Actual HTTP | Status | Evidence | Rule | Defect
---|---|---|---|---|---|---|---|---|---
N01 | Missing school header | A accountant | `GET /api/v1/me without header` | 400 Bad request | 400 | PASS | NM N01 | BR-14, BR-16 | —
N02 | Malformed school UUID | A accountant | `GET /api/v1/schools/not-a-uuid/settings` | 400 Bad request | 400 | PASS | NM N02 | BR-14, BR-16 | —
N03 | Malformed class UUID | A accountant | `GET A/classes/invalid/sections` | 400 Bad request | 400 | PASS | NM N03 | BR-14, BR-16 | —
N04 | Unsupported method | A accountant | `POST A/settings` | 405 Method not allowed | 405 | PASS | NM N04 | BR-14, BR-16 | —
N05 | Invalid school header | A accountant | `GET /api/v1/me header=bad` | 400 Bad request | 400 | PASS | NM N05 | BR-14, BR-16 | —

## Tenant isolation

ID | Feature | Preconditions | Test inputs | Expected | Actual HTTP | Status | Evidence | Rule | Defect
---|---|---|---|---|---|---|---|---|---
T01 | A selects B | A accountant | `GET /api/v1/me header=B` | 403 No membership details | 403 | PASS | NM T01 | BR-14 | —
T02 | A reads B settings | A accountant | `GET B/settings` | 403 No settings | 403 | PASS | NM T02 | BR-14 | —
T03 | A writes B settings | A accountant | `PUT B/settings {"displayName":"Denied canary","version":0}` | 403 No settings or reflected input | 403 | PASS | NM T03 | BR-14 | —
T04 | A lists B classes | A accountant | `GET B/classes` | 403 No classes | 403 | PASS | NM T04 | BR-14 | —
T05 | B parent in A | A accountant | `GET A/classes/classB/sections` | 200 Empty array | 200 | PASS | NM T05 | BR-14 | —
T06 | A lists B sections | A accountant | `GET B/classes/classB/sections` | 403 No sections | 403 | PASS | NM T06 | BR-14 | —

## Validation and concurrency

ID | Feature | Preconditions | Test inputs | Expected | Actual HTTP | Status | Evidence | Rule | Defect
---|---|---|---|---|---|---|---|---|---
V01 | Negative page | A accountant after S02 | `GET A/academic-years?page=-1` | 400 Bad request | 400 | PASS | NM V01 | BR-16 | —
V02 | Page above limit | A accountant after S02 | `GET A/classes?page=10001` | 400 Bad request | 400 | PASS | NM V02 | BR-16 | —
V03 | Zero size | A accountant after S02 | `GET A/classes/classA/sections?size=0` | 400 Bad request | 400 | PASS | NM V03 | BR-16 | —
V04 | Oversized page | A accountant after S02 | `GET A/classes?size=101` | 400 Bad request | 400 | PASS | NM V04 | BR-16 | —
V05 | Missing display name | A accountant after S02 | `PUT A/settings {"version":v}` | 400 Bad request | 400 | PASS | NM V05 | BR-16 | —
V06 | Missing version | A accountant after S02 | `PUT A/settings {"displayName":"Missing"}` | 400 Bad request | 400 | PASS | NM V06 | BR-16 | —
V07 | Blank name | A accountant after S02 | `PUT A/settings {"displayName":"   ","version":v}` | 400 Bad request | 400 | PASS | NM V07 | BR-16 | —
V08 | Negative version | A accountant after S02 | `PUT A/settings {"displayName":"Negative","version":-1}` | 400 Bad request | 400 | PASS | NM V08 | BR-16 | —
V09 | Stale version | A accountant after S02 | `PUT A/settings {"displayName":"Stale","version":v-1}` | 409 Refresh required | 409 | PASS | NM V09 | BR-16 | —
V10 | Confirm rejected writes did not persist | A accountant after S02 | `GET A/settings` | 200 S02 name and version unchanged | 200 | PASS | NM V10 | BR-16 | —

## Explicit school operation grants

P01–06 use a member without grants. P07, P11–13 use a reader in A with catalog rights only in B. P08–09 use an update-only member. P10 reuses a bearer issued before revocation. [S4.1](../architecture/permission-enforcement.md#service-boundary) requires SETTINGS_UPDATE alone for PUT. Denied writes must leave the S02 result intact until the authorized P09 edit. Update-only allocations remain on hold.

| ID | Case | Request | Expected | Observed locally |
| --- | --- | --- | --- | --- |
| P01 | Identity without grants | `GET /api/v1/me` | 200 membership only | NM P01 PASS |
| P02 | No grant for settings | `GET A/settings` | 403 FORBIDDEN, redacted | NM P02 PASS |
| P03 | No grant for update | `PUT A/settings` | 403 FORBIDDEN, redacted | NM P03 PASS |
| P04 | No grant for academic years | `GET A/academic-years?page=0&size=1` | 403 FORBIDDEN, redacted | NM P04 PASS |
| P05 | No grant for classes | `GET A/classes` | 403 FORBIDDEN, redacted | NM P05 PASS |
| P06 | No grant for sections | `GET A/classes/classA/sections` | 403 FORBIDDEN, redacted | NM P06 PASS |
| P07 | Read alone cannot update | `PUT A/settings` | 403 FORBIDDEN, redacted | NM P07 PASS |
| P08 | Update alone cannot read | `GET A/settings` | 403 FORBIDDEN, redacted | NM P08 PASS |
| P09 | Update alone permits a versioned PUT | `PUT A/settings` | 200 full settings, version +1 | NM P09 PASS |
| P10 | Previously issued bearer after revocation | `GET A/settings` | 403 FORBIDDEN, redacted | NM P10 PASS |
| P11 | Active B member cannot use A settings grant | `GET B/settings` | 403 FORBIDDEN, redacted | NM P11 PASS |
| P12 | B catalog grant does not authorize A | `GET A/classes` | 403 FORBIDDEN, redacted | NM P12 PASS |
| P13 | Reader sees the editor change | `GET A/settings` | 200 P09 result unchanged | NM P13 PASS |

## Additional mandatory regressions

The evidence column names the exact JUnit method in [FoundationIT](../../src/test/java/com/schoolbilling/FoundationIT.java) for J01–J08 or [MoneyTest](../../src/test/java/com/schoolbilling/MoneyTest.java) for J09. Look up the same name in the corresponding Failsafe or Surefire XML. Each row is independent of Postman.

ID | Feature | Preconditions | Inputs | Expected | Actual | Status | Evidence | Rule | Defect
---|---|---|---|---|---|---|---|---|---
J01 | Bearer transport | Valid A JWT | Cookie only on me | 401 with challenge | 401 and challenge | PASS | requiresBearerEvenWhenTokenIsInCookie | BR-23 | —
J02 | Selection and correlation | A bearer | Same spoofed correlation twice without school | Two 400 problems with distinct server IDs | Both fresh and matched | PASS | rejectsMissingSelectionAndReplacesCallerCorrelation | BR-14 | —
J03 | Header override | Read B as B first | A GET and PUT B with A header | 403 both, no leak or change | Denials and B reread matched | PASS | foreignPathCannotBeOverriddenBySchoolHeader | BR-14 | —
J04 | Section parents | A and B owners | Own, foreign parent, foreign path in both directions | Correct parent, empty array, 403 | Both directions matched | PASS | scopesCatalogAndSectionParentsInBothDirections | BR-14 | —
J05 | All three lists | A seed | page 10000 and size 100, then -1, 10001, oops, sizes 0 and 101 | 200 empty at limit, invalid 400 | All bounds matched | PASS | enforcesPaginationBoundsOnEveryCatalog | BR-16 | —
J06 | Settings boundary | Current version | Missing keys, truncated JSON, 121 then 120 characters | 400 without changes, then 200 | Original preserved, limit stored | PASS | validatesSettingsBoundariesBeforeChangingState | BR-16 | —
J07 | Concurrent submissions | Shared version | Two asynchronous PUTs with different names | 200 and 409, only winner audited | Winner persisted once | PASS | competingSettingsWritesHaveOneWinnerAndOneAudit | BR-16 | —
J08 | Pool cleanup | Single physical connection | A commit, B rollback, A denied B | Same backend, all three scope keys clear, zero protected rows visible | All three paths clean | PASS | clearsAllScopeKeysAfterServiceCommitRollbackAndDenial | BR-14 | —
J09 | INR precision | Exact BigDecimal | Both signs at 99999999999999999.99 and one paise beyond | Limits accepted and overflow rejected | Both signs matched | PASS | acceptsBothSignedPrecisionLimitsAndRejectsOneExtraPaise | BR-01, BR-03 | —

The monetary case tests a shared numeric constraint only. The [financial workflows](financial-regression-plan.md) remain unexecuted.
