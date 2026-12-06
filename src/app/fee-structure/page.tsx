import { FeeStructurePage } from "@/features/fees/page";
import { Suspense } from "react";
export const metadata = { title: "Fee Structure" };
export default function Page() {
  return (
    <Suspense>
      <FeeStructurePage />
    </Suspense>
  );
}
