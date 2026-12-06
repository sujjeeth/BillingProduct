"use client";
import { schoolConfig } from "@/config/settings";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Papa from "papaparse";
import { Download, FileUp } from "lucide-react";
import { toast } from "sonner";
import { type Student, type Year } from "@/lib/finance";
import { saveStudents, studentKey } from "@/services/workspace";
import { activeFor, obligation } from "@/services/fees";
import { useStudents, useWorkspace } from "@/components/providers";
import { Badge, Button, Modal } from "@/components/ui/primitives";
const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d ()-]{8,18}$/, "Enter a valid contact number.")
  .refine((s) => {
    const n = s.replace(/\D/g, "").length;
    return n >= 10 && n <= 15;
  }, "Use 10–15 digits.");
const schema = z.object({
  name: z.string().trim().min(2, "Enter the student’s full name.").max(100),
  admission: z
    .string()
    .trim()
    .min(2, "Enter an admission number.")
    .max(32)
    .regex(/^[a-z\d-]+$/i, "Use letters, numbers or dashes."),
  grade: z
    .string()
    .refine(
      (v) => schoolConfig().classes.some((c) => c.active && c.name === v),
      "Choose an active class.",
    ),
  section: z.string().min(1),
  year: z
    .string()
    .refine((v) =>
      schoolConfig().academic.some((y) => y.status !== "Draft" && y.id === v),
    ),
  joining: z.iso.date(),
  guardian: z.string().trim().min(2, "Enter the guardian’s name.").max(100),
  phone,
  whatsapp: z.union([z.literal(""), phone]),
  enrollment: z.enum(["Active", "Inactive", "Transferred"]),
  structure: z.enum(["Annual class fees", "Pending setup"]),
  notes: z.string().max(1000),
});
type Fields = z.infer<typeof schema>;
const blank = (year: Year): Fields => ({
  name: "",
  admission: "",
  grade: "LKG",
  section: "A",
  year,
  joining: year.slice(0, 4) + "-10-31",
  guardian: "",
  phone: "",
  whatsapp: "",
  enrollment: "Active",
  structure: "Annual class fees",
  notes: "",
});
function build(f: Fields, existing?: Student): Student {
  if (
    !schoolConfig()
      .classes.find((c) => c.name === f.grade)
      ?.sections.includes(f.section)
  )
    throw Error("Select a section belonging to the class.");
  const date = f.year.slice(0, 4) + "-10-31",
    structure = activeFor(f.year, f.grade);
  if (!existing?.assigned && f.structure === "Annual class fees" && !structure)
    throw Error(
      "This class needs a fee structure. Select Pending setup to continue.",
    );
  const fees = existing?.assigned
    ? {
        assigned: existing.assigned,
        feeVersion: existing.feeVersion,
        feeItems: existing.feeItems,
        feeSchedule: existing.feeSchedule,
        due: existing.due,
      }
    : structure && f.structure === "Annual class fees"
      ? obligation(structure, [])
      : { assigned: 0, due: date };
  return {
    ...existing,
    ...f,
    id: existing?.id || crypto.randomUUID(),
    admission: f.admission.toUpperCase(),
    ...fees,
    concession: existing?.concession || 0,
    payments: existing?.payments || [],
    receiptConsent:
      existing?.whatsapp === f.whatsapp && existing?.receiptConsent === true,
    activity: [
      ...(existing?.activity || []),
      {
        date,
        label: existing ? "Student details updated" : "Student record created",
      },
      ...(!existing?.assigned && fees.assigned
        ? [{ date, label: "Annual fee structure assigned" }]
        : []),
    ],
  };
}
export function StudentForm({
  student,
  close,
  onSaved,
}: {
  student?: Student;
  close: () => void;
  onSaved: (id: string) => void;
}) {
  const { year } = useWorkspace(),
    client = useQueryClient(),
    [error, setError] = useState(""),
    [discard, setDiscard] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: student
      ? {
          ...student,
          structure: student.assigned ? "Annual class fees" : "Pending setup",
        }
      : blank(year),
  });
  const grade = useWatch({ control, name: "grade" });
  const groups: {
    title: string;
    fields: [keyof Fields, string, string[]?][];
  }[] = [
    {
      title: "Basic information",
      fields: [
        ["name", "Student name"],
        ["admission", "Admission number"],
      ],
    },
    {
      title: "Enrollment information",
      fields: [
        [
          "grade",
          "Class",
          schoolConfig()
            .classes.filter((c) => c.active)
            .map((c) => c.name),
        ],
        [
          "section",
          "Section",
          schoolConfig().classes.find((c) => c.name === grade)?.sections || [],
        ],
        ["year", "Academic year", [year]],
        ["joining", "Joining date"],
        [
          "enrollment",
          "Enrollment status",
          ["Active", "Inactive", "Transferred"],
        ],
      ],
    },
    {
      title: "Guardian information",
      fields: [
        ["guardian", "Guardian name"],
        ["phone", "Contact number"],
        ["whatsapp", "WhatsApp number"],
      ],
    },
    {
      title: "Financial setup",
      fields: [
        [
          "structure",
          "Applicable fee structure",
          ["Annual class fees", "Pending setup"],
        ],
        ["notes", "Notes"],
      ],
    },
  ];
  function dismiss() {
    if (isSubmitting) return;
    if (isDirty) setDiscard(true);
    else close();
  }
  useEffect(() => {
    if (!isDirty || isSubmitting) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, isSubmitting]);
  return (
    <Modal
      kind="form-drawer"
      title={student ? "Edit student" : "Add student"}
      description={
        student ? student.admission : "Create a student financial record."
      }
      onClose={dismiss}
    >
      <form
        className="student-form"
        onSubmit={handleSubmit(async (values) => {
          setError("");
          try {
            const record = build(values, student);
            const updated = await saveStudents(year, [record], student?.id);
            client.setQueryData(studentKey(year), updated);
            toast.success(
              student
                ? "Student details updated."
                : "Student added successfully.",
            );
            onSaved(record.id);
          } catch (e) {
            setError(
              e instanceof Error ? e.message : "Unable to save student.",
            );
          }
        })}
      >
        <div className="form-scroll">
          {groups.map((group) => (
            <fieldset key={group.title}>
              <legend>{group.title}</legend>
              <div className="form-grid">
                {group.fields.map(([key, title, options]) => (
                  <label key={key}>
                    {title}
                    {!["whatsapp", "notes"].includes(key) && (
                      <span className="required"> *</span>
                    )}
                    {options ? (
                      <select
                        {...register(key)}
                        disabled={key === "structure" && !!student?.assigned}
                      >
                        {options.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    ) : key === "notes" ? (
                      <textarea rows={2} {...register(key)} />
                    ) : (
                      <input
                        type={
                          key === "joining"
                            ? "date"
                            : ["phone", "whatsapp"].includes(key)
                              ? "tel"
                              : "text"
                        }
                        {...register(key)}
                        aria-invalid={!!errors[key]}
                        aria-describedby={
                          errors[key] ? "error-" + key : undefined
                        }
                      />
                    )}
                    {errors[key] && (
                      <small id={"error-" + key} role="alert">
                        {errors[key]?.message}
                      </small>
                    )}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="form-footer">
          <Button onClick={dismiss} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="default" disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save student"}
          </Button>
        </footer>
      </form>
      {discard && (
        <Modal
          title="Discard unsaved changes?"
          onClose={() => setDiscard(false)}
        >
          <div className="dialog-body">
            <p>Your changes have not been saved.</p>
            <div className="actions">
              <Button onClick={() => setDiscard(false)}>Keep editing</Button>
              <Button variant="default" onClick={close}>
                Discard changes
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
export function download(
  name: string,
  content: string,
  type = "text/csv;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv(name: string, rows: object[]) {
  download(name, "\uFEFF" + Papa.unparse(rows, { escapeFormulae: true }));
}
const sample = {
  name: "Anjali Das",
  admission: "GWNEW001",
  grade: "VIII",
  section: "A",
  guardian: "Priya Das",
  phone: "9876512345",
};
export function ImportStudents({ close }: { close: () => void }) {
  const { year } = useWorkspace(),
    { data = [] } = useStudents(),
    client = useQueryClient(),
    input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<
      { label: string; error: string; student?: Student }[]
    >([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [filename, setFilename] = useState("");
  async function read(file?: File) {
    if (!file) return;
    setError("");
    setPreview([]);
    setFilename(file.name);
    setBusy(true);
    try {
      if (!file.name.toLowerCase().endsWith(".csv") || file.size > 1024 * 1024)
        throw Error("Choose a CSV file under 1 MB.");
      const parsed = Papa.parse<Record<string, string>>(await file.text(), {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: (h) => h.trim().toLowerCase(),
      });
      if (
        parsed.errors.length ||
        Object.keys(sample).some((k) => !parsed.meta.fields?.includes(k))
      )
        throw Error("Invalid CSV. Use the column headers from the template.");
      if (!parsed.data.length || parsed.data.length > 1000)
        throw Error("Include between 1 and 1,000 student rows.");
      const seen = new Set(data.map((s) => s.admission.toUpperCase()));
      setPreview(
        parsed.data.map((r, i) => {
          const check = schema.safeParse({ ...blank(year), ...r, year });
          let issue = check.success
            ? ""
            : check.error.issues
                .map((e) => e.path.join(".") + " — " + e.message)
                .join(", ");
          const key = r.admission.trim().toUpperCase();
          if (seen.has(key)) issue = "Duplicate admission number";
          seen.add(key);
          return {
            label: "Row " + (i + 2) + " · " + (r.name || "Unnamed"),
            error: issue,
            student: check.success ? build(check.data) : undefined,
          };
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import validation failed.");
    } finally {
      setBusy(false);
    }
  }
  const invalid = preview.filter((p) => p.error).length;
  return (
    <Modal
      title="Import students"
      description={"Add records to academic year " + year + " from a CSV file."}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="dialog-body">
        <Button onClick={() => csv("greenwood-student-template.csv", [sample])}>
          <Download size={15} />
          Download template
        </Button>
        <button
          disabled={busy}
          className="dropzone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!busy) void read(e.dataTransfer.files[0]);
          }}
          onClick={() => input.current?.click()}
        >
          <FileUp />
          <b>{filename || "Choose a CSV or drop it here"}</b>
          <small>CSV · Up to 1 MB</small>
        </button>
        <input
          hidden
          ref={input}
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => void read(e.target.files?.[0])}
        />
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {preview.length > 0 && (
          <>
            <b>
              {preview.length} rows · {invalid} invalid
            </b>
            <ul className="import-list">
              {preview.map((p, i) => (
                <li key={i}>
                  {p.label}
                  <Badge tone={p.error ? "red" : "green"}>
                    {p.error || "Valid"}
                  </Badge>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="actions">
          <Button onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="default"
            disabled={!preview.length || !!invalid || busy}
            onClick={async () => {
              setBusy(true);
              try {
                const updated = await saveStudents(
                  year,
                  preview.flatMap((p) => (p.student ? [p.student] : [])),
                );
                client.setQueryData(studentKey(year), updated);
                toast.success(
                  preview.length +
                    (preview.length === 1
                      ? " student imported."
                      : " students imported."),
                );
                close();
              } catch (e) {
                setError(e instanceof Error ? e.message : "Import failed.");
                setBusy(false);
              }
            }}
          >
            {busy ? "Processing…" : "Confirm import"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
