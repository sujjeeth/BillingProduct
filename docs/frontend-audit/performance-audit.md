# Performance

Next.js production build produced 93 JavaScript chunk files totaling 3.73 MiB on disk. The two largest single assets were 4,10,230 and 3,30,661 bytes. Gzip estimates were 1,22,154 and 1,04,305 bytes. These assets have content hashes. Route-to-vendor attribution requires a bundle trace. Whole-site bytes are different from first-load bytes.

## Local measurements

Chrome 158.0.8127.89, development Webpack, synthetic records, 1440 × 900 before the width sweep, no network or CPU throttling. A single page visited routes sequentially. Cache warmth changes throughout the sample. Navigation Timing load is milliseconds since the start of a document navigation. Script transfer includes dev tooling. Heap is used JavaScript heap for the browser context at sampling.

| Route | Load ms | Transferred JS bytes | DOM elements | Heap MiB |
|---|---|---|---|---|
| /login | 2303 | 4700369 | 183 | 143.9 |
| /dashboard | 1448 | 5429352 | 817 | 321.8 |
| /students | 6684 | 5684345 | 721 | 362.8 |
| /cash-bank | 5106 | 5957727 | 653 | 727.6 |
| /reports/monthly | 6312 | 7676860 | 589 | 870.7 |
| /audit-logs | 5360 | 5660177 | 463 | 952.9 |

Production loopback GETs measured the unauthenticated shell. Warm-up preceded the 28-path run. For comparison the login shell took 11 ms and the Dashboard shell 58 ms to response headers. These are local server timings. They cannot establish production-user LCP, INP, CLS or authenticated page latency.

## Improvement order

1. Build a repeatable authenticated production-like fixture, measure layout shift, LCP and interaction latency, and remove dev-server compilation from acceptance timings.
2. Profile dashboard and report selectors that scan student payments or account movements repeatedly. Cache by school, period and source revision. Assert that invalidation follows a posting.
3. Profile initial imports of the shell, root CSS and large feature modules. Keep charts and PDF/XLSX writers on their necessary paths. Inspect bundle attribution before choosing a size budget.
4. Test pagination and memory after repeat opens/closes with a representative large synthetic school. The observed heap includes prior navigations and axe. It does not by itself establish a leak or a need for virtualization.

[Raw browser measures](evidence/browser.json) · [Production responses](evidence/production-routes.json) · [Chunk measurements](evidence/static.json)
