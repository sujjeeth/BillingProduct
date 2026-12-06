"use client";
import { useState } from "react";
import { money } from "@/lib/finance";
import {
  correctionPreview,
  correctionSource,
} from "@/services/school-operations";
import {
  Button,
  Drawer,
  Field,
  History,
  Load,
  Review,
  Submit,
  Values,
  useResource,
} from "./shared";
import type { Preview, RecordSource } from "./model";
export function CorrectionRequest({
  source,
  kind,
}: {
  source: RecordSource;
  kind: "Credit adjustment" | "Vendor refund";
}) {
  const [view, open] = useState("");
  return (
    <>
      <Button disabled={source.eligible <= 0} onClick={() => open("form")}>
        Request {kind.toLowerCase()}
      </Button>
      <Button onClick={() => open("history")}>{kind} history</Button>
      {view === "form" && (
        <Form source={source} kind={kind} close={() => open("")} />
      )}
      {view === "history" && (
        <History
          kind={kind}
          year={source.year}
          subject={source.subject}
          close={() => open("")}
        />
      )}
    </>
  );
}
function Form({
  source,
  kind,
  close,
}: {
  source: RecordSource;
  kind: "Credit adjustment" | "Vendor refund";
  close: () => void;
}) {
  const q = useResource("correction", [source.year, source.ref, kind], () =>
    correctionSource(kind, source.year, source.subject, source.ref),
  );
  const [amount, set] = useState(""),
    [reason, note] = useState(""),
    [evidence, attach] = useState(""),
    [obligation, link] = useState(source.ref),
    [p, preview] = useState<Preview>(),
    [error, fail] = useState(""),
    [ref, done] = useState("");
  const current = q.data || source;
  return (
    <Drawer title={"Request " + kind.toLowerCase()} close={close}>
      {!q.data ? (
        <Load error={q.error} retry={q.refetch} />
      ) : ref ? (
        <p role="status">{ref} · Pending authorization · Not applied</p>
      ) : p ? (
        <>
          <Review p={p} />
          <Submit p={p} reason={reason} onDone={done} />
          <Button onClick={() => preview(undefined)}>Edit request</Button>
        </>
      ) : (
        <>
          <Values
            items={[
              ["Original record", current.ref],
              ["Type", current.type],
              ["Status", current.status],
              ["Financial date", current.date],
              ["Account", current.account],
              ["Original amount", money(current.amount)],
              ["Eligible amount", money(current.eligible)],
            ]}
          />
          <Field title="Proposed amount (₹)">
            <input
              value={amount}
              inputMode="decimal"
              onChange={(e) => set(e.target.value)}
            />
          </Field>
          <Field title="Related obligation reference">
            <input value={obligation} onChange={(e) => link(e.target.value)} />
          </Field>
          <Field title="Reason">
            <textarea value={reason} onChange={(e) => note(e.target.value)} />
          </Field>
          <Field title="Supporting evidence reference">
            <input value={evidence} onChange={(e) => attach(e.target.value)} />
          </Field>
          <Button
            onClick={() => {
              try {
                preview(
                  correctionPreview(current, kind, {
                    amount,
                    reason,
                    evidence,
                    account: current.account,
                    obligation,
                  }),
                );
                fail("");
              } catch (e) {
                fail(e instanceof Error ? e.message : "Preview unavailable.");
              }
            }}
          >
            Preview correction
          </Button>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </Drawer>
  );
}
