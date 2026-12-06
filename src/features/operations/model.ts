export type Operation =
  | "Academic transition"
  | "Fee concession"
  | "Credit adjustment"
  | "Vendor refund"
  | "Bank disconnection";
export type Approval =
  "Draft" | "Pending" | "Approved" | "Rejected" | "Expired" | "Cancelled";
export type Execution =
  | "Draft"
  | "Preview ready"
  | "Requires review"
  | "Not applied"
  | "Processing"
  | "Completed"
  | "Partially completed"
  | "Failed"
  | "Applied"
  | "Superseded";
export type Facts = [string, string][];
export interface Workflow {
  kind: Operation;
  target: string;
  year: string;
  reason: string;
  evidence: string;
  subjectIds: string[];
  facts: Facts;
  payload: string;
}
export interface OperationRecord extends Workflow {
  id: string;
  created: string;
  requester: string;
  approval: Approval;
  execution: Execution;
  activity: string[];
  retryable?: boolean;
}
export interface Preview {
  workflow: Workflow;
  warnings: string[];
  blockers: string[];
  version: string;
}
export const outcomes = [
  "Promote",
  "Repeat current class",
  "Graduate",
  "Withdraw",
  "Not continuing",
  "Requires review",
] as const;
export type Outcome = (typeof outcomes)[number];
export interface Mapping {
  from: string;
  to: string;
  section: string;
}
export interface Exception {
  id: string;
  outcome: Outcome;
  to: string;
  section: string;
}
export interface TransitionInput {
  source: string;
  destination: string;
  mappings: Mapping[];
  exceptions: Exception[];
  includeFees: boolean;
  optional: string[];
}
export interface ConcessionInput {
  sections?: string[];
  year: string;
  scope:
    | "Individual student"
    | "Selected students"
    | "Entire class"
    | "Selected section"
    | "Approved group";
  students: string[];
  grade: string;
  section: string;
  group: string;
  components: string[];
  category: string;
  mode: "Fixed amount" | "Percentage";
  value: string;
  effective: string;
  reason: string;
  evidence: string;
}
export interface RecordSource {
  ref: string;
  year: string;
  type: string;
  date: string;
  account: string;
  status: string;
  amount: number;
  eligible: number;
  subject: string;
}

// Use the same destination in the review table and development preview.
export function transitionRows<
  T extends { id: string; grade: string; section: string; outcome: Outcome },
>(roster: T[], input: Pick<TransitionInput, "mappings" | "exceptions">) {
  const mappings = new Map(input.mappings.map((row) => [row.from, row]));
  const exceptions = new Map(input.exceptions.map((row) => [row.id, row]));
  return roster.map((student) => {
    const mapping = mappings.get(student.grade);
    const exception = exceptions.get(student.id);
    const outcome =
      exception?.outcome ??
      (student.outcome === "Promote" && mapping?.to === "Graduated"
        ? "Graduate"
        : student.outcome);
    const repeating = outcome === "Repeat current class";
    const leaving =
      outcome === "Withdraw" ||
      outcome === "Not continuing" ||
      outcome === "Graduate";
    const destination = exception?.to || mapping?.to || "";
    return {
      ...student,
      outcome,
      currentSection: student.section,
      to: repeating
        ? student.grade
        : outcome === "Graduate"
          ? "Graduated"
          : leaving
            ? ""
            : destination,
      sectionTarget: leaving
        ? ""
        : (exception?.section ?? (repeating ? "" : (mapping?.section ?? ""))),
    };
  });
}
