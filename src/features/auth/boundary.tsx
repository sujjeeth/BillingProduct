"use client";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { authPaths, expiry, subscribeSession } from "./service";
function OpeningWorkspace() {
  return (
    <main aria-busy="true" aria-label="Checking accountant session">
      <p role="status">Opening school workspace…</p>
      <a href="">Reload page</a>
    </main>
  );
}
const Workspace = dynamic(() => import("./workspace"), {
  ssr: false,
  loading: OpeningWorkspace,
});
export function AuthBoundary({ children }: { children: ReactNode }) {
  const path = usePathname(),
    router = useRouter(),
    publicPage = authPaths.includes(path) || path.startsWith("/authorize/"),
    approvalPreview =
      process.env.NODE_ENV === "development" &&
      process.env.NEXT_PUBLIC_DEMO_STAFF_ID === "GW-U002" &&
      (path === "/daily-closing/simulator" || path === "/staff-access");
  const status = useSyncExternalStore(
    subscribeSession,
    () => {
      const until = expiry();
      return !until ? "guest" : until > Date.now() ? "active" : "expired";
    },
    () => "loading",
  );
  useEffect(() => {
    if (approvalPreview || publicPage || status === "loading") return;
    if (status !== "active") {
      router.replace(status === "expired" ? "/login?state=expired" : "/login");
      return;
    }
    const timer = window.setTimeout(
      () => window.dispatchEvent(new Event("focus")),
      Math.max(0, expiry() - Date.now() + 1),
    );
    return () => window.clearTimeout(timer);
  }, [status, path, publicPage, approvalPreview, router]);
  if (publicPage) return children;
  if (!approvalPreview && status !== "active") return <OpeningWorkspace />;
  return <Workspace>{children}</Workspace>;
}
