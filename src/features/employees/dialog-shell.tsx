"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Modal, Button } from "@/components/ui/primitives";
import { usePaymentGuard } from "@/features/collections/guard";
import { message } from "@/features/fees/shared";
import { toast } from "sonner";
export function useSave() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(
    work: () => unknown | Promise<unknown>,
    success: string,
    done: () => void,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
      toast.success(success);
      done();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, run };
}
export function Editor({
  title,
  dirty,
  busy = false,
  close,
  children,
  submit,
  label,
  error,
  drawer = true,
}: {
  title: string;
  dirty: boolean;
  busy?: boolean;
  close: () => void;
  children: ReactNode;
  submit: () => void;
  label: string;
  error?: string;
  drawer?: boolean;
}) {
  const guard = usePaymentGuard(),
    { setDirty, setBusy } = guard;
  useEffect(() => {
    setDirty(dirty);
    setBusy(busy);
  }, [dirty, busy, setDirty, setBusy]);
  const cancel = () => guard.attempt(close);
  return (
    <>
      <Modal
        title={title}
        kind={
          drawer
            ? "student-sheet ledger-sheet emp-sheet"
            : "ledger-confirm emp-modal"
        }
        onClose={cancel}
      >
        <form
          className="emp-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="emp-scroll">
            {children}
            {error && (
              <p className="ledger-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <footer className="form-footer">
            <Button type="button" onClick={cancel} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="default" disabled={busy}>
              {busy ? "Saving…" : label}
            </Button>
          </footer>
        </form>
      </Modal>
      {guard.asking && (
        <Modal
          title="Discard unsaved changes?"
          kind="ledger-confirm"
          onClose={guard.cancel}
        >
          <div className="dialog-body">
            Discard your edits to this employee record?
          </div>
          <footer className="form-footer">
            <Button onClick={guard.cancel}>Keep editing</Button>
            <Button onClick={guard.discard}>Discard changes</Button>
          </footer>
        </Modal>
      )}
    </>
  );
}
