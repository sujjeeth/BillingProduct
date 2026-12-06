"use client";
import { useState, useSyncExternalStore, useEffect } from "react";
import { permitted } from "@/services/staff-access";
import { Restricted } from "@/features/access/shared";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Button, Badge } from "@/components/ui/primitives";
import { Field, message } from "@/features/fees/shared";
import {
  treasurySnapshot,
  subscribeTreasury,
  day,
} from "@/services/treasury-store";
import {
  getDay,
  simulateDecision,
  expireDue,
  mail,
} from "@/services/daily-closing";
import { Totals, AccountFacts } from "./dialogs";
export function Simulator() {
  const params = useSearchParams(),
    date = params.get("date") || day,
    id = params.get("request"),
    router = useRouter();
  useSyncExternalStore(subscribeTreasury, treasurySnapshot, treasurySnapshot);
  const d = getDay(date),
    r = d.requests.find((x) => x.id === id),
    [verified, set] = useState(false),
    [reason, note] = useState(""),
    [failure, setFail] = useState(false),
    [error, err] = useState("");
  useEffect(() => {
    expireDue();
    const t = setInterval(expireDue, 1000);
    return () => clearInterval(t);
  }, []);
  if (id ? !permitted("closing.authorize") : !permitted("closing.request"))
    return <Restricted />;
  function decide(action: "Reject" | "Approve" | "Expire") {
    if (!r) return;
    try {
      simulateDecision(date, r.id, action, verified, reason, failure);
      router.push(
        permitted("closing.authorize")
          ? "/dashboard"
          : "/daily-closing?date=" +
              date +
              (getDay(date).state === "Closed" && action === "Approve"
                ? "&closed=1"
                : "&request=" + r.id),
      );
    } catch (e) {
      err(message(e));
    }
  }
  return (
    <div className="dc-page dc-simulator">
      <Link
        href={
          permitted("closing.authorize")
            ? "/dashboard"
            : "/daily-closing?date=" + date
        }
      >
        ← Return to workspace
      </Link>
      <div className="page-head">
        <div>
          <h1>
            {id
              ? "Correspondent authorization simulator"
              : "Email provider simulator"}
          </h1>
          <p>Isolated test environment · Greenwood School · {date}</p>
        </div>
        <Badge tone="amber">Frontend simulation</Badge>
      </div>
      {id ? (
        r ? (
          <section className="panel dc-card">
            <h2>
              {r.kind} authorization · {r.id}
            </h2>
            <p>Registered school correspondent · •••• 6208</p>
            <Totals s={r.snapshot} />
            <AccountFacts s={r.snapshot} />
            <p>Exceptions · None</p>
            <p>Accountant remarks · {r.remarks || "—"}</p>
            <Badge>{r.status}</Badge>
            {r.status === "Pending" && (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={verified}
                    onChange={(e) => set(e.target.checked)}
                  />{" "}
                  Simulate independent OTP verification for {r.id}
                </label>
                <Field title="Rejection reason">
                  <input
                    value={reason}
                    onChange={(e) => note(e.target.value)}
                  />
                </Field>
                {r.kind === "Closing" && (
                  <label>
                    <input
                      type="checkbox"
                      checked={failure}
                      onChange={(e) => setFail(e.target.checked)}
                    />{" "}
                    Test a finalization failure after authorization
                  </label>
                )}
                <div className="actions">
                  <Button
                    variant="default"
                    disabled={!verified}
                    onClick={() => decide("Approve")}
                  >
                    Simulate Approval
                  </Button>
                  <Button disabled={!verified} onClick={() => decide("Reject")}>
                    Simulate Rejection
                  </Button>
                  <Button onClick={() => decide("Expire")}>
                    Simulate Expiry
                  </Button>
                </div>
              </>
            )}
          </section>
        ) : (
          <p>This request is unavailable in this demo session.</p>
        )
      ) : (
        <section className="panel dc-card">
          {(["openingMail", "closingMail"] as const).map((k) => (
            <div key={k}>
              <h2>{k === "openingMail" ? "Opening email" : "Closing email"}</h2>
              <Badge>{d[k]}</Badge>
              <div className="actions">
                {(d[k] === "Queued"
                  ? (["Submitted to Email Provider", "Failed"] as const)
                  : d[k] === "Submitted to Email Provider"
                    ? (["Delivered", "Failed"] as const)
                    : []
                ).map((v) => (
                  <Button
                    key={v}
                    onClick={() => {
                      try {
                        mail(date, k, v);
                      } catch (e) {
                        err(message(e));
                      }
                    }}
                  >
                    Simulate {v}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
