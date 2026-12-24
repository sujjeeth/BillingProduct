'use strict';

const newman = require('../../tmp/qa-tools/node_modules/newman');
const collection = require('./foundation-api.postman_collection.json');
const environment = require('./local.postman_environment.json');
const fixture = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(fixture.baseUrl)) throw Error('Expected the local test fixture');
for (const entry of environment.values) {
    if (entry.value !== '') throw Error('Keep the shared template empty');
    if (Object.hasOwn(fixture, entry.key)) entry.value = fixture[entry.key];
    else if (!['correlationId', 'settingsVersion'].includes(entry.key)) throw Error('Missing fixture variable');
}

const expected = collection.item.flatMap(folder => folder.item.map(item => item.name));
const mandatory = {H: 2, A: 7, S: 3, C: 4, N: 5, T: 6, V: 10, P: 13};
const ids = new Set(expected.map(name => name.split(' ')[0]));
for (const [prefix, total] of Object.entries(mandatory)) {
    for (let i = 1; i <= total; i++) {
        if (!ids.has(prefix + String(i).padStart(2, '0'))) throw Error('Incomplete API collection');
    }
}
// Avoid default reporters, which may include sensitive headers or response bodies.
newman.run({collection, environment, reporters: [], ignoreRedirects: true, timeoutRequest: 10000},
    (error, summary) => {
        if (error || !summary?.run) {
            console.error('Newman could not complete the run');
            process.exitCode = 1;
            return;
        }
        const {executions, failures, stats} = summary.run;
        let complete = expected.length > 0 && executions.length === expected.length;
        for (const [index, result] of executions.entries()) {
            const assertions = result.assertions || [];
            const ok = result.item.name === expected[index] && assertions.length >= 3 &&
                assertions.every(check => !check.error && !check.skipped);
            complete &&= ok;
            console.log(result.item.name.split(' ')[0], result.response?.code, ok ? 'PASS' : 'FAIL');
            for (const check of assertions) {
                if (check.error || check.skipped) console.log('Check failed:', check.assertion);
            }
        }
        console.log('Requests:', executions.length, 'Assertions:', stats.assertions.total, 'Failures:', failures.length);
        if (!complete || failures.length) process.exitCode = 1;
    });
