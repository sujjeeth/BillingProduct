import { expenses, requests } from "./workspace";
import type { Category, Expense } from "@/features/expenses/model";
const names = [
  "Maintenance & Repairs",
  "Utilities",
  "Transport",
  "Office & Stationery",
  "Educational Supplies",
  "School Events",
  "IT & Software",
  "Rent & Facilities",
  "Insurance",
  "Miscellaneous",
];
export const initialCategories: Category[] = names.map((name, i) => ({
  id: "cat-" + i,
  name,
  active: true,
  billRequired: [0, 8].includes(i),
}));
function opening(
  ref: string,
  date: string,
  description: string,
  category: number,
  vendor: string,
  amount: number,
): Expense {
  return {
    ref,
    date,
    description,
    category: initialCategories[category].id,
    categoryName: names[category],
    vendor,
    amount,
    version: 1,
    invoice: "",
    method: "Bank Transfer",
    account: "federal",
    reference: "",
    chequeDate: "",
    notes: "",
    intent: "Payment made",
    billRequired: initialCategories[category].billRequired,
    operator: "Opening register",
    state: "Recorded",
    settlement: "Settled",
    approval: "Not Required",
    approvals: [],
    events: [],
    movements: [],
  };
}
export function initialExpenses(): Expense[] {
  const recorded = expenses.map((x, i) => {
    const e = opening(
      x.ref,
      x.date,
      i ? "Campus electrical maintenance" : "Classroom stationery",
      i ? 0 : 3,
      x.vendor,
      x.amount,
    );
    if (!i) {
      e.method = "Cash";
      e.account = "cash";
    } else e.reference = "DEMO-FT-1021";
    e.invoice = i ? "CF-1021" : "LS-1008";
    e.movements = [
      { date: x.date, amount: x.amount, account: e.account, opening: true },
    ];
    e.events = [
      { label: "Opening expense payment", date: x.date, by: e.operator },
    ];
    return e;
  });
  const proposed = requests.map((x, i) => {
    const e = opening(x.id, x.date, x.title, i ? 0 : 4, x.vendor, x.amount);
    e.intent = "Prior authorization";
    e.state = "Pending Authorization";
    e.settlement = "Not Paid";
    e.approval = "Pending";
    e.approvals = [
      {
        id: x.id,
        kind: "Expense authorization",
        date: x.date,
        reason: x.title,
        proposal: "Prior authorization",
        explanation: "",
        status: "Pending",
      },
    ];
    e.events = [{ label: "Approval requested", date: x.date, by: e.operator }];
    return e;
  });
  const cheque = opening(
    "EXP-1026-03",
    "2026-10-30",
    "School bus servicing",
    2,
    "Greenline Motors",
    1425000,
  );
  cheque.method = "Cheque";
  cheque.reference = "004126";
  cheque.chequeDate = cheque.date;
  cheque.settlement = "Pending Clearance";
  cheque.events = [
    { label: "Cheque issued", date: cheque.date, by: cheque.operator },
  ];
  return [...recorded, ...proposed, cheque];
}
