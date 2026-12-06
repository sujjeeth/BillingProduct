import { z } from "zod";
import { receiptSettings } from "./receipts";
export const initialClasses = [
  "LKG",
  "UKG",
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];
export const methods = ["Cash", "UPI", "Bank Transfer", "Cheque"] as const;
export const docTypes = [
  "Fee receipt",
  "Expense voucher",
  "Vendor payment voucher",
  "Salary statement",
  "Salary acknowledgement",
  "Daily financial slip",
  "Monthly financial report",
  "Management meeting report",
] as const;
export type Doc = (typeof docTypes)[number];
export const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().min(3).max(180),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  pin: z.string().regex(/^\d{6}$/, "Enter a six-digit PIN code."),
  phone: z
    .string()
    .regex(/^$|^\+?[\d ()-]{8,18}$/, "Enter a valid public contact number."),
  email: z.email(),
  website: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]),
  signatory: z.string().trim().max(80),
  designation: z.string().trim().max(80),
  logo: z
    .string()
    .max(3000000)
    .refine(
      (v) => !v || /^data:image\/(png|jpeg);base64,/.test(v),
      "Choose a PNG or JPEG image.",
    ),
});
export type Profile = z.infer<typeof profileSchema>;
export const docSchema = z.object({
  logo: z.boolean(),
  address: z.boolean(),
  contact: z.boolean(),
  signature: z.boolean(),
  footer: z.string().max(200),
  paper: z.enum(["A4", "A5"]),
  margin: z.coerce.number().int().min(6).max(24),
});
export type Format = z.infer<typeof docSchema>;
export const notifySchema = z.object({
  receipt: z.boolean(),
  opening: z.boolean(),
  closing: z.boolean(),
});
export type Notifications = z.infer<typeof notifySchema>;
export interface AcademicYear {
  id: string;
  name: string;
  start: string;
  end: string;
  status: "Draft" | "Active" | "Archived";
}
export interface Classification {
  id: string;
  name: string;
  active: boolean;
  sections: string[];
}
export type ListKind =
  | "Other income"
  | "Vendor classifications"
  | "Salary earnings"
  | "Salary deductions";
export type Item = { id: string; name: string; active: boolean };
export type Protected = {
  key: "schoolName" | "prefix" | "year" | "financialYear";
  value: string;
  version: number;
};
export interface SchoolConfig {
  version: number;
  profile: Profile;
  documents: Record<Doc, Format>;
  notifications: Notifications;
  paymentMethods: string[];
  prefix: string;
  financialMonth: number;
  academic: AcademicYear[];
  classes: Classification[];
  lists: Record<ListKind, Item[]>;
}
const items = (names: string[]) =>
  names.map((name) => ({ id: name, name, active: true }));
export const formatDefaults: Format = {
  logo: true,
  address: true,
  contact: true,
  signature: true,
  footer: receiptSettings.note,
  paper: "A5",
  margin: 12,
};
const profile: Profile = {
  name: receiptSettings.school,
  address: "14 Campus Road",
  city: "Bengaluru",
  state: "Karnataka",
  pin: "560001",
  phone: "",
  email: receiptSettings.email,
  website: "",
  signatory: "",
  designation: "",
  logo: "",
};
const initial: SchoolConfig = {
  version: 1,
  profile,
  documents: Object.fromEntries(
    docTypes.map((d) => [
      d,
      {
        ...formatDefaults,
        paper: d === "Fee receipt" ? "A5" : "A4",
        footer:
          d === "Fee receipt"
            ? formatDefaults.footer
            : "Greenwood School · Accounts office",
      },
    ]),
  ) as Record<Doc, Format>,
  notifications: { receipt: true, opening: true, closing: true },
  paymentMethods: [...methods],
  prefix: "RC",
  financialMonth: 4,
  academic: [
    {
      id: "2026–27",
      name: "2026–27",
      start: "2026-04-01",
      end: "2027-03-31",
      status: "Active",
    },
    {
      id: "2025–26",
      name: "2025–26",
      start: "2025-04-01",
      end: "2026-03-31",
      status: "Archived",
    },
  ],
  classes: initialClasses.map((name) => ({
    id: name,
    name,
    active: true,
    sections: ["A", "B", "C"],
  })),
  lists: {
    "Other income": items([
      "Donations",
      "Grants",
      "Bank Interest",
      "Rental Income",
      "Other Authorized Income",
    ]),
    "Vendor classifications": items([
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
    ]),
    "Salary earnings": items([
      "Basic pay",
      "House rent allowance",
      "Dearness allowance",
    ]),
    "Salary deductions": items(["Provident fund", "Professional tax"]),
  },
};
let state = initial;
const listeners = new Set<() => void>();
export const schoolConfig = () => state;
export const subscribeSettings = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export function publishConfig(
  patch: Partial<Omit<SchoolConfig, "version">>,
  version: number,
) {
  if (version !== state.version)
    throw Error("Configuration has changed. Review again.");
  state = { ...state, ...structuredClone(patch), version: version + 1 };
  listeners.forEach((fn) => fn());
}
export const configuredYears = () =>
  schoolConfig()
    .academic.filter((y) => y.status !== "Draft")
    .map((y) => y.id);
