import { Suspense } from "react";
import { AuthForm } from "@/features/auth/forms";
export const metadata = { title: "Forgot password · Greenwood School" };
export default function Page() {
  return (
    <Suspense>
      <AuthForm screen="forgot-password" />
    </Suspense>
  );
}
