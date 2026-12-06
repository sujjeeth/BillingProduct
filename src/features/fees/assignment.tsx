"use client";
import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge, Button, Modal } from "@/components/ui/primitives";
import { money, type Student } from "@/lib/finance";
import { assignStudents, obligation } from "@/services/fees";
import { studentKey } from "@/services/workspace";
import { assignmentState, eligible, type Structure } from "./model";
import { Field, Totals, message, useCatalog } from "./shared";
export function Assignment({
  s,
  students,
  close,
}: {
  s: Structure;
  students: Student[];
  close: () => void;
}) {
  const client = useQueryClient(),
    { categories } = useCatalog(),
    [grade, setGrade] = useState(""),
    [section, setSection] = useState(""),
    [query, search] = useState(""),
    [selection, setSelection] = useState(new Map<string, string[]>()),
    [review, setReview] = useState(false),
    [error, setError] = useState("");
  const roster = eligible(s, students),
    visible = roster.filter(
      (r) =>
        (!grade || grade === r.grade) &&
        (!section || section === r.section) &&
        (r.name + " " + r.admission)
          .toLowerCase()
          .includes(query.toLowerCase()),
    ),
    selectable = visible.filter((r) => assignmentState(s, r) === "Unassigned"),
    options = s.components.filter((c) => c.optional);
  const selected = roster.filter((r) => selection.has(r.id)),
    sum = selected.reduce(
      (n, r) => n + obligation(s, selection.get(r.id)!).assigned,
      0,
    );
  function toggle(rows: Student[], on: boolean) {
    const next = new Map(selection);
    rows.forEach((r) => {
      if (on) {
        if (!next.has(r.id)) next.set(r.id, []);
      } else next.delete(r.id);
    });
    setSelection(next);
  }
  return (
    <Modal
      kind="form-drawer fee-drawer"
      title="Assign students"
      description={s.name + " · AY " + s.year + " · v" + s.version}
      onClose={close}
    >
      <div className="fee-scroll fee-stack">
        <Totals
          items={[
            ["Eligible", String(roster.length)],
            ["Selected", String(selection.size)],
            [
              "Already assigned",
              String(
                roster.filter((r) => assignmentState(s, r) === "Assigned")
                  .length,
              ),
            ],
            [
              "Require review",
              String(
                roster.filter(
                  (r) => assignmentState(s, r) === "Review required",
                ).length,
              ),
            ],
          ]}
        />
        <div className="fee-filters">
          <Field title="Student search">
            <input
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Name or admission no."
            />
          </Field>
          <Field title="Class">
            <select value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="">All classes</option>
              {s.grades.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </Field>
          <Field title="Section">
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
            >
              <option value="">All sections</option>
              {["A", "B", "C"].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </Field>
        </div>
        <label className="fee-checkline">
          <input
            type="checkbox"
            checked={
              !!selectable.length &&
              selectable.every((r) => selection.has(r.id))
            }
            disabled={!selectable.length}
            onChange={(e) => toggle(selectable, e.target.checked)}
          />
          Select all eligible in this view
        </label>
        {visible.map((r) => {
          const state = assignmentState(s, r),
            chosen = selection.get(r.id);
          return (
            <div className="assign-row" key={r.id}>
              <label className="fee-checkline">
                <input
                  type="checkbox"
                  aria-label={"Select " + r.admission}
                  checked={!!chosen}
                  disabled={state !== "Unassigned"}
                  onChange={(e) => toggle([r], e.target.checked)}
                />
                <span>
                  <b>{r.name}</b>
                  <small>
                    {r.admission} · {r.grade} – {r.section}
                  </small>
                </span>
                <Badge
                  tone={
                    state === "Assigned"
                      ? "green"
                      : state === "Review required"
                        ? "amber"
                        : "gray"
                  }
                >
                  {state}
                </Badge>
              </label>
              {chosen && (
                <div className="optional-choices">
                  {options.map((f) => (
                    <label key={f.category}>
                      <input
                        type="checkbox"
                        checked={chosen.includes(f.category)}
                        onChange={(e) =>
                          setSelection(
                            new Map(selection).set(
                              r.id,
                              e.target.checked
                                ? [...chosen, f.category]
                                : chosen.filter((id) => id !== f.category),
                            ),
                          )
                        }
                      />
                      {categories.find((c) => c.id === f.category)?.name} (+
                      {money(f.amount)})
                    </label>
                  ))}
                  <b>{money(obligation(s, chosen).assigned)}</b>
                </div>
              )}
              {state === "Review required" && (
                <Link href={"/students?student=" + r.id} className="text-link">
                  Review student finances
                </Link>
              )}
            </div>
          );
        })}
        {!visible.length && <p>No matching eligible students.</p>}
        <p>
          For individual concessions, review the student’s financial record
          before assignment.
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
      <footer className="form-footer">
        <b>{money(sum)}</b>
        <Button
          variant="default"
          disabled={!selection.size}
          onClick={() => setReview(true)}
        >
          Review assignment
        </Button>
      </footer>
      {review && (
        <Modal
          title="Confirm student assignments"
          description="These amounts will be added to the selected demo student records."
          onClose={() => setReview(false)}
        >
          <div className="dialog-body">
            {selected.map((r) => (
              <div className="fee-line" key={r.id}>
                <span>
                  {r.name}
                  <small>{r.admission}</small>
                </span>
                <b>{money(obligation(s, selection.get(r.id)!).assigned)}</b>
              </div>
            ))}
            <Totals items={[["Total obligations", money(sum)]]} />
            <div className="actions">
              <Button onClick={() => setReview(false)}>Back</Button>
              <Button
                variant="default"
                onClick={() => {
                  try {
                    client.setQueryData(
                      studentKey(s.year),
                      assignStudents(s.id, selection),
                    );
                    toast.success("Student fee assignments completed.");
                    close();
                  } catch (e) {
                    setError(message(e));
                    setReview(false);
                  }
                }}
              >
                Confirm assignment
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
