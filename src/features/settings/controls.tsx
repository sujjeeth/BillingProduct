"use client";
import { BankConnections } from "@/features/operations/banking";
import { useManagement } from "@/features/management/use-management";
import { requestDeparture } from "@/lib/navigation-guard";
import { DocumentLogo } from "@/components/document-brand";
import { useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { Button, Modal } from "@/components/ui/primitives";
import {
  schoolConfig,
  methods,
  brandFor,
  docTypes,
  describeProtected,
  protectedValue,
  type SchoolConfig,
  type Protected,
  type Doc,
} from "@/config/settings";
import {
  saveFormat,
  saveMethods,
  saveNotifications,
  personal,
  savePersonal,
  transitionFacts,
} from "@/services/settings";
import { access, submitAccess } from "@/services/staff-access";
import { useAccess, type Action } from "@/features/access/shared";
import { StaffDialog } from "@/features/access/dialogs";

import {
  day,
  treasurySnapshot,
  subscribeTreasury,
} from "@/services/treasury-store";
import { history } from "@/services/treasury";
import { Details } from "@/features/treasury/details";
import { TreasuryForm, type View } from "@/features/treasury/forms";
import { PrintableFeeReceipt } from "@/features/receipts/paper";
import { money } from "@/lib/finance";
import { toast } from "sonner";
import { Card, Editor, Field, Row, Switch, message } from "./shared";
import { Categories } from "./directories";
export function Review({
  proposal,
  close,
}: {
  proposal: Protected;
  close: () => void;
}) {
  const [value, set] = useState(proposal.value),
    [reason, note] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const facts = proposal.key === "year" ? transitionFacts(value) : null;
  return (
    <Modal
      title={"Review " + describeProtected(proposal).toLowerCase()}
      onClose={close}
    >
      <form
        className="dialog-body set-form"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          try {
            await submitAccess({
              action: "setting",
              setting: { ...proposal, value },
              reason,
            });
            toast.success("Submitted for independent authorization");
            close();
          } catch (e) {
            fail(message(e));
          } finally {
            wait(false);
          }
        }}
      >
        <Row title="Current setting" detail={protectedValue(proposal)} />
        <Field title="Proposed setting">
          <input
            required
            readOnly={!!facts}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </Field>
        {facts && (
          <div className="set-note">
            {facts.count} current enrollments · {money(facts.outstanding)}{" "}
            outstanding · {facts.structures} active fee structures in the
            proposed year. Historical fees stay in their original year.
            Enrollments require separate assignment.
          </div>
        )}
        <Row
          title="Affected modules"
          detail={
            proposal.key === "year"
              ? "Students, Fee Structure, Fee Ledger and Reports"
              : proposal.key === "schoolName"
                ? "School identity and future financial documents"
                : proposal.key === "prefix"
                  ? "Collect Fees and Receipts"
                  : "Financial reporting period selection"
          }
        />
        <p>
          Changes take effect after independent correspondent approval and apply
          prospectively.
        </p>
        <Field title="Reason for change">
          <textarea
            required
            minLength={5}
            value={reason}
            onChange={(e) => note(e.target.value)}
          />
        </Field>
        {error && <p role="alert">{error}</p>}
        <Button onClick={close}>Back to edit</Button>
        <Button type="submit" disabled={busy} variant="default">
          Request Approval
        </Button>
      </form>
    </Modal>
  );
}
export function Finance({
  s,
  review,
}: {
  s: SchoolConfig;
  review: () => void;
}) {
  return (
    <>
      <Card title="Financial defaults">
        <Row title="Currency" detail="Indian rupee · INR (₹)" />
        <Row title="Financial timezone" detail="Asia/Kolkata · IST" />
        <Row
          title="Financial year"
          detail={
            new Intl.DateTimeFormat("en", { month: "long" }).format(
              new Date(2026, s.financialMonth - 1, 1),
            ) +
            " through " +
            new Intl.DateTimeFormat("en", { month: "long" }).format(
              new Date(2026, s.financialMonth + 10, 1),
            )
          }
        >
          <Button onClick={review}>Review change</Button>
        </Row>
      </Card>
      <Editor initial={s.paymentMethods} version={s.version} save={saveMethods}>
        {(v, set) => (
          <Card
            title="Payment recording methods"
            hint="Enabled methods are available for new entries."
          >
            {methods.map((m, i) => (
              <Switch
                key={m}
                title={m}
                detail={
                  [
                    "Cash account · Immediate settlement",
                    "Bank account · UPI reference · Immediate settlement",
                    "Bank account · Transfer reference · Immediate settlement",
                    "Bank account · Cheque number and date · Subject to clearance",
                  ][i]
                }
                on={v.includes(m)}
                change={() =>
                  set(v.includes(m) ? v.filter((x) => x !== m) : [...v, m])
                }
              />
            ))}
          </Card>
        )}
      </Editor>
      <Categories s={s} />
    </>
  );
}
export function Accounts() {
  const data = useSyncExternalStore(
      subscribeTreasury,
      treasurySnapshot,
      treasurySnapshot,
    ),
    [v, set] = useState<View>(),
    open = (kind: string, id?: string, tab?: string) => set({ kind, id, tab }),
    close = () => set(undefined);
  return (
    <Card
      title="School accounts"
      hint="Cash counters and bank accounts shared with the Cash & Bank register."
    >
      {data.accounts.map((a) => (
        <Row
          key={a.id}
          title={a.name}
          detail={[
            a.type,
            a.bank,
            schoolConfig()
              .paymentMethods.filter(
                (m) => (m === "Cash") === (a.kind === "cash"),
              )
              .join(", ") || "No enabled methods",
          ]
            .filter(Boolean)
            .join(" · ")}
        >
          <span className="set-tag">{a.active ? "Active" : "Inactive"}</span>
          <Button onClick={() => open("account", a.id)}>View account</Button>
          <Button onClick={() => open("edit", a.id)}>Edit details</Button>
        </Row>
      ))}
      <Button onClick={() => open("manage")}>Manage accounts</Button><BankConnections/>
      {v &&
        (["manage", "account", "movement"].includes(v.kind) ? (
          <Details
            view={v}
            date={day}
            rows={history()}
            close={close}
            open={open}
          />
        ) : (
          <TreasuryForm
            key={v.kind + v.id}
            view={v}
            date={day}
            close={close}
            open={open}
          />
        ))}
    </Card>
  );
}
const exampleLines: Record<Exclude<Doc, "Fee receipt">, [string, string][]> = {
  "Expense voucher": [
    ["Expense category", "Office & Stationery"],
    ["School paying account", "Cash counter"],
    ["Voucher amount", "₹2,500"],
  ],
  "Vendor payment voucher": [
    ["Vendor", "Sample supplier"],
    ["Invoice allocation", "INV-SAMPLE · ₹2,500"],
    ["Settlement", "Settled"],
  ],
  "Salary statement": [
    ["Employee", "Sample employee"],
    ["Gross earnings", "₹32,000"],
    ["Deductions", "₹2,000"],
    ["Net payable", "₹30,000"],
  ],
  "Salary acknowledgement": [
    ["Employee", "Sample employee"],
    ["Payment method", "Bank Transfer"],
    ["Payment amount", "₹30,000"],
  ],
  "Daily financial slip": [
    ["Opening position", "₹20,000"],
    ["Recorded collections", "₹2,500"],
    ["Closing position", "₹22,500"],
  ],
  "Monthly financial report": [
    ["Reporting period", "October 2026"],
    ["Collections", "₹80,000"],
    ["Expenditure", "₹30,000"],
    ["Net movement", "₹50,000"],
  ],
  "Management meeting report": [
    ["Review period", "October 2026"],
    ["Fee collections", "₹80,000"],
    ["Outstanding fees", "₹20,000"],
    ["Collection rate", "80%"],
  ],
};
export function Documents({
  s,
  review,
}: {
  s: SchoolConfig;
  review: () => void;
}) {
  const [doc, choose] = useState<Doc>("Fee receipt");
  return (
    <>
      <Card title="Document template">
        <Field title="Document type">
          <select
            value={doc}
            onChange={(e) => {
              const next = e.target.value as Doc;
              requestDeparture(() => choose(next));
            }}
          >
            {docTypes.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Field>
      </Card>
      <Editor
        key={doc}
        initial={s.documents[doc]}
        version={s.version}
        save={(v, n) => saveFormat(doc, v, n)}
      >
        {(v, set) => {
          const brand = brandFor(doc, {
            ...s,
            documents: { ...s.documents, [doc]: v },
          });
          return (
            <>
              <Card title="Appearance">
                {(["logo", "address", "contact", "signature"] as const).map(
                  (k, i) => (
                    <Switch
                      key={k}
                      title={
                        [
                          "School logo",
                          "School address",
                          "Official contact information",
                          "Authorized signatory",
                        ][i]
                      }
                      on={v[k]}
                      change={() => set({ ...v, [k]: !v[k] })}
                    />
                  ),
                )}
                <div className="set-grid">
                  <Field title="Paper size">
                    <select
                      value={v.paper}
                      onChange={(e) =>
                        set({ ...v, paper: e.target.value as "A4" | "A5" })
                      }
                    >
                      <option>A4</option>
                      {doc === "Fee receipt" && <option>A5</option>}
                    </select>
                  </Field>
                  <Field title="Print margin (mm)">
                    <input
                      type="number"
                      min={6}
                      max={24}
                      value={v.margin}
                      onChange={(e) =>
                        set({ ...v, margin: Number(e.target.value) })
                      }
                    />
                  </Field>
                </div>
                <Field title="Document footer">
                  <input
                    maxLength={200}
                    value={v.footer}
                    onChange={(e) => set({ ...v, footer: e.target.value })}
                  />
                </Field>
              </Card>
              <Card
                title="Document preview"
                hint={"Sample · " + v.paper + " · " + v.margin + " mm margins"}
              >
                <div className="set-paper" style={{ padding: v.margin }}>
                  {doc === "Fee receipt" ? (
                    <PrintableFeeReceipt
                      r={{
                        branding: brand,
                        ref: s.prefix + "-2026-EXAMPLE",
                        date: day,
                        year: "2026–27",
                        studentId: "sample",
                        name: "Sample student",
                        admission: "GW-SAMPLE",
                        grade: "VIII",
                        section: "A",
                        method: "Cash",
                        account: "Cash counter",
                        reference: "",
                        amount: 250000,
                        status: "Settled",
                        lines: [{ name: "Tuition", amount: 250000 }],
                        accountant: "Accounts office",
                      }}
                    />
                  ) : (
                    <article className="set-proof">
                      <DocumentLogo brand={brand} size={36} />
                      <h3>{brand.school}</h3>
                      <p>{brand.address}</p>
                      <p>{brand.email}</p>
                      <hr />
                      <h4>{doc}</h4>
                      <p>Preview reference · SAMPLE</p>
                      {exampleLines[doc].map(([label, text]) => (
                        <Row key={label} title={label} detail={text} />
                      ))}
                      <p>{brand.signatory}</p>
                      <small>{brand.note}</small>
                    </article>
                  )}
                </div>
              </Card>
            </>
          );
        }}
      </Editor>
      <Card title="Document numbering">
        <Row
          title="Fee receipt series"
          detail={s.prefix + "-YYYY-NNNNN · Continuous sequence"}
        >
          <Button onClick={review}>Request prefix change</Button>
        </Row>
        <p>Issued references are retained when a new prefix is approved.</p>
      </Card>
    </>
  );
}
export function Notifications({ s }: { s: SchoolConfig }) {
  const contact = useManagement().contacts.Correspondent;
  const [preview, show] = useState("");
  return (
    <>
      <Editor
        initial={s.notifications}
        version={s.version}
        save={saveNotifications}
      >
        {(v, set) => (
          <>
            <Card
              title="WhatsApp"
              hint="Demonstration only · Guardian consent and a registered contact are required."
            >
              <Switch
                title="Fee receipt notifications"
                on={v.receipt}
                change={() => set({ ...v, receipt: !v.receipt })}
              />
              <Row title="Fee reminders" detail="Unavailable" />
              <Button
                onClick={() =>
                  show(
                    "Your fee payment of ₹2,500 has been recorded. Receipt: SAMPLE. Contact the school accounts office for details.",
                  )
                }
              >
                Preview receipt message
              </Button>
            </Card>
            <Card
              title="Management email"
              hint={"Registered recipient · " + contact.email}
            >
              <Switch
                title="Day opening confirmation"
                on={v.opening}
                change={() => set({ ...v, opening: !v.opening })}
              />
              <Switch
                title="Day closing confirmation"
                on={v.closing}
                change={() => set({ ...v, closing: !v.closing })}
              />
              <Row
                title="Financial report notifications"
                detail="Email service not connected"
              />
            </Card>
            <Card title="SMS authorization">
              <Row
                title="Registered correspondent"
                detail={contact.name + " · " + contact.mobile}
              />
              <Row
                title="Approval messages"
                detail="Demonstration only · No live SMS provider"
              />
            </Card>
          </>
        )}
      </Editor>
      {preview && (
        <Modal title="Approved template preview" onClose={() => show("")}>
          <div className="dialog-body">
            <small>Sample guardian · •••• 1234</small>
            <p>{preview}</p>
          </div>
        </Modal>
      )}
    </>
  );
}
export function Policies() {
  const contact = useManagement().contacts.Correspondent;
  const d = useAccess(),
    [action, act] = useState<Action>();
  return (
    <>
      <Card
        title="Protected financial actions"
        hint="Independent correspondent authorization is required."
      >
        {[
          "Financial day opening and closing",
          "Posted transaction corrections and reversals",
          "Fee concessions and refunds",
          "Salary and expenditure corrections",
          "Closed-day reopening",
          "Privileged access and protected configuration",
        ].map((k) => (
          <Row key={k} title={k}>
            <span className="set-tag">Authorization required</span>
          </Row>
        ))}
      </Card>
      <Card title="Registered correspondent">
        <Row
          title={contact.name}
          detail={
            "Verified · " +
            contact.mobile +
            " · " +
            contact.email +
            " · Request-specific authorization"
          }
        >
          <Button onClick={() => act("Request Contact Change")}>
            Request contact change
          </Button>
        </Row>
      </Card>
      <Card title="Configuration requests">
        {d.requests
          .filter((r) => r.setting || r.kind === "Contact change")
          .map((r) => (
            <Row
              key={r.id}
              title={r.setting ? describeProtected(r.setting) : r.kind}
              detail={r.id + " · " + r.reason}
            >
              <span className="set-tag">{r.status}</span>
            </Row>
          ))}
        {!d.requests.some((r) => r.setting || r.kind === "Contact change") && (
          <p>No configuration requests.</p>
        )}
        <Link href="/audit-logs">View audit history →</Link>
      </Card>
      {action && (
        <StaffDialog
          m={access.member("GW-U002")!}
          action={action}
          close={() => act(undefined)}
          open={act}
        />
      )}
    </>
  );
}
export function Preferences() {
  const { theme, setTheme } = useTheme(),
    [p, refresh] = useState(personal);
  return (
    <>
      <Card title="Appearance">
        <Field title="Application theme">
          <select
            value={theme || "system"}
            onChange={(e) => setTheme(e.target.value)}
          >
            {["light", "dark", "system"].map((t) => (
              <option key={t} value={t}>
                {t[0].toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>
        </Field>
      </Card>
      <Editor
        initial={p}
        version={0}
        save={(v) => {
          savePersonal(v);
          refresh(v);
        }}
      >
        {(v, set) => (
          <Card
            title="Personal display preferences"
            hint="Saved for your account on this browser."
          >
            <div className="set-grid">
              {(["density", "date", "size"] as const).map((k, i) => (
                <Field
                  key={k}
                  title={
                    ["Table density", "Date display", "Default rows per page"][
                      i
                    ]
                  }
                >
                  <select
                    value={v[k]}
                    onChange={(e) => set({ ...v, [k]: e.target.value })}
                  >
                    {[
                      ["Comfortable", "Compact"],
                      ["School default", "DD/MM/YYYY", "YYYY-MM-DD"],
                      ["8", "15", "30", "50"],
                    ][i].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>
              ))}
            </div>
            <Switch
              title="Reduce motion"
              detail="Minimize interface animation."
              on={v.reduce}
              change={() => set({ ...v, reduce: !v.reduce })}
            />
          </Card>
        )}
      </Editor>
    </>
  );
}
