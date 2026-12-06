import { Suspense } from "react";
import { Simulator } from "@/features/closing/simulator";
import { Loading } from "@/components/ui/primitives";
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Simulator />
    </Suspense>
  );
}
