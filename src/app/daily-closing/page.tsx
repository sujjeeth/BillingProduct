import { Suspense } from "react";
import { DailyClosingPage } from "@/features/closing/page";
import { Loading } from "@/components/ui/primitives";
export const metadata = { title: "Daily Closing" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <DailyClosingPage />
    </Suspense>
  );
}
