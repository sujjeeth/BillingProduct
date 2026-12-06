"use client";
import { useState } from "react";
import Link from "next/link";
import { Copy, ExternalLink, History } from "lucide-react";
import { toast } from "sonner";
import { Modal, Button, Badge, State } from "@/components/ui/primitives";
import { Totals } from "@/features/fees/shared";
import { CapabilityChanges } from "@/features/access/shared";
import { capLabel } from "@/features/access/model";
import { money } from "@/lib/finance";
import { originalLink, canExportAudit } from "@/services/audit";
import { displayTime, modules, titleOf, type Entry } from "./model";
export function Outcome({ value }: { value: string }) {
  const tone = /failed|rejected/i.test(value)
    ? "red"
    : /request|pending|queue|waiting/i.test(value)
      ? "amber"
      : /applied|approved|settled|exported|generated|posted|delivered/i.test(
            value,
          )
        ? "green"
        : "gray";
  return <Badge tone={tone}>{value}</Badge>;
}
export function Drawer({
  event: e,
  all,
  inspect,
  close,
  historyExport,
}: {
  event: Entry;
  all: Entry[];
  inspect: (id: string) => void;
  close: () => void;
  historyExport: () => void;
}) {
  const [tab, T] = useState("Overview"),
    [unchanged, U] = useState(false);
  const related = all
      .filter((x) => x.correlation === e.correlation)
      .sort(
        (a, b) =>
          Date.parse(a.occurredAt) - Date.parse(b.occurredAt) ||
          a.sequence - b.sequence,
      ),
    approval = e.approval
      ? related.filter((x) => x.approval === e.approval)
      : [],
    request = approval.find((x) => x.outcome === "Requested"),
    decision = approval.find((x) =>
      ["Approved", "Rejected", "Expired", "Cancelled", "Superseded"].includes(
        x.outcome,
      ),
    ),
    application = [...approval]
      .reverse()
      .find(
        (x) =>
          x.outcome === "Applied" ||
          /finalized|locked|finalization failed/i.test(x.title),
      ),
    changed = e.changes.filter((x) => x.before !== x.after),
    tabs = [
      "Overview",
      ...(changed.length || e.granted || e.removed ? ["Changes"] : []),
      ...(e.approval ? ["Approval"] : []),
      "Activity",
    ],
    url = originalLink(e);
  const facts: [string, string][] = [
    ["Audit reference", e.eventId],
    ["Event time (IST)", displayTime(e.occurredAt)],
    ...(e.financialDate
      ? [["Financial date", e.financialDate] as [string, string]]
      : []),
    ["Category", e.category],
    ["Source module", modules[e.module]],
    ["Affected " + e.entity.toLowerCase(), e.ref],
    ...(e.relatedRef
      ? [["Related record", e.relatedRef] as [string, string]]
      : []),
    ["Performed by", e.actor],
    ["Historical role", e.role || "Unavailable"],
    ...(e.initiator ? [["Requested by", e.initiator] as [string, string]] : []),
    ...(e.authorizedBy
      ? [["Authorized by", e.authorizedBy] as [string, string]]
      : []),
    ...(e.amount !== undefined
      ? [["Amount", money(e.amount)] as [string, string]]
      : []),
    ...(e.method ? [["Method", e.method] as [string, string]] : []),
    ...(e.account ? [["Account", e.account] as [string, string]] : []),
    ...(e.approval
      ? [["Authorization reference", e.approval] as [string, string]]
      : []),
  ];
  function timeline(items: Entry[]) {
    return (
      <ol className="sa-events au-timeline">
        {items.map((x) => (
          <li key={x.eventId}>
            <button
              aria-current={x.eventId === e.eventId ? "true" : undefined}
              onClick={() => inspect(x.eventId)}
            >
              {titleOf(x)}
            </button>
            <small>
              {displayTime(x.occurredAt)} · {x.actor}
            </small>
            <small>
              {x.eventId} · {x.outcome}
            </small>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <Modal
      kind="sa-sheet au-sheet"
      title={titleOf(e)}
      description={e.eventId + " · " + modules[e.module]}
      onClose={close}
    >
      <div className="dialog-body">
        <div className="au-drawer-heading">
          <span className="icon-tile blue">
            <History size={18} />
          </span>
          <strong>
            {e.entity} · {e.ref}
          </strong>
          <Outcome value={e.outcome} />
        </div>
        <div className="sa-tabs">
          {tabs.map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => T(t)}>
              {t}
            </button>
          ))}
        </div>
        <section key={tab} className="au-reveal">
          {tab === "Overview" ? (
            <>
              <Totals items={facts} />
              {e.reason && (
                <div className="sa-note">
                  <b>Reason</b>
                  <p>{e.reason}</p>
                </div>
              )}
              {e.type === "REVERSAL" && (
                <p>
                  Accounting reversal. A return of funds requires separate
                  settlement evidence.
                </p>
              )}
              {e.type === "REFUND" && (
                <p>Refund entry posted to the original receipt.</p>
              )}
              {e.category === "Security" && (
                <small>
                  Device and session metadata unavailable for this event.
                </small>
              )}
              <details className="au-advanced">
                <summary>Advanced details</summary>
                <Totals
                  items={[
                    ["Event ID", e.eventId],
                    ["Event type", e.type],
                    ["Correlation ID", e.correlation],
                    ["Record type", e.entity],
                    ["Source", modules[e.module]],
                    ["Demo schema", "1"],
                  ]}
                />
              </details>
            </>
          ) : tab === "Changes" ? (
            <>
              <h3>Recorded field changes</h3>
              {e.changes.length > changed.length && (
                <label>
                  <input
                    type="checkbox"
                    checked={unchanged}
                    onChange={(ev) => U(ev.target.checked)}
                  />{" "}
                  Show unchanged fields
                </label>
              )}
              {(unchanged ? e.changes : changed).map((c, i) => (
                <section className="au-change" key={c.field + i}>
                  <h4>{c.field}</h4>
                  <div>
                    <span>
                      <small>Previous value</small>
                      {c.before ?? "No previous value"}
                    </span>
                    <span>
                      <small>Updated value</small>
                      {c.after ?? "Value removed"}
                    </span>
                  </div>
                </section>
              ))}
              {(e.granted || e.removed) && (
                <CapabilityChanges
                  granted={(e.granted || []).map(capLabel)}
                  removed={(e.removed || []).map(capLabel)}
                />
              )}
            </>
          ) : tab === "Approval" ? (
            <>
              <Totals
                items={[
                  ["Approval reference", e.approval!],
                  ["Historical event outcome", e.outcome],
                  [
                    "Latest recorded outcome",
                    approval.at(-1)?.outcome || "Unavailable",
                  ],
                  ["Affected record", e.ref],
                  [
                    "Requested by",
                    request?.actor || e.initiator || "Unavailable",
                  ],
                  [
                    "Request created",
                    request ? displayTime(request.occurredAt) : "Unavailable",
                  ],
                  [
                    "Requested change",
                    request?.changes
                      .filter((c) => c.before !== c.after)
                      .map((c) => c.field + " · " + (c.after ?? "Removed"))
                      .join(", ") ||
                      request?.title ||
                      "Unavailable",
                  ],
                  ["Decision by", decision?.actor || "Unavailable"],
                  [
                    "Decision recorded",
                    decision ? displayTime(decision.occurredAt) : "Unavailable",
                  ],
                  ["Authorization method", decision?.method || "Unavailable"],
                  [
                    "Application outcome",
                    application ? titleOf(application) : "Unavailable",
                  ],
                  ["Reason", e.reason || request?.reason || "Unavailable"],
                ]}
              />
              <h3>Authorization history</h3>
              {timeline(approval)}
              {!approval.some(
                (x) =>
                  x.outcome === "Applied" || /finalized|locked/i.test(x.title),
              ) && <p>Application outcome unavailable.</p>}
            </>
          ) : (
            <>
              <h3>Related record history</h3>
              {timeline(related)}
            </>
          )}
        </section>
        <div className="actions">
          {url ? (
            <Link className="btn btn-outline" href={url}>
              <ExternalLink size={14} />
              View Original Record
            </Link>
          ) : (
            <small>Original record link unavailable.</small>
          )}
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(e.eventId);
                toast.success("Audit reference copied.");
              } catch {
                toast.error(
                  "Copy unavailable. Select the reference in Overview.",
                );
              }
            }}
          >
            <Copy size={14} />
            Copy Reference
          </Button>
          {canExportAudit() && (
            <Button onClick={historyExport}>Export record history</Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
export function Missing({ close }: { close: () => void }) {
  return (
    <Modal title="Activity details unavailable" onClose={close}>
      <State title="Historical record unavailable">
        This event is outside your authorized school history.
      </State>
    </Modal>
  );
}
