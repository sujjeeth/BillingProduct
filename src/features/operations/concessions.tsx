"use client";
import { useState } from "react";
import { effectiveSchoolDate, money, type Student } from "@/lib/finance";
import {
  enrollments,
  arrears,
  concessionOptions,
  concessionPreview,
  requireInput,
} from "@/services/school-operations";
import {
  Button,
  Choice,
  Drawer,
  Field,
  History,
  Load,
  Review,
  Steps,
  Submit,
  Table,
  Values,
  useResource,
  useSteps,
} from "./shared";
import type { ConcessionInput, Preview } from "./model";
export function EnrollmentHistory({ s }: { s: Student }) {
  const q = useResource("enrollments", [s.year, s.id], () =>
    enrollments(s.id, s.year),
  );
  return q.data ? (
    <Table
      headers={[
        "Academic year",
        "Class",
        "Section",
        "Enrollment status",
        "Graduation",
      ]}
      rows={q.data.map((r) => [
        r.year,
        r.grade,
        r.section,
        r.status,
        r.graduation,
      ])}
    />
  ) : (
    <Load error={q.error} retry={q.refetch} />
  );
}
export function Arrears({ s }: { s: Student }) {
  const [open, set] = useState(false);
  return (
    <>
      <Button onClick={() => set(true)}>View year-wise outstanding</Button>
      {open && <ArrearsDetail s={s} close={() => set(false)} />}
    </>
  );
}
function ArrearsDetail({ s, close }: { s: Student; close: () => void }) {
  const q = useResource("arrears", [s.year, s.id], () => arrears(s.year, s.id)),
    d = q.data;
  return (
    <Drawer title="Year-wise fee position" close={close}>
      {d ? (
        <>
          <p>
            {s.name} · {s.admission} · through {effectiveSchoolDate}
          </p>
          <Values
            items={[
              ["Current-year assigned", money(d.current.gross)],
              ["Current-year settled", money(d.current.collected)],
              ["Current-year outstanding", money(d.current.outstanding)],
              ["Previous-year outstanding", money(d.prior)],
              ["Combined outstanding", money(d.combined)],
            ]}
          />
          <Table
            headers={[
              "Original fee year",
              "Assigned",
              "Settled",
              "Outstanding",
            ]}
            rows={d.rows.map((r) => [
              r.year,
              money(r.gross),
              money(r.paid),
              money(r.outstanding),
            ])}
          />
        </>
      ) : (
        <Load error={q.error} retry={q.refetch} />
      )}
    </Drawer>
  );
}
export function Concessions({
  year,
  student,
}: {
  year: string;
  student?: Student;
}) {
  const [view, set] = useState("");
  return (
    <>
      <Button onClick={() => set("new")}>
        {student ? "Grant Concession" : "Grant Group Concession"}
      </Button>
      <Button onClick={() => set("history")}>
        {student ? "View Concession History" : "View Concessions"}
      </Button>
      {view === "new" && (
        <ConcessionForm year={year} student={student} close={() => set("")} />
      )}
      {view === "history" && (
        <History
          kind="Fee concession"
          year={year}
          subject={student?.id}
          close={() => set("")}
        />
      )}
    </>
  );
}
const scopes: ConcessionInput["scope"][] = [
  "Individual student",
  "Selected students",
  "Entire class",
  "Selected section",
  "Approved group",
];
function ConcessionForm({
  year,
  student,
  close,
}: {
  year: string;
  student?: Student;
  close: () => void;
}) {
  const q = useResource("eligibility", [year], () => concessionOptions(year)),
    d = q.data;
  const [v, set] = useState<ConcessionInput>({
      year,
      scope: student ? "Individual student" : "Selected students",
      students: student ? [student.id] : [],
      grade: "",
      sections: [],
      section: "",
      group: "",
      components: [],
      category: "Scholarship",
      mode: "Fixed amount",
      value: "",
      reason: "",
      effective: year.slice(0, 4) + "-10-31",
      evidence: "",
    }),
    [search, find] = useState(""),
    [page, go] = useState(0),
    [p, preview] = useState<Preview>(),
    [ref, done] = useState("");
  const w = useSteps(5),
    patch = (change: Partial<ConcessionInput>) => {
      set({ ...v, ...change });
      preview(undefined);
    };
  const shown = (d?.students || []).filter(
    (s) =>
      (s.name + " " + s.admission)
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!v.grade || v.grade === s.grade) &&
      (v.scope === "Selected section"
        ? v.sections?.includes(s.section)
        : !v.section || v.section === s.section),
  );
  return (
    <Drawer title="Fee concession request" close={close}>
      {!d ? (
        <Load error={q.error} retry={q.refetch} />
      ) : ref ? (
        <>
          <h3>Pending authorization</h3>
          <p>{ref} · Fee concession request</p>
          <Button onClick={close}>Close</Button>
        </>
      ) : (
        <>
          <Steps
            names={[
              "Student scope",
              "Eligible components",
              "Concession details",
              "Financial preview",
              "Authorization",
            ]}
            step={w.step}
          />
          {w.step === 0 && (
            <>
              <Choice
                label="Concession scope"
                options={scopes}
                value={v.scope}
                onChange={(scope) => {
                  patch({
                    scope: scope as ConcessionInput["scope"],
                    students: [],
                    group: "",
                    grade: "",
                    sections: [],
                    section: "",
                  });
                  go(0);
                }}
              />
              <div className="wf-grid">
                <Choice
                  label="Class"
                  value={v.grade}
                  blank="All classes"
                  options={[...new Set(d.students.map((s) => s.grade))]}
                  onChange={(grade) => {
                    patch({ grade, sections: [], section: "" });
                    go(0);
                  }}
                />
                {v.scope === "Selected section" ? (
                  <fieldset>
                    <legend>Sections</legend>
                    {!v.grade && <p>Choose a class first.</p>}
                    {[
                      ...new Set(
                        d.students
                          .filter((s) => s.grade === v.grade)
                          .map((s) => s.section),
                      ),
                    ].map((section) => (
                      <label key={section}>
                        <input
                          type="checkbox"
                          checked={v.sections?.includes(section) || false}
                          onChange={(event) =>
                            patch({
                              sections: event.target.checked
                                ? [...(v.sections || []), section]
                                : v.sections?.filter((x) => x !== section),
                            })
                          }
                        />{" "}
                        {section}{" "}
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  v.scope !== "Entire class" &&
                  v.scope !== "Approved group" && (
                    <Choice
                      label="Section"
                      value={v.section}
                      blank="All sections"
                      options={[
                        ...new Set(
                          d.students
                            .filter((s) => !v.grade || s.grade === v.grade)
                            .map((s) => s.section),
                        ),
                      ]}
                      onChange={(section) => {
                        patch({ section });
                        go(0);
                      }}
                    />
                  )
                )}
              </div>
              {v.scope === "Approved group" ? (
                <Choice
                  label="Approved student group"
                  value={v.group}
                  blank="Choose a group"
                  options={d.groups}
                  onChange={(group) => patch({ group })}
                />
              ) : ["Individual student", "Selected students"].includes(
                  v.scope,
                ) ? (
                <>
                  <Field title="Search students">
                    <input
                      value={search}
                      onChange={(e) => {
                        find(e.target.value);
                        go(0);
                      }}
                    />
                  </Field>
                  <p>{v.students.length} selected</p>
                  {shown.slice(page * 8, page * 8 + 8).map((s) => (
                    <label className="wf-check" key={s.id}>
                      <input
                        type="checkbox"
                        checked={v.students.includes(s.id)}
                        onChange={(e) =>
                          patch({
                            students: e.target.checked
                              ? v.scope === "Individual student"
                                ? [s.id]
                                : [...v.students, s.id]
                              : v.students.filter((id) => id !== s.id),
                          })
                        }
                      />
                      {s.name} · {s.admission} · {s.grade} {s.section}
                    </label>
                  ))}
                  {!shown.length && <p>No matching students.</p>}
                  <div className="actions">
                    <Button disabled={!page} onClick={() => go(page - 1)}>
                      Previous students
                    </Button>
                    <Button
                      disabled={(page + 1) * 8 >= shown.length}
                      onClick={() => go(page + 1)}
                    >
                      Next students
                    </Button>
                  </div>
                </>
              ) : (
                <p>
                  {v.grade ? shown.length : 0} students in selected scope ·
                  eligibility confirmed at preview
                </p>
              )}
            </>
          )}
          {w.step === 1 && (
            <>
              <p>Academic year {year}</p>
              <fieldset>
                <legend>Eligible fee components</legend>
                {d.categories.map((c) => (
                  <label className="wf-check" key={c.id}>
                    <input
                      type="checkbox"
                      checked={v.components.includes(c.id)}
                      onChange={(e) =>
                        patch({
                          components: e.target.checked
                            ? [...v.components, c.id]
                            : v.components.filter((id) => id !== c.id),
                        })
                      }
                    />
                    {c.name}
                  </label>
                ))}
              </fieldset>
              {student && (
                <p>Existing concession · {money(student.concession)}</p>
              )}
            </>
          )}
          {w.step === 2 && (
            <>
              <Choice
                label="Concession category"
                value={v.category}
                options={d.types}
                onChange={(category) => patch({ category })}
              />
              <Choice
                label="Calculation type"
                value={v.mode}
                options={["Fixed amount", "Percentage"]}
                onChange={(mode) =>
                  patch({ mode: mode as ConcessionInput["mode"] })
                }
              />
              <Field
                title={
                  v.mode === "Percentage"
                    ? "Percentage"
                    : "Amount per eligible student (₹)"
                }
              >
                <input
                  inputMode="decimal"
                  value={v.value}
                  onChange={(e) => patch({ value: e.target.value })}
                />
              </Field>
              <Field title="Effective date">
                <input
                  type="date"
                  value={v.effective}
                  onChange={(e) => patch({ effective: e.target.value })}
                />
              </Field>
              <Field title="Reason">
                <textarea
                  value={v.reason}
                  onChange={(e) => patch({ reason: e.target.value })}
                />
              </Field>
              <Field title="Supporting document reference">
                <input
                  value={v.evidence}
                  onChange={(e) => patch({ evidence: e.target.value })}
                />
              </Field>
            </>
          )}
          {w.step === 3 && p && <Review p={p} />}
          {w.step === 4 && p && (
            <>
              <Values
                items={[
                  ["Scope", p.workflow.target],
                  ["Reason", v.reason],
                  ["Evidence", v.evidence || "None"],
                  ...p.workflow.facts,
                ]}
              />
              <Submit p={p} reason={v.reason} onDone={done} />
            </>
          )}
          {w.error && <p role="alert">{w.error}</p>}
          <div className="actions">
            <Button onClick={close}>Cancel</Button>
            {w.step > 0 && <Button onClick={w.back}>Back</Button>}
            {w.step < 4 && (
              <Button
                variant="default"
                disabled={w.busy}
                onClick={() =>
                  w.next(async () => {
                    if (!w.step)
                      requireInput(
                        v.scope === "Approved group"
                          ? v.group
                          : v.scope === "Entire class"
                            ? v.grade
                            : v.scope === "Selected section"
                              ? v.grade && v.sections?.length
                              : v.students.length,
                        "Select the student scope.",
                      );
                    if (w.step === 1)
                      requireInput(
                        v.components.length,
                        "Select at least one fee component.",
                      );
                    if (w.step === 2)
                      preview(await Promise.resolve(concessionPreview(v)));
                    if (w.step === 3)
                      requireInput(
                        p && !p.blockers.length,
                        "Review the ineligible selection.",
                      );
                  })
                }
              >
                {w.step === 2 ? "Generate preview" : "Continue"}
              </Button>
            )}
          </div>
        </>
      )}
    </Drawer>
  );
}
