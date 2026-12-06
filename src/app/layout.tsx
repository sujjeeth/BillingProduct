import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import "./workflows.css";
import "./appearance.css";
import "./fees.css";
import "./staff-access/staff.css";
import "./collections.css";
import { ThemeProvider } from "@/components/theme";
import { AuthBoundary } from "@/features/auth/boundary";
export const metadata: Metadata = {
  title: {
    default: "Dashboard · Greenwood Accounts",
    template: "%s · Greenwood Accounts",
  },
  description: "Greenwood School billing and financial workspace",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <AuthBoundary>{children}</AuthBoundary>
        </ThemeProvider>
      </body>
    </html>
  );
}
