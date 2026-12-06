import { Suspense } from "react";
import { AuthForm } from "@/features/auth/forms";
export const metadata = { title: "Accountant sign in · Greenwood School" };
export default function Page() {
  return (
    <Suspense>
      <AuthForm screen="login" />
    </Suspense>
  );
}
