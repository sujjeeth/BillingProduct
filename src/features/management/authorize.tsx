"use client";
import { useEffect, useState } from "react";
import { CircleCheck, GraduationCap, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { Field, Row, message } from "@/features/settings/shared";
import { applyRevision } from "@/services/fees";
import { readReview, issue, decide } from "./review";
import { schoolName, snapshot } from "./store";
import { access, actorId } from "@/services/staff-access";
import "@/features/settings/settings.css";
import "./management.css";
export function Authorize({ reference }: { reference: string }) {
  const [r, set] = useState<ReturnType<typeof readReview>>(null),
    [action, choose] = useState<"Approve" | "Reject">(),
    [code, input] = useState(""),
    [reason, note] = useState(""),
    [until, limit] = useState(0),
    [err, fail] = useState("");
  useEffect(() => {
    const refresh = () => set(readReview(reference));
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [reference]);
  function start(a: "Approve" | "Reject", resend = false) {
    try {
      limit(issue(reference, a, resend));
      choose(a);
      input("");
      fail("");
    } catch (e) {
      fail(message(e));
    }
  }
  return (
    <main className="mg-authorize">
      <section className="panel set-card">
        <header>
          <GraduationCap />
          <h2>{schoolName()}</h2>
          <small>Financial Authorization Request</small>
        </header>
        {!r ? (
          <>
            <h1>Request unavailable</h1>
            <p>
              Open the current request-specific link from your registered
              authorization channel.
            </p>
          </>
        ) : (
          <>
            <small>Development-only independent review · {r.id}</small>
            <h1>
              {r.status === "Approved" && (
                <CircleCheck className="mg-approved" aria-hidden="true" />
              )}
              {r.status === "Pending"
                ? action
                  ? "Verify your decision"
                  : r.kind
                : r.status === "Expired"
                  ? "This authorization request has expired."
                  : "Request " + r.status}
            </h1>
            <Row title="Financial record" detail={r.record + " · " + r.date} />
            <Row title="Requested by" detail={r.by} />
            <Row title="Original information" detail={r.original} />
            <Row title="Proposed change" detail={r.proposal} />
            <Row title="Reason" detail={r.reason} />
            <Row title="Execution status" detail={r.application} />
            {r.status === "Approved" &&
              r.kind === "Fee structure revision" &&
              r.application !== "Applied" && (
                <Button
                  onClick={() => {
                    try {
                      applyRevision(r.record, reference);
                      fail("");
                    } catch (error) {
                      fail(message(error));
                    }
                    set(readReview(reference));
                  }}
                >
                  Apply authorized revision
                </Button>
              )}
            {r.status === "Rejected" && (
              <p>The original financial record remains unchanged.</p>
            )}
            {r.status !== "Pending" && (
              <Row title="Decision time" detail={r.at} />
            )}
            {r.status === "Pending" && !action && (
              <div className="actions">
                <Button onClick={() => start("Reject")}>Reject Request</Button>
                <Button variant="default" onClick={() => start("Approve")}>
                  Approve Request
                </Button>
              </div>
            )}
            {r.status === "Pending" && action && (
              <form
                className="set-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  try {
                    set(decide(reference, action, code, reason));
                    choose(undefined);
                    input("");
                    fail("");
                  } catch (e) {
                    fail(message(e));
                    input("");
                  }
                }}
              >
                <ShieldCheck />
                <p>
                  {snapshot().contacts.Correspondent.mobile} · Expires{" "}
                  {new Date(until).toLocaleTimeString()}
                </p>
                <Field title="Demo verification · enter six sample digits">
                  <input
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => input(e.target.value)}
                  />
                </Field>
                {action === "Reject" && (
                  <Field title="Reason for rejection">
                    <textarea
                      required
                      value={reason}
                      onChange={(e) => note(e.target.value)}
                    />
                  </Field>
                )}
                <small>
                  No SMS is sent. Verification is simulated in this independent
                  development fixture.
                </small>
                <Button type="submit" variant="default">
                  Verify &amp; {action}
                </Button>
                <Button onClick={() => start(action, true)}>Resend Code</Button>
                <Button
                  onClick={() => {
                    choose(undefined);
                    input("");
                  }}
                >
                  Return to request details
                </Button>
              </form>
            )}
            {r.status === "Approved" &&
              access
                .snapshot()
                .requests.some(
                  (x) =>
                    x.id === reference &&
                    x.destination &&
                    !x.destination.applied,
                ) && (
                <Button
                  onClick={() => {
                    try {
                      access.command(actorId, {
                        action: "verifyDestination",
                        id: reference,
                      });
                      set(readReview(reference));
                    } catch (e) {
                      fail(message(e));
                    }
                  }}
                >
                  Simulate replacement verification and apply
                </Button>
              )}
          </>
        )}
        {err && <p role="alert">{err}</p>}
      </section>
    </main>
  );
}
