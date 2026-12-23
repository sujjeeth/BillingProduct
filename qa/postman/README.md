# Run the Foundation API collection

The [v2.1 collection](foundation-api.postman_collection.json) has 50 ordered requests covering eight operations. The [local environment](local.postman_environment.json) is deliberately empty. A fresh server is necessary because S02 and P09 write settings. The automated route below obtains all disposable data and credentials without copying a bearer token.

## First run on Windows

Use a local Linux-container Docker engine, Java 21, Maven wrapper and Node 22 with npm. Open PowerShell in the backend repository. Start Docker Desktop and verify the server is reachable. Run this only on a trusted checkout, since collection scripts can read runtime credentials.

```powershell
docker version
java -version
node --version
npm.cmd install --prefix tmp/qa-tools --no-save --ignore-scripts --no-audit --no-fund newman@6.2.3 ajv@8.17.1 ajv-draft-04@1.0.0
.\mvnw.cmd -B -ntp "-Dtest=PostmanRun" test
Get-Content target/newman-summary.log
```

The optional [launcher](../../src/test/java/com/schoolbilling/PostmanRun.java) starts the existing [Testcontainers fixture](../../src/test/java/com/schoolbilling/LocalFoundation.java), applies Flyway and the synthetic seed, adds an inactive membership, then starts Spring on a random loopback port. A temporary key signs local JWTs. The fixture also produces an expired token, a signature mutation, a lower assurance token and the inactive member's token. The actual resource server verifies every protected request.

The launcher sends values over standard input to [run.cjs](run.cjs). Newman uses them in memory and follows no redirects. The process reports case IDs, statuses and assertion totals without printing credentials or response bodies. The launcher closes the server, key endpoint and database. Rerun the command for a fresh data set. The standalone JUnit launcher is excluded by default Maven naming conventions and counted separately. Run it for local S4.2 verification. Hosted foundation does not run Newman. A full run currently reports 50 requests, 150 assertions and zero failures. The runner requires all eight groups including P01–13.

## Reading the collection

Import both JSON files into a private Postman workspace to inspect the eight folders and collection-level scripts. Choose the empty local environment. Import alone does not start the fixture. Use the Newman command for an authenticated run. Never populate the checked-in file or sync live credentials to Postman.

Variable | Source and purpose
---|---
baseUrl | Ephemeral HTTP server on 127.0.0.1 only
accessToken | AAL2 accountant with all three explicit grants in A only
schoolId, secondarySchoolId | Synthetic A and B school IDs
classId, secondaryClassId | Seed class IDs for positive and foreign-parent tests
expiredToken, badSignatureToken | Negative authentication checks
aal1Token, inactiveToken | Valid signed credentials that must be denied authorization
unallocatedToken, revokedToken | Active A member without grants and a bearer issued before read revocation
readerToken, editorToken | Reader has settings read in A and catalog read in B. Editor has update alone in A
settingsVersion | Numeric version from S01, updated by S02 and P09
correlationId | Last response UUID, compared on the next request

The pre-request script derives a request-local staleVersion for V09. Run the whole collection once in order. S01 reads the initial version, S02 updates with it, S03 rereads, V09 attempts the superseded version, and V10 verifies no rejected write persisted. P08 denies GET to the editor. P09 uses the known version to test PUT with SETTINGS_UPDATE alone. P13 verifies the new version with a separate reader. This disposable test does not authorize update-only allocations. The [matrix](../../docs/qa/api-test-matrix.md) explains each expected response. An expected 401, 403 or 409 is a successful check when the full error contract matches.

## Validate the files independently

After installing the tools above, download the public Postman schema into the ignored tool directory. This validates the collection against JSON Schema Draft 4 and checks the environment structure and empty values. The environment is also exercised by Newman.

```powershell
Invoke-WebRequest 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' -OutFile tmp/qa-tools/schema.json
@'
const Ajv = require('./tmp/qa-tools/node_modules/ajv-draft-04');
const validate = new Ajv({strict:false,validateFormats:false}).compile(require('./tmp/qa-tools/schema.json'));
const collection = require('./qa/postman/foundation-api.postman_collection.json');
const env = require('./qa/postman/local.postman_environment.json');
if (!validate(collection)) throw Error(JSON.stringify(validate.errors));
if (env._postman_variable_scope !== 'environment' || env.values.length !== 16 ||
    new Set(env.values.map(v => v.key)).size !== 16 ||
    env.values.some(v => v.value !== '' || !v.enabled)) throw Error('Check the empty environment');
console.log('Collection and template checks passed');
'@ | node
```

## Troubleshooting and maintenance

If no summary appears, check that Docker is running locally, Node is on PATH and npm installed into the indicated directory. Check the Maven exit status before trusting any existing summary. For a failed assertion, look up the ID and check the seed and contract first. Do not export raw Newman results. When adding a route, add a unique ID, expected status, response assertions and a matrix row. Keep the local-only guard and report checks. Re-run schema validation and the complete fixture.
