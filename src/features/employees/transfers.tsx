"use client";
import { useState } from "react";
import Papa from "papaparse";
import { Download, Upload } from "lucide-react";
import { Button, Modal } from "@/components/ui/primitives";
import { Field, message } from "@/features/fees/shared";
import { csv } from "@/features/students/forms";
import { downloadReport } from "@/features/ledger/exports";
import { profileSchema, employment, type Profile } from "./model";
import {
  allowed,
  employeeList,
  createEmployees,
  exportDirectory,
} from "@/services/employees";
import { useSave } from "./dialog-shell";
const sample: Profile = {
  id: "EMP-DEMO-101",
  name: "Sample Employee",
  designation: "Teacher",
  department: "Science",
  category: "Teaching",
  type: "Full-time",
  joined: "2026-06-01",
  mobile: "9876500999",
  email: "",
  notes: "",
};
type Preview = {
  line: number;
  name: string;
  id: string;
  problem: string;
  value?: Profile;
};
export async function readProfiles(file: File): Promise<Preview[]> {
  if (!file.size || file.size > 2 * 1024 * 1024)
    throw Error("Choose a CSV or .xlsx workbook up to 2 MB.");
  let data: string[][];
  if (file.name.toLowerCase().endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    data = (await readSheet(file, 1)).map((row) =>
      row.map((c) =>
        c instanceof Date
          ? c.toISOString().slice(0, 10)
          : String(c ?? "").trim(),
      ),
    );
  } else if (file.name.toLowerCase().endsWith(".csv")) {
    const p = Papa.parse<string[]>(await file.text(), {
      skipEmptyLines: "greedy",
    });
    if (p.errors.length)
      throw Error("Invalid CSV. Check quoting and the template headers.");
    data = p.data;
  } else throw Error("Use a CSV or .xlsx file.");
  const [first, ...rows] = data,
    headers = first?.map((h) => h.trim().toLowerCase()) ?? [];
  if (!rows.length || rows.length > 1000)
    throw Error("Include 1–1,000 employee rows.");
  const keys = Object.keys(sample);
  if (
    new Set(headers).size !== headers.length ||
    headers.some((h) => !keys.includes(h)) ||
    keys
      .filter((k) => !["notes", "email"].includes(k))
      .some((k) => !headers.includes(k))
  )
    throw Error(
      "Use the profile columns in the template. Salary and bank details cannot be imported here.",
    );
  const used = new Set(employeeList().map((e) => e.id));
  return rows.map((r, i) => {
    const raw = Object.fromEntries(
        headers.map((h, n) => [h, (r[n] ?? "").trim()]),
      ),
      parsed = profileSchema.safeParse({ email: "", notes: "", ...raw }),
      id = (raw.id ?? "").toUpperCase();
    const problem =
      r.length > headers.length
        ? "Extra columns"
        : !parsed.success
          ? parsed.error.issues
              .map((v) => v.path.join(".") + " · " + v.message)
              .join(", ")
          : used.has(id)
            ? "Duplicate employee ID"
            : "";
    if (id) used.add(id);
    return { line: i + 2, name: raw.name, id, problem, value: parsed.data };
  });
}
export function ImportDialog({ close }: { close: () => void }) {
  const [rows, setRows] = useState<Preview[]>([]),
    [reading, read] = useState(false),
    [error, setError] = useState(""),
    save = useSave(),
    invalid = rows.filter((r) => r.problem);
  return (
    <Modal
      title="Import Employees"
      kind="ledger-confirm emp-modal"
      onClose={() => {
        if (!reading && !save.busy) close();
      }}
    >
      <div className="dialog-body">
        <p>
          Import employee profiles from the first worksheet or a CSV. New
          employees start with salary setup pending.
        </p>
        <Button onClick={() => csv("employee-import-template.csv", [sample])}>
          <Download size={15} />
          Download Template
        </Button>
        <Field title="Employee file">
          <input
            type="file"
            accept=".csv,.xlsx"
            disabled={reading || save.busy}
            onChange={async (x) => {
              const file = x.target.files?.[0];
              setRows([]);
              setError("");
              if (!file) return;
              read(true);
              try {
                setRows(await readProfiles(file));
              } catch (e) {
                setError(message(e));
              } finally {
                read(false);
              }
            }}
          />
        </Field>
        {reading && <p role="status">Validating employee records…</p>}
        {rows.length > 0 && (
          <>
            <b>
              {rows.length} rows · {rows.length - invalid.length} valid ·{" "}
              {invalid.length} invalid
            </b>
            <div className="emp-import-list">
              {rows.map((r) => (
                <div key={r.line}>
                  <strong>
                    Row {r.line} · {r.name || "Missing name"}
                  </strong>
                  <small>
                    {r.id || "Generate ID"} · {r.problem || "Ready"}
                  </small>
                </div>
              ))}
            </div>
          </>
        )}
        {(error || save.error) && (
          <p className="ledger-error" role="alert">
            {error || save.error}
          </p>
        )}
      </div>
      <footer className="form-footer">
        <Button onClick={close} disabled={save.busy || reading}>
          Cancel
        </Button>
        <Button
          variant="default"
          disabled={save.busy || reading || !rows.length || !!invalid.length}
          onClick={() =>
            save.run(
              () => createEmployees(rows.map((r) => r.value!)),
              rows.length + " employees imported.",
              close,
            )
          }
        >
          <Upload size={15} />
          Confirm Import
        </Button>
      </footer>
    </Modal>
  );
}
export function ExportDialog({
  filtered,
  selected,
  close,
}: {
  filtered: string[];
  selected: string[];
  close: () => void;
}) {
  const [scope, setScope] = useState("Current filtered employees"),
    [format, setFormat] = useState<"Excel" | "PDF">("Excel"),
    [salary, setSalary] = useState(false),
    save = useSave();
  const ids =
    scope === "Current filtered employees"
      ? filtered
      : scope === "Selected employees"
        ? selected
        : employeeList()
            .filter(
              (e) => scope !== "Active employees" || employment(e) === "Active",
            )
            .map((e) => e.id);
  async function download() {
    const section = exportDirectory(ids, salary);
    await downloadReport(
      {
        file: "Greenwood-employee-register",
        context: ["Greenwood School", scope, "Demo employee register"],
        sections: [section],
        count: section.rows.length,
      },
      format,
    );
  }

  return (
    <Modal
      title="Export Register"
      kind="ledger-confirm emp-modal"
      onClose={() => {
        if (!save.busy) close();
      }}
    >
      <div className="dialog-body">
        <Field title="Export scope">
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            {[
              "Current filtered employees",
              "Selected employees",
              "Active employees",
              "All authorized employees",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field title="File format">
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
          >
            <option>Excel</option>
            <option>PDF</option>
          </select>
        </Field>
        {allowed("salary") && (
          <label>
            <input
              type="checkbox"
              checked={salary}
              onChange={(e) => setSalary(e.target.checked)}
            />{" "}
            Include recurring salary amounts
          </label>
        )}
        <p>{ids.length} employee records</p>
        {save.error && <p role="alert">{save.error}</p>}
      </div>
      <footer className="form-footer">
        <Button onClick={close} disabled={save.busy}>
          Cancel
        </Button>
        <Button
          variant="default"
          disabled={!ids.length || save.busy}
          onClick={() =>
            save.run(download, "Employee register exported.", close)
          }
        >
          <Download size={15} />
          {save.busy ? "Exporting…" : "Download " + format}
        </Button>
      </footer>
    </Modal>
  );
}
