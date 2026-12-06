import { Suspense } from "react";
import { Loading } from "@/components/ui/primitives";
import { EmployeeRegister } from "@/features/employees/directory";
import "../fee-ledger/ledger.css";
import "../receipts/receipts.css";
import "./employees.css";
export const metadata = { title: "Employee Register" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <EmployeeRegister />
    </Suspense>
  );
}
