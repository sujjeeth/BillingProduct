# API foundation

[OpenAPI 3.1](../openapi.json) is a repository artifact. Keep docs and Swagger UI off the public runtime. The version of the description can advance within the same /api/v1 contract. Introduce a new major path for breaking changes and coordinate retirement with clients.

The six implemented business operations are membership lookup, settings read and replacement, and lists of years, classes and sections. Supply an AAL2 bearer token, use the school header for membership and the path school elsewhere. The server rechecks active membership. It ignores role and tenant claims for scope. Only the configured browser origin can preflight GET and PUT with Authorization, Content-Type and X-School-Id. Stateless bearer requests use no authentication cookies. Revisit CSRF protection before introducing ambient credentials.

API failures use application/problem+json. RFC 9457 fields include type, title, status, detail and instance. The code gives a stable category. The instance uses urn:uuid and matches correlationId and X-Correlation-ID. Validation can include sorted field names. A missing or invalid token receives 401 with a Bearer challenge. Denied access receives 403. CORS failures occur before MVC. Clients should never log tokens, private input or full error bodies.

Lists are stable, zero-based arrays. Page defaults to 0 and stops at 10000. Size defaults to 25 and ranges from 1 through 100. A short page ends enumeration. Settings PUT takes a nonblank displayName of at most 120 characters and a nonnegative integer version. Successful replacement increments version and appends an audit entry exactly once. A replay with the old version gives 409. Reload after an uncertain result. The endpoint accepts no idempotency key contract.

Use ISO 8601 local dates (YYYY-MM-DD) for academic dates. Reserve UTC RFC 3339 instants ending in Z for timestamps and base-ten strings with two fractional digits for INR (for example "123.45"). Reject fractional paise and avoid binary floating point. Future commands requiring deduplication must scope the key to the authenticated school, operation and caller, bind a canonical request hash and atomically persist the result. Reuse with different content must conflict. These are future wire conventions.

GET /actuator/health/liveness and /actuator/health/readiness are the two anonymous operational routes. Both return just status. Route traffic only on readiness HTTP 200. All other Actuator paths are denied.
