import { Suspense } from "react";
import { AuthForm } from "@/features/auth/forms";
export const metadata = { title: "Accept invitation · Greenwood School" };
export default function Page() {
  return (
    <Suspense>
      <AuthForm screen="accept-invitation" />
    </Suspense>
  );
}
