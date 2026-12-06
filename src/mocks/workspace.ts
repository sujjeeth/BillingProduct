import { captureMessage, type DeliveryStatus } from "@/lib/messaging";
import {
  annualFees,
  classes,
  type Payment,
  type Student,
  type Year,
} from "@/lib/finance";
const names = [
  "Arun",
  "Diya",
  "Karthik",
  "Sahana",
  "Vignesh",
  "Harini",
  "Naveen",
  "Rithika",
  "Aditya",
  "Meera",
  "Arjun",
  "Ananya",
  "Vikram",
  "Keerthana",
  "Akash",
  "Ishita",
  "Pranav",
  "Kavya",
  "Dev",
  "Riya",
  "Sanjay",
  "Nila",
  "Siddharth",
  "Tanvi",
];
const families = [
  "Kumar",
  "Sharma",
  "Menon",
  "Raman",
  "Pillai",
  "Rao",
  "Iyer",
  "Nair",
  "Shah",
  "Patel",
  "Krishnan",
  "Reddy",
  "Thomas",
  "Das",
  "Varma",
  "Bose",
  "Joshi",
];
export function seedStudents(year: Year): Student[] {
  const start = Number(year.slice(0, 4)),
    factor = start === 2026 ? 1 : 0.95;
  const result: Student[] = [];
  let distributed = 0;
  for (let index = 0; index < 238; index++) {
    const group = Math.floor(index / 17),
      gradeIndex = (group + 9) % 14,
      pos = index % 17;
    const assigned =
      pos === 16 ? 0 : Math.round(annualFees[gradeIndex] * factor);
    let outstanding =
      pos % 3 !== 1 && pos < 15
        ? Math.round((assigned * (4260000 / 18640000) * 16) / 10 / 50000) *
          50000
        : 0;
    if (group === 13 && pos === 14)
      outstanding = Math.round(426000000 * factor) - distributed;
    distributed += outstanding;
    const total = assigned - outstanding,
      october = index < 39 && total > 0 ? (index === 38 ? 450000 : 500000) : 0;
    const ref = "GW" + String(1234 + index).padStart(6, "0"),
      name =
        names[index % names.length] +
        " " +
        families[(Math.floor(index / names.length) + index) % families.length];
    const date = start + "-06-10",
      payments = [];
    if (total - october > 0)
      payments.push({
        ref: "RC-" + start + "-" + (3100 + index),
        date: start + "-09-" + String(1 + (index % 28)).padStart(2, "0"),
        amount: total - october,
      });
    if (october)
      payments.push({
        ref: "RC-" + start + "-" + (4200 + index),
        date: start + "-10-" + String(1 + (index % 30)).padStart(2, "0"),
        amount: october,
      });
    result.push({
      id: ref,
      admission: ref,
      name,
      grade: classes[gradeIndex],
      section: (["A", "B", "C"] as const)[pos % 3],
      year,
      joining: date,
      guardian:
        ["Ramesh", "Lakshmi", "Sunil", "Priya"][index % 4] +
        " " +
        name.split(" ")[1],
      phone: String(9876500000 + index),
      whatsapp: String(9876500000 + index),
      receiptConsent: index % 3 !== 2,
      enrollment:
        pos === 15 && group % 3 === 0
          ? "Transferred"
          : pos === 15 && group % 3 === 1
            ? "Inactive"
            : "Active",
      notes: "",
      assigned,
      ...(assigned
        ? {
            feeVersion: start + "-" + classes[gradeIndex],
            feeItems: [
              {
                name: "Tuition Fee",
                amount: assigned - 500000,
                optional: false,
              },
              { name: "Annual Fee", amount: 500000, optional: false },
            ],
          }
        : {}),
      concession: 0,
      due: start + (pos % 2 === 0 ? "-10-10" : "-12-10"),
      payments,
      activity: [
        { date, label: "Student record created" },
        ...(assigned ? [{ date, label: "Annual fee structure assigned" }] : []),
        ...payments.flatMap((p) => [
          { date: p.date, label: "Payment recorded" },
          { date: p.date, label: "Receipt " + p.ref + " generated" },
        ]),
      ],
    });
  }
  // Imported, already posted history. The net opening balances reconcile to the school books.
  const audit = {
    requestedBy: "Arun S",
    approvedBy: "School correspondent",
    installment: "inst-0",
  };
  for (const [index, kind] of ([42, 43, 44] as const).entries()) {
    const s = result[kind],
      original = s.payments[0];
    const amount = index === 0 ? 100000 : 50000;
    const p: Payment =
      index === 0
        ? original
        : { ref: "RC-" + start + "-H" + kind, date: original.date, amount: 0 };
    p.amount += amount;
    if (p !== original) s.payments.push(p);
    p.corrections = [
      {
        ...audit,
        date: start + "-09-30",
        amount,
        ref: "FC-" + start + "-" + kind,
        type: index === 2 ? "Payment Reversal" : "Refund",
        reason:
          index === 2
            ? "Duplicate payment recorded"
            : "Approved return of payment",
      },
    ];
  }
  const s = result[45];
  s.concession = 50000;
  s.concessionRecord = {
    ref: "CON-" + start + "-45",
    date: start + "-06-12",
    reason: "Approved school fee concession",
    requestedBy: audit.requestedBy,
    approvedBy: audit.approvedBy,
  };
  s.adjustments = [
    {
      ...audit,
      ref: "ADJ-" + start + "-45",
      date: start + "-07-01",
      amount: 50000,
      reason: "Additional course materials",
    },
  ];
  for (const [i, student] of result.entries()) {
    for (const [j, payment] of student.payments.entries()) {
      if (i % 4 === 3) {
        payment.importedReceipt = {
          ref: payment.ref,
          date: payment.date,
          year,
          studentId: student.id,
          name: student.name,
          admission: student.admission,
          grade: student.grade,
          section: student.section,
          method: "Opening record",
          account: "Opening ledger",
          reference: "",
          amount: payment.amount,
          status: "Settled",
          lines: [{ name: "Opening ledger payment", amount: payment.amount }],
          accountant: "Opening ledger import",
        };
        continue;
      }
      const method = (["Cash", "UPI", "Bank Transfer"] as const)[(i + j) % 3];
      payment.recordedAt =
        payment.date +
        "T" +
        String(9 + (i % 7)).padStart(2, "0") +
        ":" +
        String(i % 60).padStart(2, "0") +
        ":00+05:30";
      payment.importedReceipt = {
        ref: payment.ref,
        date: payment.date,
        year,
        studentId: student.id,
        name: student.name,
        admission: student.admission,
        grade: student.grade,
        section: student.section,
        method,
        account:
          method === "Cash"
            ? "Cash counter"
            : method === "UPI"
              ? "Federal Bank"
              : "IndusInd Bank",
        reference: method === "Cash" ? "" : "GW-" + payment.ref,
        amount: payment.amount,
        status: "Settled",
        lines: [{ name: "Annual fee", amount: payment.amount }],
        accountant: "Arun S",
      };
      if (j === 1 && [24, 28].includes(i)) payment.documentSeed = "Pending";
      if (j === 1 && i === 25) payment.documentSeed = "Failed";
      if (
        !payment.documentSeed &&
        student.receiptConsent &&
        !payment.corrections?.length
      ) {
        const id = "WA-" + payment.ref;
        const snapshot = captureMessage(
          student,
          payment,
          id,
          "Automatic",
          "Collect Fees",
        );
        const states = (
          i % 10 === 0
            ? ["Queued", "Failed"]
            : i % 5 === 1
              ? ["Queued", "Sent"]
              : i % 3 === 0
                ? i % 9 === 0
                  ? ["Queued", "Sent", "Delivered", "Read"]
                  : ["Queued", "Sent", "Delivered"]
                : []
        ) as DeliveryStatus[];
        payment.deliveryHistory = states.map((status, n) => ({
          messageId: id,
          eventId: id + "-" + n,
          ...(n === 0 ? { snapshot } : {}),
          status,
          at: new Date(
            Date.parse(payment.recordedAt!) + (n + 1) * 60000,
          ).toISOString(),
          attempt: 1,
          recipient: "•••• " + student.whatsapp.slice(-4),
          ...(status === "Failed"
            ? {
                category:
                  i % 20 === 10
                    ? ("Recipient verification" as const)
                    : ("Service unavailable" as const),
                reason:
                  i % 20 === 10
                    ? "The registered number needs verification."
                    : "The demonstration messaging service was temporarily unavailable.",
              }
            : {}),
        }));
      }
    }
  }
  return result;
}
export const accounts = [
  { id: "cash", name: "Cash counter", type: "Physical cash", amount: 2500000 },
  {
    id: "federal",
    name: "Federal Bank",
    type: "Current account · 4821",
    amount: 1052360000,
  },
  {
    id: "indusind",
    name: "IndusInd Bank",
    type: "Current account · 7014",
    amount: 1070000000,
  },
];
export const expenses = [
  {
    ref: "EXP-1026-01",
    date: "2026-10-08",
    vendor: "Lotus Stationery",
    amount: 1850000,
  },
  {
    ref: "EXP-1026-02",
    date: "2026-10-21",
    vendor: "Campus Facilities",
    amount: 5600000,
  },
];
export const otherIncome = [
  { date: "2026-10-14", amount: 1200000, description: "Hall rental" },
];
export const requests = [
  {
    id: "AP-026",
    title: "Library supplies",
    vendor: "Lotus Stationery",
    amount: 1280000,
    date: "2026-10-28",
  },
  {
    id: "AP-027",
    title: "Electrical maintenance",
    vendor: "Campus Facilities",
    amount: 860000,
    date: "2026-10-29",
  },
];
