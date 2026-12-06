import { Suspense } from "react";
import { Loading } from "@/components/ui/primitives";
import { VendorsPage } from "@/features/payables/page";
import "../fee-ledger/ledger.css";
import "../employees/employees.css";
import "../expenditure/expenses.css";
import "./vendors.css";
export const metadata = { title: "Vendors & Payables" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <VendorsPage />
    </Suspense>
  );
}
