import { Suspense } from "react";
import { FeeLedgerPage } from "@/features/ledger/page";
import { Loading } from "@/components/ui/primitives";
import "./ledger.css";
export const metadata = { title: "Fee Ledger" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <FeeLedgerPage />
    </Suspense>
  );
}
