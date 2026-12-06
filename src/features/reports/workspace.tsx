"use client";
import { useSyncExternalStore } from "react";
import { useStudents } from "@/components/providers";
import { Loading, Button } from "@/components/ui/primitives";
import { treasurySnapshot, subscribeTreasury } from "@/services/treasury-store";
import { expenseSnapshot, subscribeExpenses } from "@/services/expense-store";
import { vendorSnapshot, subscribeVendors } from "@/services/vendor-store";
import {
  allowed,
  employeeSnapshot,
  subscribeEmployees,
} from "@/services/employees";
import { DailyReport } from "./daily";
import { MonthlyReport } from "./monthly";
export function ReportWorkspace({
  monthly = false,
  meeting = false,
}: {
  monthly?: boolean;
  meeting?: boolean;
}) {
  const students = useStudents();
  useSyncExternalStore(subscribeTreasury, treasurySnapshot, treasurySnapshot);
  useSyncExternalStore(subscribeExpenses, expenseSnapshot, expenseSnapshot);
  useSyncExternalStore(subscribeVendors, vendorSnapshot, vendorSnapshot);
  useSyncExternalStore(subscribeEmployees, employeeSnapshot, employeeSnapshot);
  if (!allowed("read"))
    return (
      <section className="panel rp-card">
        <h2>Report access restricted</h2>
      </section>
    );
  if (students.isPending) return <Loading />;
  if (students.isError)
    return (
      <section className="panel rp-card">
        <h2>Report records unavailable</h2>
        <Button onClick={() => students.refetch()}>Retry</Button>
      </section>
    );
  return monthly ? <MonthlyReport meeting={meeting} /> : <DailyReport />;
}
