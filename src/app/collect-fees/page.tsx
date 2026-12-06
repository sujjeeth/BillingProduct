import { Suspense } from "react";
import { CollectFeesPage } from "@/features/collections/page";
export const metadata = { title: "Collect Fees" };
export default function Page() {
  return (
    <Suspense>
      <CollectFeesPage />
    </Suspense>
  );
}
