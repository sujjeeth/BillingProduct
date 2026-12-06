"use client";
import { useState } from "react";
import { Modal, Button } from "@/components/ui/primitives";
import { access, actorId } from "@/services/staff-access";
import { snapshot } from "./store";
type Details = {
  kind: string;
  record: string;
  original: string;
  proposed: string;
  reason: string;
  explanation?: string;
  evidence?: string;
};
export function useApprovalReview(cancel: () => void) {
  const [item, set] = useState<{
    details: Details;
    resolve: (ok: boolean) => void;
  }>();
  function review(details: Details) {
    return new Promise<boolean>((resolve) => set({ details, resolve }));
  }
  function finish(ok: boolean) {
    item?.resolve(ok);
    set(undefined);
  }
  const d = item?.details,
    c = snapshot().contacts.Correspondent;
  const dialog = d && (
    <Modal
      kind="mg-review-dialog"
      title="Review financial authorization request"
      onClose={() => finish(false)}
    >
      <div className="dialog-body">
        <h3>{d.kind}</h3>
        <dl className="facts">
          {[
            ["Financial record", d.record],
            ["Original value", d.original],
            ["Proposed change", d.proposed],
            ["Reason", d.reason],
            ["Supporting explanation", d.explanation],
            ["Evidence reference", d.evidence],
            ["Requested by", access.member(actorId)?.name],
            ["Independent authorizer", c.name + " · " + c.mobile],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
        <p>
          Submission creates a pending request. Posting follows successful
          independent authorization.
        </p>
        <div className="actions">
          <Button
            onClick={() => {
              finish(false);
              cancel();
            }}
          >
            Cancel
          </Button>
          <Button onClick={() => finish(false)}>Back to Edit</Button>
          <Button variant="default" onClick={() => finish(true)}>
            Submit for Approval
          </Button>
        </div>
      </div>
    </Modal>
  );
  return { review, dialog };
}
