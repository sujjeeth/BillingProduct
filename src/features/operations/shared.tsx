"use client";
import { useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Modal, State } from "@/components/ui/primitives";
import {
  operationHistory,
  operationKey,
  refreshSchool,
  retryTransition,
  submitWorkflow,
} from "@/services/school-operations";
import { useAccess } from "@/features/access/shared";
import { ApprovalInfo } from "@/features/management/approval-info";
import { useApprovalReview } from "@/features/management/request-dialog";
import type { Facts, Operation, OperationRecord, Preview } from "./model";
import "./workflows.css";
export { Field } from "@/features/settings/shared";
export { Button };
export function useResource<T>(
  area: string,
  parts: string[],
  read: () => T | Promise<T>,
) {
  return useQuery({
    queryKey: operationKey(area, ...parts),
    queryFn: read,
    retry: false,
    staleTime: 0,
  });
}
export function FixtureNote() {
  return (
    <small className="wf-note">
      {process.env.NODE_ENV === "development"
        ? "Development fixture · synthetic school records"
        : "Backend integration required"}
    </small>
  );
}
import { Facts as FactList } from "@/components/ui/facts";
export function Values({ items }: { items: Facts }) {
  return <FactList items={items} className="wf-values" />;
}
export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="panel wf-panel">
      <header>
        <h3>{title}</h3>
        <FixtureNote />
      </header>
      {children}
    </section>
  );
}
export function Drawer({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Modal title={title} onClose={close} kind="form-drawer wf-drawer">
      <div className="dialog-body wf-body">
        <FixtureNote />
        {children}
      </div>
    </Modal>
  );
}
export function Load({
  error,
  retry,
}: {
  error: Error | null;
  retry: () => void;
}) {
  return error ? (
    <State title={error.message} error={error} retry={retry} />
  ) : (
    <p role="status">Loading school records…</p>
  );
}
export function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: ReactNode[][];
}) {
  return rows.length ? (
    <div
      className="wf-table"
      tabIndex={0}
      aria-label={headers.join(", ")}
      role="region"
    >
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i}>
              {cells.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p role="status">No matching records.</p>
  );
}
export function Choice({
  label,
  value,
  onChange,
  options,
  blank,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  blank?: string;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
export function useSteps(max: number) {
  const [step, set] = useState(0),
    [error, fail] = useState(""),
    [busy, working] = useState(false),
    lock = useRef(false);
  async function next(validate: () => void | Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    working(true);
    fail("");
    try {
      await validate();
      set((s) => Math.min(max - 1, s + 1));
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unable to continue.");
    } finally {
      working(false);
      lock.current = false;
    }
  }
  return {
    step,
    error,
    busy,
    next,
    back: () => {
      fail("");
      set((s) => Math.max(0, s - 1));
    },
  };
}
export function Steps({ names, step }: { names: string[]; step: number }) {
  return (
    <p className="wf-step">
      Step {step + 1} of {names.length} · <strong>{names[step]}</strong>
    </p>
  );
}
export function Review({ p }: { p: Preview }) {
  return (
    <>
      <Values items={p.workflow.facts} />
      {p.warnings.map((w) => (
        <p key={w}>{w}</p>
      ))}
      {p.blockers.map((b) => (
        <p role="alert" key={b}>
          {b}
        </p>
      ))}
      <Badge tone={p.blockers.length ? "amber" : "green"}>
        {p.blockers.length ? "Requires review" : "Preview ready"}
      </Badge>
    </>
  );
}
export function Submit({
  p,
  reason,
  onDone,
}: {
  p: Preview;
  reason: string;
  onDone: (ref: string) => void;
}) {
  const review = useApprovalReview(() => {}),
    client = useQueryClient(),
    key = useRef(""),
    lock = useRef(false);
  const [confirmed, set] = useState(false),
    [error, fail] = useState(""),
    [busy, work] = useState(false);
  async function send() {
    if (lock.current) return;
    lock.current = true;
    work(true);
    fail("");
    try {
      if (
        !(await review.review({
          kind: p.workflow.kind,
          record: p.workflow.target,
          original: p.workflow.facts[0]?.join(" · ") || p.workflow.year,
          proposed: p.workflow.facts.map((f) => f.join(" · ")).join(" / "),
          reason,
          evidence: p.workflow.evidence,
        }))
      )
        return;
      key.current ||= crypto.randomUUID();
      const ref = submitWorkflow(p, key.current, reason);
      await refreshSchool(client);
      onDone(ref);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Submission failed.");
    } finally {
      lock.current = false;
      work(false);
    }
  }
  return (
    <>
      <label className="wf-check">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => set(e.target.checked)}
        />{" "}
        I have reviewed this proposal.
      </label>
      <Button
        variant="default"
        disabled={busy || !confirmed || !reason.trim() || !!p.blockers.length}
        onClick={send}
      >
        {busy ? "Awaiting confirmation…" : "Request authorization"}
      </Button>
      {error && <p role="alert">{error}</p>}
      {review.dialog}
    </>
  );
}
export function History({
  kind,
  year,
  subject,
  close,
}: {
  kind: Operation;
  year: string;
  subject?: string;
  close: () => void;
}) {
  const directory = useAccess(),
    q = useResource(
      "history",
      [kind, year, subject || "", String(directory.events.length)],
      () => operationHistory(kind, year, subject),
    );
  const [detail, open] = useState<OperationRecord>(),
    [note, set] = useState("");
  return (
    <Drawer title={kind + " history"} close={close}>
      {!q.data ? (
        <Load error={q.error} retry={q.refetch} />
      ) : (
        <Table
          headers={[
            "Reference",
            "Record / year",
            "Requested by",
            "Requested",
            "Authorization",
            "Execution",
            "Details",
          ]}
          rows={q.data.map((r) => [
            r.id,
            r.target + " · " + r.year,
            r.requester,
            r.created.slice(0, 10),
            r.approval,
            r.execution,
            <Button
              key={r.id}
              onClick={() => {
                open(r);
                set("");
              }}
            >
              View {r.id}
            </Button>,
          ])}
        />
      )}
      {detail && (
        <Drawer title={detail.id} close={() => open(undefined)}>
          <Values
            items={[
              ["Record", detail.target],
              ["Reason", detail.reason],
              ["Evidence", detail.evidence || "None"],
              ["Authorization", detail.approval],
              ["Execution", detail.execution],
              ...detail.facts,
            ]}
          />
          <h3>Activity history</h3>
          {detail.activity.map((a, i) => (
            <p key={i}>{a}</p>
          ))}
          {detail.id.startsWith("AC-") && (
            <ApprovalInfo reference={detail.id} created={detail.created} />
          )}
          {detail.retryable && kind === "Academic transition" && (
            <Button
              disabled={!!note}
              onClick={() => set(retryTransition(detail.id, year))}
            >
              Request retry
            </Button>
          )}
          {note && <p role="status">{note}</p>}
          {!/^(SAMPLE-|TR-DEMO)/.test(detail.id) && (
            <a href={"/audit-logs?target=" + encodeURIComponent(detail.id)}>
              View audit logs
            </a>
          )}
        </Drawer>
      )}
    </Drawer>
  );
}
