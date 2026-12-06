import { Suspense } from "react";
import { AuthForm } from "@/features/auth/forms";
export const metadata = { title: "Reset password · Greenwood School" };
export default function Page() {
  return (
    <Suspense>
      <AuthForm screen="reset-password" />
    </Suspense>
  );
}
