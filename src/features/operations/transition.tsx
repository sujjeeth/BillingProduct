"use client";
import { useState } from "react";
import { money } from "@/lib/finance";
import {
  requireInput,
  targetFees,
  transitionConfiguration,
  transitionPreview,
} from "@/services/school-operations";
import {
  outcomes,
  transitionRows,
  type Outcome,
  type TransitionInput,
  type Preview,
} from "./model";
import {
  Button,
  Choice,
  Drawer,
  Field,
  History,
  Load,
  Panel,
  Review,
  Steps,
  Submit,
  Table,
  Values,
  useResource,
  useSteps,
} from "./shared";
type Config = ReturnType<typeof transitionConfiguration>;
const steps = [
  "Academic years",
  "Class promotion mapping",
  "Student exceptions",
  "Target-year fees",
  "Transition preview",
  "Confirmation",
];
export function AcademicTransition() {
  const data = useResource("transition", [], transitionConfiguration),
    [view, open] = useState("");
  const c = data.data;
  return (
    <Panel title="Academic Year Transition">
      {!c ? (
        <Load error={data.error} retry={data.refetch} />
      ) : (
        <>
          <Values
            items={[
              [
                "Current academic year",
                c.source.name + " · " + c.source.status,
              ],
              ["Destination", c.targets[0].name + " · " + c.targets[0].status],
              ["Last completed transition", c.last],
              ["Prior-year balance at transition", money(c.arrears)],
              ...outcomes.map(
                (o) =>
                  [
                    o,
                    String(c.roster.filter((r) => r.outcome === o).length),
                  ] as [string, string],
              ),
            ]}
          />
          <div className="actions">
            <Button variant="default" onClick={() => open("configure")}>
              Configure Transition
            </Button>
            <Button onClick={() => open("preview")}>Preview Transition</Button>
            <Button onClick={() => open("history")}>
              View Transition History
            </Button>
          </div>
          {view === "history" && (
            <History
              kind="Academic transition"
              year={c.source.id}
              close={() => open("")}
            />
          )}
          {(view === "configure" || view === "preview") && (
            <Wizard
              c={c}
              initialPreview={view === "preview"}
              close={() => open("")}
            />
          )}
        </>
      )}
    </Panel>
  );
}
function Wizard({
  c,
  close,
  initialPreview,
}: {
  c: Config;
  close: () => void;
  initialPreview: boolean;
}) {
  const [v, set] = useState<TransitionInput>({
      source: c.source.id,
      destination: c.targets[0].id,
      mappings: c.mappings,
      exceptions: [],
      includeFees: false,
      optional: [],
    }),
    [inspect, setInspect] = useState(initialPreview),
    [query, search] = useState(""),
    [grade, filter] = useState(""),
    [section, sectionFilter] = useState(""),
    [outcome, show] = useState(""),
    [page, paginate] = useState(0),
    [p, preview] = useState<Preview>(),
    [reason, note] = useState(""),
    [ref, done] = useState("");
  const w = useSteps(steps.length),
    target = c.targets.find((y) => y.id === v.destination)!,
    structures = targetFees(v.destination);
  function patch(x: Partial<TransitionInput>) {
    set({ ...v, ...x });
    preview(undefined);
  }
  const rows = transitionRows(c.roster, v);
  const shown = rows.filter(
    (r) =>
      (r.name + " " + r.admission)
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!grade || r.grade === grade) &&
      (!section || r.currentSection === section) &&
      (!outcome || r.outcome === outcome),
  );
  function exception(
    r: (typeof rows)[number],
    changes: { outcome?: Outcome; to?: string; section?: string },
  ) {
    const result = {
      id: r.id,
      to: r.to,
      outcome: r.outcome,
      section: r.sectionTarget,
      ...changes,
    };
    if (changes.outcome && changes.outcome !== r.outcome) {
      result.section = "";
      result.to =
        changes.outcome === "Promote"
          ? v.mappings.find((m) => m.from === r.grade)?.to || ""
          : "";
    }
    if (result.outcome === "Repeat current class") result.to = r.grade;
    if (result.outcome === "Graduate") {
      result.to = "Graduated";
      result.section = "";
    }
    patch({
      exceptions: [...v.exceptions.filter((e) => e.id !== r.id), result],
    });
  }
  if (inspect)
    return (
      <Drawer title="Transition preview" close={close}>
        <Review p={transitionPreview(v)} />
        <Button onClick={() => setInspect(false)}>
          Configure exceptions and mappings
        </Button>
      </Drawer>
    );
  return (
    <Drawer title="Configure academic year transition" close={close}>
      {ref ? (
        <>
          <h3>Pending authorization</h3>
          <p>{ref} · The transition awaits independent review.</p>
          <Button onClick={close}>Close</Button>
        </>
      ) : (
        <>
          <Steps names={steps} step={w.step} />
          {w.step === 0 && (
            <>
              <Values
                items={[
                  ["Source year", c.source.name + " · " + c.source.status],
                ]}
              />
              <Choice
                label="Destination academic year"
                value={target.id}
                onChange={(destination) => patch({ destination })}
                options={c.targets.map((y) => y.id)}
              />
              <Values
                items={[
                  ["Start", target.start],
                  ["End", target.end],
                  [
                    "Readiness",
                    target.status + " · review mappings and exceptions",
                  ],
                ]}
              />
            </>
          )}
          {w.step === 1 && (
            <Table
              headers={[
                "Current class",
                "Destination class",
                "Eligible students",
                "Destination section",
                "Status",
              ]}
              rows={v.mappings.map((m, i) => {
                const update = (change: Partial<typeof m>) =>
                  patch({
                    mappings: v.mappings.map((x, j) =>
                      i === j ? { ...x, ...change } : x,
                    ),
                  });
                return [
                  m.from,
                  <Choice
                    key="class"
                    label={"Destination for " + m.from}
                    value={m.to}
                    onChange={(to) => update({ to, section: "" })}
                    options={[...c.classes.map((g) => g.name), "Graduated"]}
                  />,
                  c.roster.filter(
                    (r) => r.grade === m.from && r.outcome === "Promote",
                  ).length,
                  <Choice
                    key="section"
                    label={"Section for " + m.from}
                    value={m.section}
                    blank="Unassigned"
                    onChange={(section) => update({ section })}
                    options={
                      c.classes.find((g) => g.name === m.to)?.sections || []
                    }
                  />,
                  m.to === "Graduated"
                    ? "Graduation"
                    : m.section
                      ? "Mapped"
                      : "Section unassigned",
                ];
              })}
            />
          )}
          {w.step === 2 && (
            <>
              <div className="wf-grid">
                <Field title="Find student">
                  <input
                    value={query}
                    onChange={(e) => {
                      search(e.target.value);
                      paginate(0);
                    }}
                  />
                </Field>
                <Choice
                  label="Class filter"
                  blank="All"
                  options={c.classes.map((g) => g.name)}
                  value={grade}
                  onChange={(x) => {
                    filter(x);
                    paginate(0);
                  }}
                />
                <Choice
                  label="Section filter"
                  blank="All"
                  options={[...new Set(c.roster.map((r) => r.section))]}
                  value={section}
                  onChange={(x) => {
                    sectionFilter(x);
                    paginate(0);
                  }}
                />
                <Choice
                  label="Outcome filter"
                  value={outcome}
                  blank="All"
                  options={[...outcomes]}
                  onChange={(x) => {
                    show(x);
                    paginate(0);
                  }}
                />
              </div>
              <Table
                headers={[
                  "Student / admission",
                  "Current class",
                  "Outcome",
                  "Destination",
                  "Destination section",
                  "Review",
                ]}
                rows={shown
                  .slice(page * 8, page * 8 + 8)
                  .map((r) => [
                    r.name + " · " + r.admission,
                    r.grade + " " + r.currentSection,
                    <Choice
                      key="outcome"
                      label={"Outcome for " + r.admission}
                      options={[...outcomes]}
                      value={r.outcome}
                      onChange={(o) => exception(r, { outcome: o as Outcome })}
                    />,
                    <Choice
                      key="dest"
                      label={"Class for " + r.admission}
                      value={r.to}
                      onChange={(to) => exception(r, { to, section: "" })}
                      options={[...c.classes.map((g) => g.name), "Graduated"]}
                    />,
                    <Choice
                      key="sect"
                      label={"Section for " + r.admission}
                      value={r.sectionTarget}
                      blank="Unassigned"
                      onChange={(section) => exception(r, { section })}
                      options={
                        c.classes.find((g) => g.name === r.to)?.sections || []
                      }
                    />,
                    r.outcome === "Requires review"
                      ? "Needs review"
                      : "Reviewed",
                  ])}
              />
              <div className="actions">
                <Button disabled={!page} onClick={() => paginate(page - 1)}>
                  Previous students
                </Button>
                <Button
                  disabled={(page + 1) * 8 >= shown.length}
                  onClick={() => paginate(page + 1)}
                >
                  Next students
                </Button>
              </div>
            </>
          )}
          {w.step === 3 && (
            <>
              <label className="wf-check">
                <input
                  type="checkbox"
                  checked={v.includeFees}
                  onChange={(e) => patch({ includeFees: e.target.checked })}
                />
                Include approved target-year fee assignments
              </label>
              <Values
                items={[
                  ["Prior-year outstanding", money(c.arrears)],
                  ["Approved structures", String(structures.length)],
                ]}
              />
              {!structures.length && (
                <p>
                  Target-year fee structures are missing. Enrollment-only
                  transition is available.
                </p>
              )}
              {structures.map((s) => (
                <section key={s.id}>
                  <h3>{s.name}</h3>
                  {s.components.map((x) =>
                    x.optional ? (
                      <label className="wf-check" key={x.category}>
                        <input
                          type="checkbox"
                          checked={v.optional.includes(s.id + "/" + x.category)}
                          onChange={(e) =>
                            patch({
                              optional: e.target.checked
                                ? [...v.optional, s.id + "/" + x.category]
                                : v.optional.filter(
                                    (o) => o !== s.id + "/" + x.category,
                                  ),
                            })
                          }
                        />
                        {x.category} · optional · {money(x.amount)}
                      </label>
                    ) : (
                      <p key={x.category}>
                        {x.category} · mandatory · {money(x.amount)}
                      </p>
                    ),
                  )}
                </section>
              ))}
            </>
          )}
          {w.step === 4 && p && <Review p={p} />}
          {w.step === 5 && p && (
            <>
              <Values
                items={[["Transition", p.workflow.target], ...p.workflow.facts]}
              />
              <Field title="Administrative reason">
                <textarea
                  value={reason}
                  onChange={(e) => note(e.target.value)}
                />
              </Field>
              <Submit p={p} reason={reason} onDone={done} />
            </>
          )}
          {w.error && <p role="alert">{w.error}</p>}
          <div className="actions">
            <Button onClick={close}>Cancel</Button>
            {w.step > 0 && <Button onClick={w.back}>Back</Button>}
            {w.step < 5 && (
              <Button
                variant="default"
                disabled={w.busy}
                onClick={() =>
                  w.next(async () => {
                    if (w.step === 0)
                      requireInput(
                        v.source !== v.destination,
                        "Choose a later year.",
                      );
                    if (w.step === 3)
                      preview(await Promise.resolve(transitionPreview(v)));
                    if (w.step === 4)
                      requireInput(
                        p && !p.blockers.length,
                        "Go back and resolve the blocking issues.",
                      );
                  })
                }
              >
                {w.step === 3 ? "Generate preview" : "Continue"}
              </Button>
            )}
          </div>
        </>
      )}
    </Drawer>
  );
}
