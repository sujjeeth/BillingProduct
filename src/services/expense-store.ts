import { queue } from "@/features/management/store";
import { expenseAudit } from "./audit-adapters";
import { appendStaffAudit as appendAudit } from "./audit-store";
import { initialCategories, initialExpenses } from "@/mocks/expense-register";
import type { Category, Expense } from "@/features/expenses/model";
let state = { categories: initialCategories, rows: initialExpenses() };
const listeners = new Set<() => void>();
export const expenseSnapshot = () => state;
export function subscribeExpenses(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function changeExpenses(next: {
  categories: Category[];
  rows: Expense[];
}) {
  const old = state;
  state = next;
  for (const e of next.rows) {
    const before = old.rows.find((x) => x.ref === e.ref);
    if (before !== e)
      for (const a of e.approvals)
        if (
          !before?.approvals.some((x) => x.id === a.id) &&
          a.status === "Pending"
        )
          queue(
            "Financial approval request",
            a.id,
            "Independent review requested",
            a.kind + " · " + a.id,
          );
    if (before !== e) expenseAudit(e, before);
  }
  for (const c of next.categories) {
    const before = old.categories.find((x) => x.id === c.id);
    if (before !== c)
      appendAudit({
        type: "CATEGORY_UPDATED",
        module: "expenditure",
        entity: "Expense category",
        category: "Configuration",
        ref: c.id,
        changes: [
          { field: "Category", before: before?.name ?? null, after: c.name },
        ],
      });
  }
  listeners.forEach((fn) => fn());
}
export function expenseOutflow(account: string) {
  return state.rows
    .flatMap((e) => e.movements)
    .filter((m) => !m.opening && m.account === account)
    .reduce((s, m) => s + m.amount, 0);
}
