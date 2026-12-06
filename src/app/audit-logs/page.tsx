import { Suspense } from "react";
import { AuditLogsPage } from "@/features/audit/register";
import "../fee-ledger/ledger.css";
import "./audit.css";
export const metadata = { title: "Audit Logs" };
export default function Page() {
  return (
    <Suspense>
      <AuditLogsPage />
    </Suspense>
  );
}