export const configuredClasses = () =>
  schoolConfig()
    .classes.filter((c) => c.active)
    .map((c) => c.name);
export function checkMethod(method: string) {
  if (
    methods.some((x) => x === method) &&
    !state.paymentMethods.includes(method)
  )
    throw Error(method + " is disabled for new payment entries.");
}
export function brandFor(type: Doc, source = state) {
  const p = source.profile,
    f = source.documents[type];
  return {
    school: p.name,
    address: f.address ? [p.address, p.city, p.state, p.pin].join(", ") : "",
    email: f.contact ? [p.email, p.phone].filter(Boolean).join(" · ") : "",
    note: f.footer,
    paper: f.paper,
    margin: f.margin,
    logo: f.logo ? p.logo : "",
    showLogo: f.logo,
    signatory: f.signature
      ? [p.signatory, p.designation].filter(Boolean).join(", ")
      : "",
    version: source.version,
  };
}
export type Branding = ReturnType<typeof brandFor>;
export function describeProtected(p: Protected) {
  return p.key === "schoolName"
    ? "Official school name"
    : p.key === "year"
      ? "Academic year transition"
      : p.key === "prefix"
        ? "Fee receipt prefix"
        : "Financial year start month";
}
export function checkProtected(p: Protected) {
  if (p.version !== state.version)
    throw Error("Configuration has changed. Submit a fresh review.");
  switch (p.key) {
    case "schoolName":
      if (profileSchema.shape.name.parse(p.value) !== p.value)
        throw Error("Remove surrounding whitespace from the official name.");
      break;
    case "prefix":
      if (
        !/^[A-Z]{2,8}$/.test(p.value) ||
        ["CQ", "EXP", "VP", "DC", "SAL"].includes(p.value)
      )
        throw Error("Choose a unique prefix of 2–8 capital letters.");
      break;
    case "year":
      if (!state.academic.some((y) => y.id === p.value && y.status === "Draft"))
        throw Error("Select an eligible draft academic year.");
      break;
    case "financialYear":
      if (!/^([1-9]|1[0-2])$/.test(p.value))
        throw Error("Choose a valid start month.");
      break;
    default:
      throw Error("Unknown setting.");
  }
}
export function applyProtected(p: Protected) {
  checkProtected(p);
  if (p.key === "year")
    publishConfig(
      {
        academic: state.academic.map((y) => ({
          ...y,
          status:
            y.id === p.value
              ? "Active"
              : y.status === "Active"
                ? "Archived"
                : y.status,
        })),
      },
      p.version,
    );
  else if (p.key === "prefix") publishConfig({ prefix: p.value }, p.version);
  else if (p.key === "schoolName")
    publishConfig({ profile: { ...state.profile, name: p.value } }, p.version);
  else publishConfig({ financialMonth: Number(p.value) }, p.version);
}
export function protectedValue(p: Protected) {
  return p.key === "prefix"
    ? state.prefix
    : p.key === "schoolName"
      ? state.profile.name
      : p.key === "financialYear"
        ? String(state.financialMonth)
        : state.academic.find((y) => y.status === "Active")?.id ||
          "Unavailable";
}
