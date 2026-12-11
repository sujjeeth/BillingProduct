# Authentication testing

Use the [local launcher](../../qa/postman/README.md). The [case matrix](api-test-matrix.md#authentication) holds inputs, results, evidence and rule mappings for A01–A07, N01, N05, T01 and J01–J02. No hosted identity account is required.

## Follow a request

1. Inspect [LocalFoundation](../../src/test/java/com/schoolbilling/LocalFoundation.java). It creates an ephemeral RSA key pair and serves the public key on loopback. Test tokens have a local issuer, the authenticated audience, UUID subject, expiry and an assurance level. The default signed token lasts five minutes.
2. Read [SecurityConfiguration](../../src/main/java/com/schoolbilling/auth/infrastructure/SecurityConfiguration.java). The resource server validates the bearer signature and claims. An untrusted signature or an expired token fails before membership can grant access. A02–A05 must return 401 and a Bearer challenge. J01 proves that a cookie cannot replace the header.
3. Run A01 with a valid AAL2 token and the A school header. Verify the membership ID, selected school and database role. A06 uses the same subject with AAL1. A07 uses an active user whose membership is inactive. Both expect 403. T01 selects a different school with valid credentials and must also return 403.
4. Compare N01 and N05. With valid authentication, missing or malformed selection on `GET /api/v1/me` yields 400. J02 checks that the server replaces a client-supplied correlation identifier each time.

## Explain the result

Authentication establishes who signed the requester's token and whether its claims are acceptable. Authorization checks current school access. The two checks can fail independently. Existing FoundationIT cases also exercise missing expiry, premature use, wrong issuer or audience, invalid subject, untrusted algorithms and changing user or school status.

For failures, compare the case ID and HTTP status, then use the correlation ID locally to locate the request. The error instance must equal `urn:uuid:` followed by the response header's UUID. Keep tokens, keys, database URLs, raw response dumps and cookies out of issues and screenshots. Recreate the fixture after expiry. Never relax the verifier to debug a failure.
