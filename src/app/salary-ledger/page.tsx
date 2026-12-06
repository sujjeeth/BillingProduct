import { Suspense } from "react";
import { Loading } from "@/components/ui/primitives";
import { SalaryLedgerPage } from "@/features/salary/page";
import "../fee-ledger/ledger.css";
import "../receipts/receipts.css";
import "../employees/employees.css";
import "./salary.css";
export const metadata = { title: "Salary Ledger" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <SalaryLedgerPage />
    </Suspense>
  );
}
