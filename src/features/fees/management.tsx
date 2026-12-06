"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus } from "lucide-react";
import { Button, Badge, Modal } from "@/components/ui/primitives";
import { copyDrafts, saveCategory } from "@/services/fees";
import { years, money, type Year } from "@/lib/finance";
import {
  copyToYear,
  mandatory,
  optional,
  type Category,
  type Configuration,
} from "./model";
import { Field, message, useCatalog } from "./shared";
export function Categories({ close }: { close: () => void }) {
  const { categories } = useCatalog(),
    [q, search] = useState(""),
    [form, edit] = useState<Category | null>(null),
    [error, setError] = useState("");
  return (
    <Modal
      kind="form-drawer fee-drawer"
      title="Manage categories"
      description="School-wide fee categories"
      onClose={close}
    >
      <div className="fee-scroll fee-stack">
        <div className="fee-inline">
          <Field title="Search categories">
            <input value={q} onChange={(e) => search(e.target.value)} />
          </Field>
          <Button
            onClick={() => {
              edit({ id: "", name: "", description: "", active: true });
              setError("");
            }}
          >
            <Plus size={15} />
            Add category
          </Button>
        </div>
        {form && (
          <form
            className="fee-inset fee-stack"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                saveCategory(form);
                toast.success(
                  form.id ? "Category updated." : "Fee category added.",
                );
                edit(null);
                setError("");
              } catch (ex) {
                setError(message(ex));
              }
            }}
          >
            <Field title="Category name">
              <input
                autoFocus
                value={form.name}
                onChange={(e) => edit({ ...form, name: e.target.value })}
              />
            </Field>
            <Field title="Description (optional)">
              <input
                value={form.description}
                onChange={(e) => edit({ ...form, description: e.target.value })}
              />
            </Field>
            <Field title="Category status">
              <select
                value={form.active ? "Active" : "Inactive"}
                onChange={(e) =>
                  edit({ ...form, active: e.target.value === "Active" })
                }
              >
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </Field>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <div className="actions">
              <Button onClick={() => edit(null)}>Cancel</Button>
              <Button type="submit" variant="default">
                Save category
              </Button>
            </div>
          </form>
        )}
        {categories
          .filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()))
          .map((c) => (
            <div key={c.id} className="fee-line">
              <span>
                <b>{c.name}</b>
                {c.description && <small>{c.description}</small>}
              </span>
              <Badge tone={c.active ? "green" : "gray"}>
                {c.active ? "Active" : "Inactive"}
              </Badge>
              <button
                className="icon-btn"
                aria-label={"Edit " + c.name}
                onClick={() => {
                  edit({ ...c });
                  setError("");
                }}
              >
                <Pencil size={15} />
              </button>
            </div>
          ))}
        {!categories.some((c) =>
          c.name.toLowerCase().includes(q.trim().toLowerCase()),
        ) && <p>No matching categories.</p>}
      </div>
    </Modal>
  );
}
export function CopyYear({
  year,
  close,
  onSaved,
}: {
  year: Year;
  close: () => void;
  onSaved: (year: Year) => void;
}) {
  const { structures, categories } = useCatalog(),
    [target, setTarget] = useState<Year>(year),
    [source, setSource] = useState<Year>(years.find((y) => y !== year)!),
    [selected, select] = useState<string[]>([]),
    [drafts, setDrafts] = useState<Configuration[] | null>(null),
    [error, setError] = useState("");
  const candidates = structures.filter(
    (s) => s.year === source && s.status === "Active",
  );
  function update(i: number, patch: Partial<Configuration>) {
    setDrafts(drafts!.map((c, n) => (n === i ? { ...c, ...patch } : c)));
  }
  return (
    <Modal
      kind="form-drawer fee-drawer"
      title="Copy academic year"
      description="Reuse fee components and schedules as new drafts."
      onClose={close}
    >
      <div className="fee-scroll fee-stack">
        {!drafts ? (
          <>
            <div className="fee-inline">
              {[
                {
                  label: "Source academic year",
                  value: source,
                  change: setSource,
                },
                {
                  label: "Target academic year",
                  value: target,
                  change: setTarget,
                },
              ].map((f) => (
                <Field key={f.label} title={f.label}>
                  <select
                    value={f.value}
                    onChange={(e) => {
                      f.change(e.target.value as Year);
                      select([]);
                      setError("");
                    }}
                  >
                    {years.map((y) => (
                      <option key={y}>{y}</option>
                    ))}
                  </select>
                </Field>
              ))}
            </div>
            <h3>Select active structures</h3>
            {candidates.map((s) => (
              <label className="fee-checkline" key={s.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(s.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, s.id]
                        : selected.filter((id) => id !== s.id),
                    )
                  }
                />
                <span>{s.name}</span>
                <b>{money(mandatory(s))}</b>
              </label>
            ))}
          </>
        ) : (
          <>
            <p>
              Review the components and update due dates for {target}. Student
              records and assignments stay in their original year.
            </p>
            {drafts.map((c, i) => (
              <div className="fee-inset fee-stack" key={i}>
                <h3>{c.name}</h3>
                <p>
                  {money(mandatory(c))} mandatory · {money(optional(c))}{" "}
                  optional
                </p>
                {c.components.map((f) => (
                  <div className="fee-line" key={f.category}>
                    <span>
                      {categories.find((cat) => cat.id === f.category)?.name} ·{" "}
                      {f.optional ? "Optional" : "Mandatory"}
                    </span>
                    <b>{money(f.amount)}</b>
                  </div>
                ))}
                {c.schedule.map((r, n) => (
                  <Field title={r.name + " · " + money(r.amount)} key={n}>
                    <input
                      aria-label={c.name + " " + r.name + " due date"}
                      type="date"
                      value={r.due}
                      onChange={(e) =>
                        update(i, {
                          schedule: c.schedule.map((s, k) =>
                            k === n ? { ...s, due: e.target.value } : s,
                          ),
                        })
                      }
                    />
                  </Field>
                ))}
                {c.components
                  .filter((f) => f.optional)
                  .map((f) => (
                    <Field
                      key={f.category}
                      title={
                        categories.find((cat) => cat.id === f.category)?.name +
                        " due date"
                      }
                    >
                      <input
                        type="date"
                        value={f.due}
                        onChange={(e) =>
                          update(i, {
                            components: c.components.map((x) =>
                              x.category === f.category
                                ? { ...x, due: e.target.value }
                                : x,
                            ),
                          })
                        }
                      />
                    </Field>
                  ))}
              </div>
            ))}
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
      <footer className="form-footer">
        <Button onClick={() => (drafts ? setDrafts(null) : close())}>
          {drafts ? "Back" : "Cancel"}
        </Button>
        <Button
          variant="default"
          disabled={!selected.length}
          onClick={() => {
            try {
              if (source >= target)
                throw Error(
                  "The target year must follow the source academic year.",
                );
              if (!drafts) {
                setDrafts(
                  candidates
                    .filter((s) => selected.includes(s.id))
                    .map((s) => copyToYear(s, target)),
                );
                setError("");
                return;
              }
              copyDrafts(drafts);
              toast.success(drafts.length + " draft(s) copied.");
              onSaved(target);
            } catch (e) {
              setError(message(e));
            }
          }}
        >
          {drafts ? "Save copied drafts" : "Review copies"}
        </Button>
      </footer>
    </Modal>
  );
}
