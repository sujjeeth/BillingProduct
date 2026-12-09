# Specification coverage and blockers

| Source or requirement | Coverage | Evidence or action |
|---|---|---|
| Approved Phase 1.3 catalog and rule registry | Verified as design | [99-table dictionary](../architecture/dictionary.md), [BR-01–BR-30](../architecture/business-rules.md). Nine business tables deployed in local V1. V2 adds a restricted migration view. |
| Foundation behavior | Verified locally where marked | [Acceptance matrix](acceptance.md), Maven XML and synthetic PostgreSQL probes |
| Business scenarios | Partially verified | BR-01–15 have bounded demonstrations across SQL and HTTP. See the [scenario crosswalk](../architecture/foundation-audit.md). Ninety planned tables and production financial operations remain design work. |
| Hosting, identity rotation, restore and capacity | Partially verified | Local role and JWT fixtures. Obtain synthetic staging evidence, independent review, restore rehearsal and 20-school workload results. |
| Seventeen frontend specifications | Awaiting source | All 17 originals, names and versions are missing. Obtain the complete set, record revisions and map each to routes, errors, permissions and tests before claiming frontend coverage. |
| Original DurableFlow directive | Awaiting source | DF-01, DF-02, DF-03, DF-04, DF-05, DF-06, DF-07, DF-08, DF-09, DF-10, DF-11 and DF-12 are all open. Obtain the original directive and trace each requirement before integration. |
| Release governance | Awaiting owner | Require protected hosted CI, history scan, signed provenance, separate staging authorization and deployment review. |

The [integration review](../architecture/integrations.md) records the open provider and workflow decisions. Keep these dependencies outside local foundation work. Permissions and independent approvals require a separate Stage 3 instruction.
