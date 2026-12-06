"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, Badge, State } from "@/components/ui/primitives";
import { useStudents, useWorkspace } from "@/components/providers";
import { Field, Totals } from "@/features/fees/shared";
import { expenseSnapshot } from "@/services/expense-store";
import { expenseDay, saveExpense } from "@/services/expenditures";
import { money, paid, net } from "@/lib/finance";
import { permitted, routeAllowed } from "@/services/staff-access";
import { navItems } from "@/config/navigation";
import { toast } from "sonner";
export function LimitedWorkspace({ slug }: { slug: string }) {
  const q = useStudents(),
    { year } = useWorkspace(),
    [term, search] = useState(""),
    [count, limit] = useState(20),
    [error, err] = useState("");
  const rows = q.data || [];
  if (slug === "dashboard")
    return (
      <section className="panel sa-block">
        <h1>School workspace</h1>
        <p>Available for this school membership</p>
        <div className="actions">
          {navItems
            .filter((x) => x.slug !== slug && routeAllowed(x.slug))
            .map((x) => (
              <Link
                className="btn btn-outline"
                key={x.slug}
                href={"/" + x.slug}
              >
                {x.label}
              </Link>
            ))}
        </div>
      </section>
    );
  if (slug === "expenditure")
    return (
      <section className="panel sa-block">
        <h1>Record ordinary expense</h1>
        <form
          className="sa-form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form);
            try {
              const entry = saveExpense(
                {
                  description: String(f.get("description")),
                  category: String(f.get("category")),
                  amount: String(f.get("amount")),
                  date: expenseDay().date,
                  method: "Cash",
                  account: "cash",
                  notes: "",
                  vendor: "",
                  reference: "",
                  invoice: "",
                  chequeDate: "",
                  intent: "Payment made",
                },
                { key: crypto.randomUUID() },
              );
              toast.success("Expense recorded · " + entry.ref);
              form.reset();
              err("");
            } catch (x) {
              err((x as Error).message);
            }
          }}
        >
          <Field title="Description">
            <input required name="description" />
          </Field>
          <Field title="Category">
            <select name="category">
              {expenseSnapshot()
                .categories.filter((x) => x.active && !x.billRequired)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field title="Cash amount (₹)">
            <input type="number" required min=".01" step=".01" name="amount" />
          </Field>
          {error && <p role="alert">{error}</p>}
          <Button variant="default" type="submit">
            Record Expense
          </Button>
        </form>
      </section>
    );
  if (q.isError) return <State title="Records unavailable" retry={q.refetch} />;
  if (q.isPending) return <State title="Loading school records" />;
  if (slug === "reports")
    return (
      <section className="panel sa-block">
        <h1>School fee summary</h1>
        <p>Academic year {year} · Read-only management report</p>
        <Totals
          items={[
            ["Assigned fees", money(rows.reduce((s, x) => s + net(x), 0))],
            ["Collected fees", money(rows.reduce((s, x) => s + paid(x), 0))],
          ]}
        />
      </section>
    );
  const receipt = slug === "receipts",
    list = rows
      .flatMap((m) =>
        receipt
          ? m.payments.map((p) => ({
              key: m.id + p.ref,
              name: m.name,
              ref: p.ref,
              info: p.date + " · " + money(p.amount),
            }))
          : [
              {
                key: m.id,
                name: m.name,
                ref: m.admission,
                info: "Class " + m.grade + " · " + m.section,
              },
            ],
      )
      .filter((x) =>
        (x.name + " " + x.ref).toLowerCase().includes(term.toLowerCase()),
      );
  return (
    <section className="panel sa-block">
      <h1>{receipt ? "Receipts" : "Students"}</h1>
      <Badge>View access</Badge>
      <Field title="Search records">
        <input
          value={term}
          onChange={(e) => {
            search(e.target.value);
            limit(20);
          }}
        />
      </Field>
      {list.slice(0, count).map((x) => (
        <div className="sa-line" key={x.key}>
          <span>
            <strong>{x.name}</strong>
            <small>
              {x.ref} · {x.info}
            </small>
          </span>
          {!receipt && permitted("fees.record") && (
            <Link href={"/collect-fees?student=" + x.key}>Collect Fees</Link>
          )}
        </div>
      ))}
      {!list.length && <State title="No matching records" />}
      {list.length > count && (
        <Button onClick={() => limit(count + 20)}>Show more</Button>
      )}
    </section>
  );
}
