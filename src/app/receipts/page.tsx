import { Suspense } from "react";
import { ReceiptsPage } from "@/features/receipts/page";
import { Loading } from "@/components/ui/primitives";
import "../fee-ledger/ledger.css";
import "./receipts.css";
export const metadata = { title: "Receipts" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ReceiptsPage />
    </Suspense>
  );
}
