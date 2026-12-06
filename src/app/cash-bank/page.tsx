import { Suspense } from "react";
import { Loading } from "@/components/ui/primitives";
import { CashBankBalancesPage } from "@/features/treasury/page";
import "../fee-ledger/ledger.css";
import "../employees/employees.css";
import "../expenditure/expenses.css";
import "./treasury.css";
export const metadata = { title: "Cash & Bank Balances" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <CashBankBalancesPage />
    </Suspense>
  );
}
