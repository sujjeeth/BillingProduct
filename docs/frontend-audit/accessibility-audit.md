# Accessibility audit

Target WCAG 2.2 AA. Chrome ran the repository-installed axe-core engine using the A and AA tags for WCAG 2, 2.1 and 2.2. Scanner results are limited to the rendered state. Counts below represent reported DOM instances per rule, including shared shell markup. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)

| Screen | Rule and count | Example target |
|---|---|---|
| /login | 0 reported | — |
| /authorize/invalid | 0 reported | — |
| /students | color-contrast × 22 | .large |
| /students | label-content-name-mismatch × 2 | .global-search |
| /cash-bank | label-content-name-mismatch × 2 | .global-search |
| /reports/daily | label-content-name-mismatch × 2 | .global-search |
| /settings?section=notifications | color-contrast × 3 | div:nth-child(2) > small |
| /settings?section=notifications | label-content-name-mismatch × 2 | .global-search |
| /dashboard · System dark | aria-prohibited-attr × 1 | .bars |
| /dashboard · System dark | label-content-name-mismatch × 2 | .global-search |

**Remediation.** Make the workspace search’s accessible name contain its visible label. Recheck both desktop and mobile instances. Measure the failing text/background pairs on Students and Notifications in both themes. Assign a valid semantic role or use a caption/description for the class chart. Preserve text alternatives and readable monetary values without relying on color.

**Keyboard observations.** Enter opened Edit Contact. Tab focus stayed inside the dialog in the sampled traversal and Escape restored the triggering button. This was a sampled focus path. It does not establish complete trapping, screen-reader announcements or accessible validation in every form. The phone navigation control opened its drawer and followed Students. Check reverse tab order, focus visibility over sticky toolbars, error summaries, live loading feedback, custom chart access and the 24 CSS-pixel minimum target criterion with its applicable exceptions. High zoom, forced colors and screen-reader testing remain open.

[Scanner observations](evidence/browser.json) · [Keyboard and dark-mode observations](evidence/recheck.json)
