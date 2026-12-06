"use client";
import { sourceRequest } from "./financial-requests";
import { commit, treasurySnapshot } from "@/services/treasury-store";
import { useState, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { Button, Modal } from "@/components/ui/primitives";
import { snapshot, subscribe, queue, audit, delivery } from "./store";
import {
  access,
  actorId,
  permitted,
  submitAccess,
} from "@/services/staff-access";
import { getDay, withdraw, resend } from "@/services/daily-closing";
import { toast } from "sonner";
export function ApprovalInfo({
  reference,
  date,
  created,
}: {
  reference: string;
  date?: string;
  created?: string;
}) {
  const d = useSyncExternalStore(subscribe, snapshot, snapshot),
    [view, V] = useState(false),
    [time, setTime] = useState(0);
  const notification = d.events.find(
      (e) => e.ref === reference && e.kind === "Financial approval request",
    ),
    r = access.snapshot().requests.find((r) => r.id === reference),
    closing = date
      ? getDay(date).requests.find((x) => x.id === reference)
      : null,
    treasury = treasurySnapshot().requests.find((x) => x.id === reference),
    financial = view && !closing && !r ? sourceRequest(reference) : null,
    expires =
      closing?.expires ||
      (created || notification
        ? Date.parse(created || notification!.at) +
          (treasury?.kind === "Daily opening" ? 900000 : 7 * 86400000)
        : 0);
  useEffect(() => {
    if (!view || !expires || expires <= time) return;
    const timer = window.setTimeout(() => setTime(Date.now()), Math.min(expires - time, 86400000));
    return () => window.clearTimeout(timer);
  }, [expires, time, view]);
  const expired = expires > 0 && time >= expires;
  async function action(op: "withdraw" | "resend", requestedAt: number) {
    try {
      if (!permitted("staff.manage")) throw Error("Access restricted.");
      if (expires && requestedAt >= expires) throw Error("This request has expired.");
      if (op === "withdraw") {
        if (r) await submitAccess({ action: "withdrawRequest", id: r.id });
        else if (closing && date) withdraw(date, reference);
        else if (financial && financial.status === "Pending") {
          financial.update("Cancelled");
          audit("Request withdrawn", reference);
        } else if (treasury?.kind === "Daily opening") {
          commit(
            {
              requests: treasurySnapshot().requests.filter(
                (x) => x.id !== reference,
              ),
            },
            "Opening request withdrawn",
            reference,
            treasury.date,
          );
          audit("Request withdrawn", reference);
        } else return;
      } else {
        if (notification && notification.attempts.at(-1)?.status !== "Failed")
          throw Error(
            "An active or uncertain attempt must be reconciled first.",
          );
        if (closing && date) resend(date, reference);
        if (notification) delivery(notification.id, "retry");
        else
          queue(
            "Financial approval request",
            reference,
            "Authorization reminder",
            reference,
            { key: crypto.randomUUID() },
          );
        audit("Authorization reminder queued", reference);
      }
      V(false);
      toast.success(
        op === "withdraw" ? "Request withdrawn" : "Reminder queued",
      );
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <>
      <Button onClick={() => {setTime(Date.now()); V(true);}}>View request</Button>
      {view && (
        <Modal title="Financial approval request" onClose={() => V(false)}>
          <div className="dialog-body set-form">
            <strong>{reference}</strong>
            <p>
              {r?.kind ||
                closing?.kind ||
                treasury?.kind ||
                financial?.kind ||
                "Financial authorization"}{" "}
              · {expired ? "Expired" : "Pending"}· Not Applied
            </p>
            <small>
              Requested by {r ? access.member(r.by)?.name : "Arun S"} ·{" "}
              {created ||
                closing?.created ||
                notification?.at ||
                "Time unavailable"}
            </small>
            <p>
              Related record ·{" "}
              {r?.target ||
                treasury?.target ||
                financial?.record ||
                date ||
                reference}
            </p>
            {(r?.proposal || treasury?.proposal || financial?.proposal) && (
              <p>
                Requested change ·{" "}
                {r?.proposal || treasury?.proposal || financial?.proposal}
              </p>
            )}
            <p>Correspondent · {d.contacts.Correspondent.mobile}</p>
            <p>
              Notification ·{" "}
              {notification?.attempts.at(-1)?.status || "Not Requested"}
            </p>
            {!!expires && (
              <small>Expires {new Date(expires).toLocaleString()}</small>
            )}
            <Link href={"/audit-logs?target=" + encodeURIComponent(reference)}>
              View audit history
            </Link>
            {!expired &&
              (r?.by === actorId ||
                closing ||
                financial ||
                treasury?.kind === "Daily opening") &&
              permitted("staff.manage") && (
                <Button onClick={() => action("withdraw", Date.now())}>
                  Withdraw request
                </Button>
              )}
            {!expired &&
              (!notification ||
                notification.attempts.at(-1)?.status === "Failed") && (
                <Button onClick={() => action("resend", Date.now())}>Request resend</Button>
              )}
            {permitted("access.authorize") && (
              <Link href={"/authorize/" + encodeURIComponent(reference)}>
                Open independent authorization
              </Link>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
