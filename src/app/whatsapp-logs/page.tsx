import { Suspense } from "react";
import { WhatsAppLogsPage } from "@/features/messaging/page";
import { Loading } from "@/components/ui/primitives";
import "../fee-ledger/ledger.css";
import "../receipts/receipts.css";
import "./messages.css";
export const metadata = { title: "WhatsApp Logs" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <WhatsAppLogsPage />
    </Suspense>
  );
}
