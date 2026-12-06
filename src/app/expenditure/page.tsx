import { Suspense } from "react";
import { Loading } from "@/components/ui/primitives";
import { ExpenditureRegisterPage } from "@/features/expenses/register";
import "../fee-ledger/ledger.css";
import "../employees/employees.css";
import "./expenses.css";
export const metadata = { title: "Expenditure Register" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ExpenditureRegisterPage />
    </Suspense>
  );
}
