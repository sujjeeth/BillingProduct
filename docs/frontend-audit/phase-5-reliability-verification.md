# Phase 5 reliability verification

## Diagnosed failures

Chrome DevTools Protocol captured two failed parses of the webpack development asset /_next/static/chunks/app/layout.js. Chrome received 1,507,314 and 1,376,242 characters. Both were exact prefixes of the contemporaneous 1,650,145-character generated file. Local JavaScript parsing of the captured script reproduced the syntax error. This establishes incomplete script delivery as the immediate cause of these blank pages. There was insufficient evidence to identify the layer that truncated the bytes. Ordinary browser encoding negotiation was used throughout. [Captured source-length and prefix evidence](evidence/phase5-matrix-light.json)

A distinct Settings error in the Turbopack comparison carried a server stack to next-dev-server.js:602. The installed code was parsing the development prerender manifest for a dynamic route. Settings was the only valid path of a generic module route with generateStaticParams. A concrete app/settings/page.tsx now renders the same SettingsPage, supports its search parameters and keeps unrecognized routes on the normal 404 path. This removes the implicated dynamic path for Settings. The package dev command now selects the installed Turbopack implementation. Production still uses the existing webpack build. No framework code, compression setting, authorization guard or network retry was changed.

## Repeated navigation evidence

Each 27-step run exercises guest redirect, five direct route cycles, Settings, financial modules, sidebar, back, forward, refresh, dismissal and persisted appearance. The isolated synthetic production shell uses a disposable loopback-only fixture to supply session expiry. Its production financial adapters remain disabled. The disposable build was removed. The separate production denial run uses the real production configuration with no synthetic session.

| Environment | Steps passed | Page or console errors | Recorded network failures |
|---|---:|---:|---:|
| [Original webpack development](evidence/phase5-development.json) | 17/27 | 15 | 15 |
| [Turbopack comparison](evidence/phase5-turbopack.json) | 27/27 | 0 | 2 |
| [Turbopack and concrete Settings route](evidence/phase5-static-settings.json) | 27/27 | 0 | 9 |
| [Isolated production shell](evidence/phase5-synthetic.json) | 27/27 | 0 | 56 |
| [Unmodified production denial](evidence/phase5-production.json) | 17/17 | 0 | 1 |

The full 21-state route matrix on the revised development configuration ran in two independent Chrome contexts with ordinary networking and no page exceptions. The earlier webpack finance run timed out on the login field before scenarios ran. The financial suite subsequently exercised bank sync, failure/stale states, disconnect confirmation and request-only corrections on Turbopack. A request aborted during navigation is recorded separately from a failed user action. Root-cause attribution of the historical router initialization exception remains open. Confirm these findings with authenticated staging sessions and the deployment network before release.

The final financial suite passed 16/16 scenarios with an empty browser-error file; nested approval checks traversed Tab and Shift+Tab inside the confirmation dialog. A fresh independent run also passed the previously failing bank sync scenario. [Financial suite](evidence/phase5-finance-browser.json) · [Page exceptions](evidence/phase5-finance-errors.json) · [Independent bank recheck](evidence/phase5-focused-sync-failure-stale-and-disconnect-browser.json)
