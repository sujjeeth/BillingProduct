"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { X, FileText, Download, Upload } from "lucide-react";
import { Badge, Button, Modal, State } from "@/components/ui/primitives";
import { Sheet } from "@/features/ledger/details";
import { Facts } from "@/components/ui/facts";
import { Field, message } from "@/features/fees/shared";
import { displayDate, initials, money } from "@/lib/finance";
import { allowed, privateDocument, uploadDocument } from "@/services/employees";
import {
  effective,
  employment,
  netSalary,
  total,
  documentCategories,
  type Employee,
} from "./model";
import { SalaryBreakdown } from "./forms";
import { useSave } from "./dialog-shell";
export type Action = "view" | "edit" | "salary" | "bank" | "status" | "ledger";
export type Act = (action: Action, e: Employee) => void;
export const ledgerUrl = (id: string) =>
  "/salary-ledger?employee=" + encodeURIComponent(id);
export function EmploymentBadge({ state }: { state: string }) {
  return <Badge tone={state === "Active" ? "green" : "gray"}>{state}</Badge>;
}
export function SetupBadge({ configured }: { configured: boolean }) {
  return (
    <Badge tone={configured ? "blue" : "amber"}>
      {configured ? "Configured" : "Pending"}
    </Badge>
  );
}
function Documents({ e }: { e: Employee }) {
  const [category, setCategory] = useState<(typeof documentCategories)[number]>(
      documentCategories[0],
    ),
    [file, setFile] = useState<File | null>(null),
    [key, setKey] = useState(0),
    [view, setView] = useState<{
      url: string;
      name: string;
      type: string;
    } | null>(null),
    [error, setError] = useState(""),
    save = useSave();
  useEffect(
    () => () => {
      if (view) URL.revokeObjectURL(view.url);
    },
    [view],
  );
  function retrieve(id: string, name: string, download: boolean) {
    try {
      const blob = privateDocument(e.id, id),
        url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else setView({ url, name, type: blob.type });
    } catch (ex) {
      setError(message(ex));
    }
  }
  return (
    <>
      {e.documents.length ? (
        e.documents.map((d) => (
          <div className="emp-document" key={d.id}>
            <FileText size={19} />
            <div>
              <b>{d.name}</b>
              <small>
                {d.category} · {displayDate(d.at.slice(0, 10))}
              </small>
            </div>
            <Button onClick={() => retrieve(d.id, d.name, false)}>View</Button>
            <button
              className="icon-btn"
              aria-label={"Download " + d.name}
              onClick={() => retrieve(d.id, d.name, true)}
            >
              <Download size={16} />
            </button>
          </div>
        ))
      ) : (
        <State title="No financial documents" />
      )}
      {allowed("documents") && (
        <div className="emp-box">
          <h3>Upload financial document</h3>
          <Field title="Document category">
            <select
              value={category}
              onChange={(x) => setCategory(x.target.value as typeof category)}
            >
              {documentCategories.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </Field>
          <Field title="PDF, PNG or JPEG · Up to 5 MB">
            <input
              key={key}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(x) => setFile(x.target.files?.[0] ?? null)}
            />
          </Field>
          <Button
            disabled={!file || save.busy}
            onClick={() =>
              file &&
              save.run(
                () => uploadDocument(e.id, e.version, file, category),
                "Document uploaded.",
                () => {
                  setFile(null);
                  setKey(key + 1);
                },
              )
            }
          >
            <Upload size={15} />
            Upload Document
          </Button>
        </div>
      )}
      {(save.error || error) && (
        <p role="alert" className="ledger-error">
          {save.error || error}
        </p>
      )}
      {view && (
        <Modal
          title={view.name}
          kind="emp-document-preview"
          onClose={() => setView(null)}
        >
          {view.type === "application/pdf" ? (
            <iframe src={view.url} title={view.name} />
          ) : (
            <Image
              unoptimized
              src={view.url}
              alt={view.name}
              width={900}
              height={700}
            />
          )}
        </Modal>
      )}
    </>
  );
}
export function Detail({
  e,
  close,
  act,
  initial = "Overview",
}: {
  e: Employee;
  close: () => void;
  act: Act;
  initial?: string;
}) {
  const [tab, setTab] = useState(initial),
    s = effective(e),
    state = employment(e),
    pref = e.preference;
  return (
    <Sheet title={"Employee details · " + e.name} close={close}>
      <header className="dialog-head emp-detail-head">
        <span className="avatar large">{initials(e.name)}</span>
        <div>
          <h2>{e.name}</h2>
          <small>
            {e.id} · {e.designation} · {e.department}
          </small>
        </div>
        <button
          className="icon-btn"
          aria-label="Close employee details"
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <div className="emp-summary">
        <EmploymentBadge state={state} />
        <div className="emp-metrics">
          <div>
            <small>Monthly gross salary</small>
            <b>{s ? money(total(s.earnings)) : "Not configured"}</b>
          </div>
          <div>
            <small>Estimated configured net</small>
            <b>{s ? money(netSalary(s)) : "Not configured"}</b>
          </div>
        </div>
        <small>Recurring amounts before monthly adjustments.</small>
      </div>
      <div className="detail-tabs ledger-detail-tabs emp-tabs">
        {["Overview", "Salary", "Payments", "Documents", "Activity"].map(
          (t) => (
            <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
              {t}
              {t === tab && (
                <motion.span
                  layoutId="employee-tab"
                  transition={{ duration: 0.16 }}
                />
              )}
            </button>
          ),
        )}
      </div>
      <div className="emp-scroll emp-pane" key={tab}>
        {tab === "Overview" && (
          <>
            <h3>Employee information</h3>
            <Facts
              items={[
                ["Employee ID", e.id],
                ["Full name", e.name],
                ["Designation", e.designation],
                ["Department", e.department],
                ["Staff category", e.category],
                ["Employment type", e.type],
                ["Joining date", displayDate(e.joined)],
                ...(state === "Inactive"
                  ? [
                      [
                        "Last working date",
                        displayDate(e.employment.at(-1)!.date),
                      ] as [string, string],
                    ]
                  : []),
                ["Employment status", state],
                ["Mobile number", e.mobile],
                ...(e.email ? [["Email", e.email] as [string, string]] : []),
                ...(e.notes ? [["Notes", e.notes] as [string, string]] : []),
              ]}
            />
            <h3>Salary setup</h3>
            <Facts
              items={[
                ["Configuration", s ? "Configured" : "Pending"],
                ...(s
                  ? [
                      ["Effective from", displayDate(s.effective)] as [
                        string,
                        string,
                      ],
                    ]
                  : []),
              ]}
            />
            <div className="emp-section-head">
              <h3>Payment preferences</h3>
              {allowed("bank") && (
                <button className="text-link" onClick={() => act("bank", e)}>
                  Manage details
                </button>
              )}
            </div>
            <Facts
              items={[
                ["Preferred method", pref?.method ?? "Not set"],
                ...(pref?.method === "Bank Transfer"
                  ? ([
                      ["Bank", pref.bank],
                      ["Account", "•••• " + pref.last4],
                    ] as [string, string][])
                  : []),
              ]}
            />
          </>
        )}
        {tab === "Salary" && (
          <>
            {s ? (
              <SalaryBreakdown salary={s} />
            ) : (
              <State title="Salary Setup Pending">
                Add an effective recurring salary configuration.
              </State>
            )}
            {allowed("salary") && (
              <Button onClick={() => act("salary", e)}>
                {e.salaries.length ? "Revise Salary" : "Configure Salary"}
              </Button>
            )}
            {e.salaries.length > 0 && (
              <details className="emp-box">
                <summary>View Salary History ({e.salaries.length})</summary>
                {[...e.salaries].reverse().map((v) => (
                  <section className="emp-version" key={v.id}>
                    <b>
                      {displayDate(v.effective)} · {money(total(v.earnings))}
                    </b>
                    <small>
                      {v.reason || "Initial salary configuration"} ·{" "}
                      {v.operator}
                    </small>
                    <SalaryBreakdown salary={v} />
                  </section>
                ))}
              </details>
            )}
          </>
        )}
        {tab === "Payments" && (
          <>
            {e.payments.length ? (
              [...e.payments]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 5)
                .map((p) => (
                  <section key={p.ref}>
                    <h3>
                      {p.month} · {money(p.amount)}
                    </h3>
                    <Facts
                      items={[
                        ["Paid on", displayDate(p.date)],
                        ["Reference", p.ref],
                        ["Method", p.method],
                        ["Status", p.status],
                      ]}
                    />
                  </section>
                ))
            ) : (
              <State title="No salary payment history">
                Posted salary payments will appear here.
              </State>
            )}
            <Link className="text-link" href={ledgerUrl(e.id)}>
              View Full Salary Ledger
            </Link>
          </>
        )}
        {tab === "Documents" && <Documents e={e} />}
        {tab === "Activity" &&
          (e.activity.length ? (
            <ol className="timeline">
              {e.activity.map((v, i) => (
                <li key={i}>
                  <b>{v.label}</b>
                  {v.detail && <p>{v.detail}</p>}
                  <small>
                    {new Date(v.at).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}{" "}
                    IST · {v.operator}
                  </small>
                  <small>{v.ref}</small>
                </li>
              ))}
            </ol>
          ) : (
            <State title="No recorded activity">
              Changes made in this workspace appear here.
            </State>
          ))}
      </div>
      <footer className="form-footer emp-footer">
        <Link href={ledgerUrl(e.id)} className="btn btn-outline">
          View Salary Ledger
        </Link>
        {allowed("profile") && (
          <Button
            variant={s ? "default" : "outline"}
            onClick={() => act("edit", e)}
          >
            Edit Employee
          </Button>
        )}
        {!s && allowed("salary") && tab !== "Salary" && (
          <Button variant="default" onClick={() => act("salary", e)}>
            Configure Salary
          </Button>
        )}
      </footer>
    </Sheet>
  );
}
