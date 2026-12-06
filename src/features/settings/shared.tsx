"use client";
import { schoolConfig } from "@/config/settings";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Modal } from "@/components/ui/primitives";
import { usePaymentGuard } from "@/features/collections/guard";
import { toast } from "sonner";
import { ZodError } from "zod";
export const message = (e: unknown) =>
  e instanceof ZodError
    ? e.issues.map((i) => i.path.join(" ") + ": " + i.message).join(" · ")
    : e instanceof Error
      ? e.message
      : "The change could not be saved.";
export function Card({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="panel set-card">
      <header>
        <h3>{title}</h3>
        {hint && <p>{hint}</p>}
      </header>
      {children}
    </section>
  );
}
export function Field({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <label className="set-field">
      <span>{title}</span>
      {children}
    </label>
  );
}
export function Row({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children?: ReactNode;
}) {
  return (
    <div className="set-row">
      <div>
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}
export function Switch({
  title,
  detail,
  on,
  change,
}: {
  title: string;
  detail?: string;
  on: boolean;
  change: () => void;
}) {
  return (
    <Row title={title} detail={detail}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        className="set-switch"
        onClick={change}
      >
        <i />
      </button>
    </Row>
  );
}
export function Editor<T>({
  initial,
  version,
  save,
  children,
}: {
  initial: T;
  version: number;
  save: (v: T, version: number) => void;
  children: (v: T, set: (v: T) => void) => ReactNode;
}) {
  const [base, baseline] = useState({ value: initial, version }),
    [draft, set] = useState(initial),
    [error, fail] = useState(""),
    guard = usePaymentGuard(),
    dirty = JSON.stringify(draft) !== JSON.stringify(base.value);
  // An untouched section can adopt a newer shared version. Keep dirty drafts for explicit conflict resolution.
  if (!dirty && version !== base.version && version !== 0) {
    baseline({ value: initial, version });
    set(initial);
  }
  const { setDirty } = guard;
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
  function commit() {
    try {
      save(draft, base.version);
      guard.setDirty(false);
      baseline({ value: draft, version: schoolConfig().version });
      fail("");
      toast.success("Changes saved");
      return true;
    } catch (e) {
      fail(message(e));
      return false;
    }
  }
  function reset() {
    baseline({ value: initial, version });
    set(initial);
    fail("");
    guard.setDirty(false);
  }
  return (
    <>
      <form
        className="set-form"
        onSubmit={(e) => {
          e.preventDefault();
          commit();
        }}
      >
        {children(draft, set)}
        {error && (
          <p role="alert" className="set-error">
            {error}
          </p>
        )}
        <div className="set-save">
          <span>{dirty ? "Unsaved changes" : "All changes saved"}</span>
          <Button disabled={!dirty} onClick={reset}>
            Discard Changes
          </Button>
          <Button type="submit" variant="default" disabled={!dirty}>
            Save Changes
          </Button>
        </div>
      </form>
      {guard.asking && (
        <Modal title="Unsaved changes" onClose={guard.cancel}>
          <div className="dialog-body">
            <p>Save your changes before leaving this section?</p>
            <div className="actions">
              <Button onClick={guard.cancel}>Continue editing</Button>
              <Button
                onClick={() => {
                  reset();
                  guard.discard();
                }}
              >
                Discard
              </Button>
              <Button
                variant="default"
                onClick={() => {
                  if (commit()) guard.discard();
                  else guard.cancel();
                }}
              >
                Save and leave
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
