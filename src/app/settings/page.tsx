import { Suspense } from "react";
import { SettingsPage } from "@/features/settings/page";

export const metadata = { title: "Settings" };

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Loading settings…</p>}>
      <SettingsPage />
    </Suspense>
  );
}
