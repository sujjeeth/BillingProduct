"use client";
import { AcademicTransition } from "@/features/operations/transition";
import { requestDeparture } from "@/lib/navigation-guard";
import { useState } from "react";
import { ArrowUp, ArrowDown, Plus } from "lucide-react";
import { Button, Modal } from "@/components/ui/primitives";
import {
  type AcademicYear,
  type Classification,
  type Item,
  type ListKind,
  type SchoolConfig,
} from "@/config/settings";
import {
  saveYear,
  saveClasses,
  saveList,
  classUsage,
} from "@/services/settings";
import { Categories as FeeCategories } from "@/features/fees/management";
import { Categories as ExpenseCategories } from "@/features/expenses/dialogs";
import { expenseSnapshot, subscribeExpenses } from "@/services/expense-store";
import { useSyncExternalStore } from "react";
import { Card, Field, Row, Editor, message } from "./shared";
import { toast } from "sonner";
function YearDialog({
  year,
  s,
  close,
}: {
  year: AcademicYear;
  s: SchoolConfig;
  close: () => void;
}) {
  const [v, set] = useState(year),
    [version] = useState(s.version),
    [err, fail] = useState("");
  return (
    <Modal
      title={year.id ? "Edit academic year" : "New academic year"}
      onClose={close}
    >
      <form
        className="dialog-body set-form"
        onSubmit={(e) => {
          e.preventDefault();
          try {
            saveYear(v, version);
            toast.success("Academic year draft saved");
            close();
          } catch (e) {
            fail(message(e));
          }
        }}
      >
        {(["name", "start", "end"] as const).map((k, i) => (
          <Field
            key={k}
            title={["Academic year name", "Start date", "End date"][i]}
          >
            <input
              required
              type={i ? "date" : "text"}
              value={v[k]}
              onChange={(e) => set({ ...v, [k]: e.target.value })}
            />
          </Field>
        ))}
        {err && <p role="alert">{err}</p>}
        <Button type="submit" variant="default">
          Save draft
        </Button>
      </form>
    </Modal>
  );
}
export function Academic({
  s,
  review,
}: {
  s: SchoolConfig;
  review: (v: string) => void;
}) {
  const [year, edit] = useState<AcademicYear>(),
    [classes, manage] = useState(false);
  return (
    <>
      <Card
        title="Academic years"
        hint={
          "Active academic year · " +
          s.academic.find((y) => y.status === "Active")?.name
        }
      >
        {s.academic.map((y) => (
          <Row key={y.id} title={y.name} detail={y.start + " — " + y.end}>
            <span className="set-tag">{y.status}</span>
            {y.status === "Draft" && (
              <Button onClick={() => edit(y)}>Edit</Button>
            )}
          </Row>
        ))}
        <Button
          onClick={() =>
            edit({ id: "", name: "", start: "", end: "", status: "Draft" })
          }
        >
          <Plus size={14} />
          New academic year
        </Button>
      </Card>
      <Card
        title="Classes & sections"
        hint={s.classes.filter((c) => c.active).length + " active classes"}
      >
        <div className="set-chips">
          {s.classes.map((c) => (
            <span key={c.id}>
              {c.name} · {c.sections.join("/")}
            </span>
          ))}
        </div>
        <Button onClick={() => manage(true)}>Manage classes & sections</Button>
      </Card>
      <AcademicTransition/>
      <Card
        title="Academic year activation"
        hint="Review enrollments, outstanding fees and fee structure readiness before requesting activation."
      >
        {s.academic
          .filter((y) => y.status === "Draft")
          .map((y) => (
            <Row key={y.id} title={y.name}>
              <Button onClick={() => review(y.id)}>Review activation</Button>
            </Row>
          ))}
        {!s.academic.some((y) => y.status === "Draft") && (
          <small>Create a draft academic year to begin a transition.</small>
        )}
      </Card>
      {year && <YearDialog year={year} s={s} close={() => edit(undefined)} />}{" "}
      {classes && (
        <Modal
          title="Classes & sections"
          kind="student-sheet"
          onClose={() => requestDeparture(() => manage(false))}
        >
          <div className="dialog-body set-scroll">
            <Directory key={s.version} s={s} />
          </div>
        </Modal>
      )}
    </>
  );
}
function Directory({ s, kind }: { s: SchoolConfig; kind?: ListKind }) {
  type Entry = Item | Classification;
  return (
    <Editor<Entry[]>
      initial={kind ? s.lists[kind] : s.classes}
      version={s.version}
      save={(v, n) =>
        kind ? saveList(kind, v, n) : saveClasses(v as Classification[], n)
      }
    >
      {(v, set) => {
        const update = (id: string, patch: Partial<Classification>) =>
          set(v.map((x) => (x.id === id ? { ...x, ...patch } : x)));
        const move = (i: number, d: number) => {
          const next = [...v];
          [next[i], next[i + d]] = [next[i + d], next[i]];
          set(next);
        };
        return (
          <>
            {v.map((x, i) => (
              <div className="set-entry" key={x.id}>
                <Field title={kind ? "Category name" : "Class name"}>
                  <input
                    value={x.name}
                    onChange={(e) => update(x.id, { name: e.target.value })}
                  />
                </Field>
                {"sections" in x && (
                  <Field
                    title={"Sections · " + classUsage(x.id) + " enrollments"}
                  >
                    <input
                      value={x.sections.join(",")}
                      onChange={(e) =>
                        update(x.id, {
                          sections: e.target.value
                            .split(",")
                            .map((a) => a.trim()),
                        })
                      }
                    />
                  </Field>
                )}
                <div className="actions">
                  <label>
                    <input
                      type="checkbox"
                      checked={x.active}
                      onChange={(e) =>
                        update(x.id, { active: e.target.checked })
                      }
                    />{" "}
                    Active
                  </label>
                  <Button
                    aria-label={"Move " + x.name + " up"}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp size={14} />
                  </Button>
                  <Button
                    aria-label={"Move " + x.name + " down"}
                    disabled={i === v.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown size={14} />
                  </Button>
                </div>
              </div>
            ))}
            <Button
              onClick={() =>
                set([
                  ...v,
                  {
                    id: crypto.randomUUID(),
                    name: "",
                    active: true,
                    ...(!kind ? { sections: ["A"] } : {}),
                  },
                ])
              }
            >
              <Plus size={14} />
              {kind ? "Add category" : "Add class"}
            </Button>
          </>
        );
      }}
    </Editor>
  );
}
export function Categories({ s }: { s: SchoolConfig }) {
  const [kind, choose] = useState(""),
    expense = useSyncExternalStore(
      subscribeExpenses,
      expenseSnapshot,
      expenseSnapshot,
    );
  return (
    <Card
      title="Financial categories"
      hint="Manage the classifications used when recording new transactions."
    >
      {[
        "Fee categories",
        "Direct operating expenses",
        ...Object.keys(s.lists),
      ].map((k) => (
        <Row key={k} title={k}>
          <Button onClick={() => choose(k)}>Manage</Button>
        </Row>
      ))}
      {kind === "Fee categories" ? (
        <FeeCategories close={() => choose("")} />
      ) : kind === "Direct operating expenses" ? (
        <ExpenseCategories
          items={expense.categories}
          close={() => choose("")}
        />
      ) : (
        kind && (
          <Modal
            title={kind}
            kind="student-sheet"
            onClose={() => requestDeparture(() => choose(""))}
          >
            <div className="dialog-body set-scroll">
              <Directory key={s.version} s={s} kind={kind as ListKind} />
            </div>
          </Modal>
        )
      )}
    </Card>
  );
}
